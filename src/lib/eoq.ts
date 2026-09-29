import ExcelJS from "exceljs";
import { createAdminClient } from "@/lib/supabase/server";

// Letra de columna de Excel a partir del índice (1 = A, 27 = AA, ...).
function col(n: number): string {
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

const MORADO = "FF3B2860";
const ROJO = "FFD40024";

// Encabezados de las columnas fijas de la izquierda (antes de los meses).
const FIJAS = [
  "REFERENCIA",
  "DESCRIPCION REFERENCIA",
  "ESTADO",
  "MIN",
  "MAX",
  "DESVIACION LT DIAS",
  "LT COMPRAS",
  "CLASE",
  "TIPO",
];
// Encabezados de las columnas calculadas (después de los meses).
const CALC = [
  "BUSCAR VALORES",
  "PROMEDIO SIMPLE",
  "PROMEDIO MOVIL SIMPLE",
  "PROMEDIO PONDERADO",
  "COEFICIENTE DE VARIACION",
  "PROMEDIO MENSUAL",
  "Min",
  "CANTIDAD MINIMA SEMANAL",
  "PP",
  "Max",
  "DESVEST",
  "DESVEST CONS. x DIA",
  "ABC",
  "TENDENCIA",
  "ABC TENDENCIA",
  "",
  "INVENTARIO DE LA BODEGA A HOY",
  "CUANTO QUEDA (INV - MIN)",
  "ENVIAR",
];

function nombreMes(iso: string): string {
  // iso = YYYY-MM-01 ; devuelve el objeto Date correspondiente (UTC).
  const [y, m] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toISOString();
}

export interface EoqResult {
  wb: ExcelJS.Workbook;
  bodegas: { codigo: string; nombre: string; skus: number }[];
  meses: string[];
}

// Construye el workbook EOQ: una hoja por bodega externa, con histórico de
// meses (crece con los datos) y las mismas fórmulas del modelo original.
export async function generarEoqWorkbook(): Promise<EoqResult> {
  const admin = createAdminClient();

  const { data: bodegasData } = await admin
    .from("bodegas")
    .select("id, codigo, nombre, es_externa")
    .eq("es_externa", true)
    .order("nombre");
  const bodegas = (bodegasData ?? []) as { id: number; codigo: string; nombre: string }[];
  const idByCodigo = new Map(bodegas.map((b) => [b.codigo, b.id]));

  // Ventas por SKU/mes/bodega.
  const ventas: any[] = [];
  {
    let desde = 0;
    // Traer todo por páginas (por si supera el límite por defecto).
    for (;;) {
      const { data, error } = await admin
        .from("ventas_detalle")
        .select("periodo, codigo, articulo, descripcion, cantidad, galones")
        .range(desde, desde + 999);
      if (error) throw new Error(error.message);
      const lote = data ?? [];
      ventas.push(...lote);
      if (lote.length < 1000) break;
      desde += 1000;
    }
  }

  // Inventario actual (último snapshot) por bodega/artículo.
  const invByBodArt = new Map<string, number>();
  {
    const { data: snap } = await admin
      .from("inventario")
      .select("fecha_snapshot")
      .order("fecha_snapshot", { ascending: false })
      .limit(1);
    const fecha = (snap?.[0] as any)?.fecha_snapshot;
    if (fecha) {
      let desde = 0;
      for (;;) {
        const { data } = await admin
          .from("inventario")
          .select("bodega_id, articulo, cantidad_inventario")
          .eq("fecha_snapshot", fecha)
          .range(desde, desde + 999);
        const lote = data ?? [];
        for (const r of lote as any[]) {
          const k = `${r.bodega_id}|${String(r.articulo).trim()}`;
          invByBodArt.set(k, (invByBodArt.get(k) ?? 0) + Number(r.cantidad_inventario || 0));
        }
        if (lote.length < 1000) break;
        desde += 1000;
      }
    }
  }

  // Ciudades de entrega asignadas a cada bodega (bodega_id -> set de ciudad_norm).
  const ciudadesByBodega = new Map<number, Set<string>>();
  {
    const { data } = await admin.from("bodega_ciudades").select("bodega_id, ciudad_norm");
    for (const r of (data ?? []) as any[]) {
      const id = Number(r.bodega_id);
      if (!ciudadesByBodega.has(id)) ciudadesByBodega.set(id, new Set());
      ciudadesByBodega.get(id)!.add(String(r.ciudad_norm));
    }
  }

  // Ventas por ciudad de entrega (para las bodegas de despacho que tienen ciudades).
  const ventasCiudad: any[] = [];
  if (ciudadesByBodega.size > 0) {
    let desde = 0;
    for (;;) {
      const { data, error } = await admin
        .from("ventas_ciudad")
        .select("periodo, ciudad_norm, articulo, cantidad")
        .range(desde, desde + 999);
      if (error) throw new Error(error.message);
      const lote = data ?? [];
      ventasCiudad.push(...lote);
      if (lote.length < 1000) break;
      desde += 1000;
    }
  }

  // Descripciones de respaldo desde productos.
  const descByArt = new Map<string, string>();
  {
    let desde = 0;
    for (;;) {
      const { data } = await admin.from("productos").select("articulo, descripcion").range(desde, desde + 999);
      const lote = data ?? [];
      for (const r of lote as any[]) descByArt.set(String(r.articulo).trim(), r.descripcion ?? "");
      if (lote.length < 1000) break;
      desde += 1000;
    }
  }

  // Conjunto global de meses (histórico, orden ascendente): incluye los meses
  // de ventas por bodega y los de ventas por ciudad (por si difieren).
  const meses = Array.from(
    new Set([
      ...ventas.map((v) => String(v.periodo).slice(0, 10)),
      ...ventasCiudad.map((v) => String(v.periodo).slice(0, 10)),
    ])
  ).sort();

  // Indexar ventas: codigo -> articulo -> { periodo -> cantidad }, y descripcion.
  const porBodega = new Map<string, Map<string, { desc: string; m: Map<string, number> }>>();
  for (const v of ventas) {
    const cod = v.codigo;
    if (!porBodega.has(cod)) porBodega.set(cod, new Map());
    const arts = porBodega.get(cod)!;
    const art = String(v.articulo).trim();
    if (!arts.has(art)) arts.set(art, { desc: v.descripcion || descByArt.get(art) || "", m: new Map() });
    arts.get(art)!.m.set(String(v.periodo).slice(0, 10), Number(v.cantidad || 0));
  }

  // Indexar ventas por ciudad para las bodegas de despacho: bodega_id ->
  // articulo -> { periodo -> cantidad } (suma de las ciudades asignadas).
  const porBodegaCiudad = new Map<number, Map<string, { desc: string; m: Map<string, number> }>>();
  if (ventasCiudad.length > 0 && ciudadesByBodega.size > 0) {
    // Mapa inverso: ciudad_norm -> lista de bodega_id que la tienen asignada.
    const bodegasPorCiudad = new Map<string, number[]>();
    for (const [bid, set] of ciudadesByBodega) {
      for (const cn of set) {
        if (!bodegasPorCiudad.has(cn)) bodegasPorCiudad.set(cn, []);
        bodegasPorCiudad.get(cn)!.push(bid);
      }
    }
    for (const v of ventasCiudad) {
      const cn = String(v.ciudad_norm);
      const bids = bodegasPorCiudad.get(cn);
      if (!bids) continue;
      const art = String(v.articulo).trim();
      const per = String(v.periodo).slice(0, 10);
      const cant = Number(v.cantidad || 0);
      for (const bid of bids) {
        if (!porBodegaCiudad.has(bid)) porBodegaCiudad.set(bid, new Map());
        const arts = porBodegaCiudad.get(bid)!;
        if (!arts.has(art)) arts.set(art, { desc: descByArt.get(art) || "", m: new Map() });
        const rec = arts.get(art)!;
        rec.m.set(per, (rec.m.get(per) ?? 0) + cant);
      }
    }
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = "Abastecimiento Bodegas Externas · Prolub";
  // Forzar que Excel recalcule todas las fórmulas al abrir el archivo.
  wb.calcProperties.fullCalcOnLoad = true;

  const N = meses.length;
  const mStart = FIJAS.length + 1; // primera columna de mes (J = 10)
  const base = FIJAS.length + N; // última columna de mes
  const w = Math.min(10, N); // ventana de cálculo (últimos 10 meses)
  const winStart = base - w + 1;
  const clamp = (c: number) => Math.max(winStart, Math.min(base, c));
  const cStart = FIJAS.length + N + 1; // primera columna calculada

  // Índices (1-based) de columnas fijas.
  const cREF = 1, cDESC = 2, cMIN = 4, cMAX = 5;
  // Índices de columnas calculadas.
  const cBUSCAR = cStart,
    cPSIMPLE = cStart + 1,
    cPMOVIL = cStart + 2,
    cPONDER = cStart + 3,
    cCOEF = cStart + 4,
    cPMENS = cStart + 5,
    cMIN2 = cStart + 6,
    cCANTMIN = cStart + 7,
    cPP = cStart + 8,
    cMAX2 = cStart + 9,
    cDESV = cStart + 10,
    cDESVDIA = cStart + 11,
    cABC = cStart + 12,
    cTEND = cStart + 13,
    cABCT = cStart + 14,
    cINV = cStart + 16,
    cCUANTO = cStart + 17;

  const resumen: { codigo: string; nombre: string; skus: number }[] = [];

  // Hoja índice (se crea primero para que quede al inicio; se llena al final).
  const idx = wb.addWorksheet("Índice", { properties: { tabColor: { argb: ROJO } } });

  for (const b of bodegas) {
    const bodId = idByCodigo.get(b.codigo);
    // Si la bodega tiene ciudades de entrega asignadas, su consumo se toma de
    // las ventas a esas ciudades; si no, de las ventas por su código de bodega.
    const tieneCiudades = bodId != null && (ciudadesByBodega.get(bodId)?.size ?? 0) > 0;
    const arts =
      (tieneCiudades ? porBodegaCiudad.get(bodId!) : porBodega.get(b.codigo)) ?? new Map();
    // SKUs = unión de los que tienen ventas + los que tienen inventario en la bodega.
    const skuSet = new Set<string>(arts.keys());
    if (bodId != null) {
      for (const k of invByBodArt.keys()) {
        const [bid, art] = k.split("|");
        if (Number(bid) === bodId) skuSet.add(art);
      }
    }
    const skus = Array.from(skuSet).sort();

    const ws = wb.addWorksheet(b.nombre.slice(0, 31).replace(/[\\/?*[\]:]/g, " "));

    // Fila 1: título.
    ws.mergeCells(1, 1, 1, Math.max(cCUANTO, 3));
    const t = ws.getCell(1, 1);
    t.value = `MODELO EOQ · ${b.nombre} — ${
      tieneCiudades ? "ventas por ciudad de entrega" : "ventas despachadas"
    } por mes (cantidad)`;
    t.font = { bold: true, size: 13, color: { argb: MORADO } };

    // Fila 3: encabezados.
    const hr = ws.getRow(3);
    FIJAS.forEach((h, i) => (hr.getCell(i + 1).value = h));
    meses.forEach((iso, i) => {
      const cell = hr.getCell(mStart + i);
      cell.value = new Date(nombreMes(iso));
      cell.numFmt = "mmm-yy";
    });
    CALC.forEach((h, i) => (hr.getCell(cStart + i).value = h));
    hr.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 9 };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: MORADO } };
      cell.alignment = { wrapText: true, vertical: "middle", horizontal: "center" };
    });
    hr.height = 42;

    // Rangos de la ventana (letras).
    const R = (r: number, c1: number, c2: number) => `${col(c1)}${r}:${col(c2)}${r}`;
    const win10 = (r: number) => R(r, winStart, base);
    const last7 = (r: number) => R(r, clamp(base - 6), base);
    const last9 = (r: number) => R(r, clamp(base - 8), base);
    const last6 = (r: number) => R(r, clamp(base - 5), base);
    const last5 = (r: number) => R(r, clamp(base - 4), base);
    const first3 = (r: number) => R(r, winStart, Math.min(base, winStart + 2));
    const rest = (r: number) => R(r, Math.min(base, winStart + 3), base);
    const m8 = (r: number) => `${col(clamp(base - 2))}${r}`;
    const m9 = (r: number) => `${col(clamp(base - 1))}${r}`;
    const m10 = (r: number) => `${col(base)}${r}`;

    skus.forEach((art, i) => {
      const r = 4 + i;
      const info = arts.get(art) as { desc: string; m: Map<string, number> } | undefined;
      const row = ws.getRow(r);
      row.getCell(cREF).value = art;
      row.getCell(cDESC).value = info?.desc || descByArt.get(art) || "";
      // Meses (0 si no hubo venta ese mes).
      meses.forEach((iso, j) => {
        row.getCell(mStart + j).value = Number(info?.m.get(iso) ?? 0);
      });
      // Inventario a hoy (numérico).
      const invQ = bodId != null ? invByBodArt.get(`${bodId}|${art}`) ?? 0 : 0;

      const f = (formula: string) => ({ formula, result: 0 });
      // MIN / MAX (de los últimos 5 meses, ignorando ceros).
      row.getCell(cMIN).value = f(`IFERROR(MINIFS(${last5(r)},${last5(r)},"<>0"),0)`);
      row.getCell(cMAX).value = f(`IFERROR(MAXIFS(${last5(r)},${last5(r)},"<>0"),0)`);
      // Calculadas.
      row.getCell(cBUSCAR).value = 0;
      row.getCell(cPSIMPLE).value = f(`IFERROR(AVERAGE(${win10(r)}),0)`);
      row.getCell(cPMOVIL).value = f(`IFERROR(AVERAGE(${last7(r)}),0)`);
      row.getCell(cPONDER).value = f(`IFERROR((${m10(r)}*0.5)+(${m9(r)}*0.3)+(${m8(r)}*0.2),0)`);
      row.getCell(cCOEF).value = f(`IFERROR(${col(cDESV)}${r}/${col(cPSIMPLE)}${r},"")`);
      row.getCell(cPMENS).value = f(`IFERROR(AVERAGE(${win10(r)}),0)`);
      row.getCell(cMIN2).value = f(`IFERROR(ROUNDUP(${col(cPMENS)}${r}/30*${col(cMIN)}${r},0),0)`);
      row.getCell(cCANTMIN).value = f(`ROUNDUP(${col(cPONDER)}${r}/3+${col(cDESV)}${r},0)`);
      row.getCell(cPP).value = f(
        `IFERROR(ROUNDUP((${col(cPMENS)}${r}/30)*((${col(cMIN)}${r}+${col(cMAX)}${r})/2)+STDEV(${last9(r)})*0.66,0),0)`
      );
      row.getCell(cMAX2).value = f(
        `IFERROR(ROUNDUP(IF(${col(cABC)}${r}="A",((${col(cPMENS)}${r}/30)*${col(cMAX)}${r})+(STDEV(${last5(r)})*1.5),` +
          `IF(${col(cABC)}${r}="B",((${col(cPMENS)}${r}/30)*${col(cMAX)}${r})+(STDEV(${win10(r)})*1.5)*0.9,` +
          `IF(${col(cABC)}${r}="C",((${col(cPMENS)}${r}/30)*${col(cMAX)}${r})+(STDEV(${win10(r)})*1.5)*0.75,` +
          `IF(${col(cABC)}${r}="D",${col(cPP)}${r},0)))),0),0)`
      );
      row.getCell(cDESV).value = f(`IFERROR(STDEV(${last5(r)}),0)`);
      row.getCell(cDESVDIA).value = f(`${col(cDESV)}${r}/30`);
      row.getCell(cABC).value = f(
        `IF(COUNTIF(${last6(r)},">0")>=5,"A",IF(COUNTIF(${win10(r)},">0")>=10,"A",` +
          `IF(COUNTIF(${win10(r)},">0")>=7,"B",IF(COUNTIF(${win10(r)},">0")>=4,"C",` +
          `IF(COUNTIF(${win10(r)},">0")>=1,"D","E")))))`
      );
      row.getCell(cTEND).value = f(`IF(SUM(${first3(r)})>SUM(${rest(r)}),"-","+")`);
      row.getCell(cABCT).value = f(`CONCATENATE(${col(cABC)}${r},${col(cTEND)}${r})`);
      row.getCell(cINV).value = invQ;
      row.getCell(cCUANTO).value = f(`${col(cINV)}${r}-${col(cCANTMIN)}${r}`);
    });

    // Anchos y formato.
    ws.getColumn(cREF).width = 16;
    ws.getColumn(cDESC).width = 42;
    for (let c = mStart; c <= base; c++) ws.getColumn(c).width = 9;
    ws.views = [{ state: "frozen", xSplit: 2, ySplit: 3 }];
    ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: cCUANTO } };

    resumen.push({ codigo: b.codigo, nombre: b.nombre, skus: skus.length });
  }

  // Llenar la hoja índice.
  idx.getCell(1, 1).value = "MODELO EOQ — Bodegas externas";
  idx.getCell(1, 1).font = { bold: true, size: 14, color: { argb: MORADO } };
  idx.getCell(2, 1).value = `Meses de histórico: ${meses.length ? `${meses[0].slice(0, 7)} a ${meses[meses.length - 1].slice(0, 7)}` : "sin datos"}`;
  idx.getRow(4).values = ["Bodega", "Referencias (SKU)"];
  idx.getRow(4).font = { bold: true };
  resumen.forEach((rr, i) => {
    idx.getRow(5 + i).values = [rr.nombre, rr.skus];
  });
  idx.getColumn(1).width = 30;
  idx.getColumn(2).width = 18;

  return { wb, bodegas: resumen, meses };
}
