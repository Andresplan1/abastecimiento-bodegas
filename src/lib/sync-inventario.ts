import { google } from "googleapis";
import ExcelJS from "exceljs";
import { Readable } from "node:stream";
import { createAdminClient } from "@/lib/supabase/server";
import { normCiudad } from "@/lib/norm";
import { autoAsignarCiudades } from "@/lib/auto-ciudades";

// Mapeo del código de bodega del archivo de inventario -> código de bodega del sistema.
const MAP: Record<string, string> = {
  "A11-001": "planta_ibague",
  "BPT-025": "planta_ibague",
  "B32-011": "equitel_bogota",
  "B24-013": "equitel_barranquilla",
  "B112-026": "equitel_cali",
  "B82-021": "equitel_medellin",
  "BPT-026": "ol_t_cali",
  "BPT-027": "ol_t_bogota",
  // "BPT-011": "equitel_pereira",  // bodega eliminada (ya no existe)
};
const SHEET = "Rotación Inventarios x Bodega";

function fechaBogota(): string {
  // Fecha de hoy en zona horaria de Colombia (YYYY-MM-DD)
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return fmt.format(new Date());
}

function googleAuth() {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = (process.env.GOOGLE_PRIVATE_KEY || "").replace(/\\n/g, "\n");
  if (!email || !key) throw new Error("Faltan GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_PRIVATE_KEY");
  return new google.auth.JWT({
    email,
    key,
    scopes: [
      "https://www.googleapis.com/auth/drive.readonly",
      "https://www.googleapis.com/auth/spreadsheets.readonly",
    ],
  });
}

function driveClient() {
  return google.drive({ version: "v3", auth: googleAuth() });
}

function sheetsClient() {
  return google.sheets({ version: "v4", auth: googleAuth() });
}

async function descargarArchivoReciente(): Promise<{ nombre: string; buf: Buffer }> {
  const folderId = process.env.DRIVE_FOLDER_ID;
  if (!folderId) throw new Error("Falta DRIVE_FOLDER_ID");
  const drive = driveClient();
  const list = await drive.files.list({
    q: `'${folderId}' in parents and trashed=false`,
    orderBy: "modifiedTime desc",
    fields: "files(id,name,mimeType,modifiedTime)",
    pageSize: 20,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });
  const files = (list.data.files ?? []).filter((f) => {
    const m = f.mimeType || "";
    const n = (f.name || "").toLowerCase();
    return (
      m === "application/vnd.google-apps.spreadsheet" ||
      m === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
      m === "application/vnd.ms-excel.sheet.macroEnabled.12" ||
      n.endsWith(".xlsx") ||
      n.endsWith(".xlsm")
    );
  });
  if (files.length === 0) throw new Error("No se encontró ningún archivo de inventario en la carpeta de Drive");
  const file = files[0];
  let buf: Buffer;
  if (file.mimeType === "application/vnd.google-apps.spreadsheet") {
    const exp = await drive.files.export(
      { fileId: file.id!, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
      { responseType: "arraybuffer" }
    );
    buf = Buffer.from(exp.data as ArrayBuffer);
  } else {
    const dl = await drive.files.get(
      { fileId: file.id!, alt: "media", supportsAllDrives: true },
      { responseType: "arraybuffer" }
    );
    buf = Buffer.from(dl.data as ArrayBuffer);
  }
  return { nombre: file.name || "inventario.xlsx", buf };
}

const nnum = (v: any) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};

// Descarga un archivo específico de Drive por id (Google Sheet -> exporta a xlsx).
async function descargarPorId(fileId: string): Promise<{ nombre: string; buf: Buffer }> {
  const drive = driveClient();
  const meta = await drive.files.get({ fileId, fields: "name,mimeType", supportsAllDrives: true });
  const mime = meta.data.mimeType || "";
  let buf: Buffer;
  if (mime === "application/vnd.google-apps.spreadsheet") {
    const exp = await drive.files.export(
      { fileId, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
      { responseType: "arraybuffer" }
    );
    buf = Buffer.from(exp.data as ArrayBuffer);
  } else {
    const dl = await drive.files.get(
      { fileId, alt: "media", supportsAllDrives: true },
      { responseType: "arraybuffer" }
    );
    buf = Buffer.from(dl.data as ArrayBuffer);
  }
  return { nombre: meta.data.name || "despachos.xlsx", buf };
}

// Extrae una fecha YYYY-MM-DD del nombre del archivo (histórico de inventario).
// Reconoce 2024-01-15, 2024_01_15, 20240115, 15-01-2024, 15/01/2024, etc.
function fechaDeNombre(nombre: string): string | null {
  const s = String(nombre || "");
  let m = s.match(/(20\d{2})[-_.\/ ]?(\d{2})[-_.\/ ]?(\d{2})/); // AAAA MM DD
  if (m) {
    const y = m[1], mo = m[2], d = m[3];
    if (+mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31) return `${y}-${mo}-${d}`;
  }
  m = s.match(/(\d{2})[-_.\/ ](\d{2})[-_.\/ ](20\d{2})/); // DD MM AAAA
  if (m) {
    const d = m[1], mo = m[2], y = m[3];
    if (+mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31) return `${y}-${mo}-${d}`;
  }
  return null;
}

// Importa el HISTÓRICO de inventarios diarios de la carpeta de Drive, por lotes.
// Cada archivo se guarda como una foto (fecha_snapshot) sacada de su nombre.
// Solo carga las bodegas externas (es lo que se necesita para los motivos).
export async function importarInventarioHistorico(
  skip = 0,
  take = 10
): Promise<{
  ok: boolean;
  total: number;
  procesados: number;
  siguiente_skip: number | null;
  detalle: any[];
}> {
  const admin = createAdminClient();
  const folderId = process.env.DRIVE_FOLDER_ID;
  if (!folderId) throw new Error("Falta DRIVE_FOLDER_ID");
  const drive = driveClient();

  // Listar TODOS los archivos de inventario de la carpeta (paginado).
  const all: any[] = [];
  let pageToken: string | undefined;
  do {
    const list = await drive.files.list({
      q: `'${folderId}' in parents and trashed=false`,
      orderBy: "name",
      fields: "nextPageToken, files(id,name,mimeType,modifiedTime)",
      pageSize: 200,
      pageToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    for (const f of list.data.files ?? []) {
      const mt = f.mimeType || "";
      const n = (f.name || "").toLowerCase();
      if (
        mt === "application/vnd.google-apps.spreadsheet" ||
        mt === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
        mt === "application/vnd.ms-excel.sheet.macroEnabled.12" ||
        n.endsWith(".xlsx") ||
        n.endsWith(".xlsm")
      )
        all.push(f);
    }
    pageToken = (list.data as any).nextPageToken || undefined;
  } while (pageToken);
  all.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  const total = all.length;
  const lote = all.slice(skip, skip + take);

  const { data: bodegas } = await admin.from("bodegas").select("id, codigo");
  const idByCode: Record<string, number> = {};
  const extIds: number[] = [];
  (bodegas ?? []).forEach((b: any) => {
    idByCode[b.codigo] = b.id;
    if (CODIGOS_EXTERNOS.has(b.codigo)) extIds.push(b.id);
  });

  const detalle: any[] = [];

  for (const f of lote) {
    try {
      let fecha = fechaDeNombre(f.name || "");
      let fuente = "nombre";
      if (!fecha) {
        fecha = String(f.modifiedTime || "").slice(0, 10) || null;
        fuente = "modificado";
      }
      if (!fecha) {
        detalle.push({ archivo: f.name, error: "no se pudo determinar la fecha" });
        continue;
      }
      const { buf } = await descargarPorId(f.id);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buf as any);
      const ws = wb.getWorksheet(SHEET) ?? wb.worksheets[0];
      if (!ws) {
        detalle.push({ archivo: f.name, fecha, error: "sin hoja legible" });
        continue;
      }
      const headers: string[] = [];
      ws.getRow(1).eachCell({ includeEmpty: true }, (c, col) => (headers[col] = String(c.value ?? "").trim()));
      const inv = new Map<string, any>();
      const prodFile = new Map<string, string | null>(); // SKUs de ESTE archivo (para la FK)
      ws.eachRow((row, rn) => {
        if (rn === 1) return;
        const o: any = {};
        row.eachCell({ includeEmpty: true }, (c, col) => {
          let v: any = c.value;
          if (v && typeof v === "object" && "result" in v) v = (v as any).result;
          if (v && typeof v === "object" && "text" in v) v = (v as any).text;
          o[headers[col]] = v;
        });
        const codeArch = String(o["Bodega"] ?? "").trim();
        const codigo = MAP[codeArch];
        if (!codigo || !CODIGOS_EXTERNOS.has(codigo)) return;
        const articulo = String(o["Artículo"] ?? o["Articulo"] ?? "").trim();
        if (!articulo) return;
        const bid = idByCode[codigo];
        if (!bid) return;
        const desc = o["Descripcion"] ?? o["Descripción"] ?? null;
        const prev = prodFile.get(articulo);
        if (!prodFile.has(articulo) || (!prev && desc)) prodFile.set(articulo, desc ? String(desc) : null);
        const k = `${bid}|${articulo}`;
        const cur = inv.get(k) ?? {
          fecha_snapshot: fecha,
          bodega_id: bid,
          articulo,
          cantidad_inventario: 0,
          cantidad_disponible: 0,
          galones: 0,
          costo_total: 0,
        };
        cur.cantidad_inventario += nnum(o["Cantidad Inventario"]);
        cur.cantidad_disponible += nnum(o["Cantidad Inv Disponible"]);
        cur.galones += nnum(o["Galones"]);
        cur.costo_total += nnum(o["Costo Total"]);
        inv.set(k, cur);
      });
      const rows = Array.from(inv.values());
      // Asegura los productos (FK) de ESTE archivo ANTES de insertar su inventario.
      const prodsFile = Array.from(prodFile.entries()).map(([articulo, descripcion]) => ({ articulo, descripcion }));
      for (let i = 0; i < prodsFile.length; i += 500) {
        const { error } = await admin.from("productos").upsert(prodsFile.slice(i, i + 500), { onConflict: "articulo" });
        if (error) throw new Error(`productos: ${error.message}`);
      }
      // Reemplaza solo las bodegas externas de esa fecha (no toca el snapshot completo del día de hoy).
      if (extIds.length > 0) {
        await admin.from("inventario").delete().eq("fecha_snapshot", fecha).in("bodega_id", extIds);
      }
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await admin.from("inventario").insert(rows.slice(i, i + 500));
        if (error) throw new Error(error.message);
      }
      detalle.push({ archivo: f.name, fecha, fuente, filas: rows.length });
    } catch (e: any) {
      detalle.push({ archivo: f.name, error: e?.message ?? "error" });
    }
  }

  const siguiente = skip + take < total ? skip + take : null;
  return { ok: true, total, procesados: lote.length, siguiente_skip: siguiente, detalle };
}

async function filasDeHoja(buf: Buffer, nombreHoja: string): Promise<any[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as any);
  const ws = wb.getWorksheet(nombreHoja) ?? wb.worksheets[0];
  if (!ws) throw new Error("El archivo no tiene hojas legibles");
  const headers: string[] = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (cell, col) => {
    headers[col] = String(cell.value ?? "").trim();
  });
  const rows: any[] = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const obj: any = {};
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      let v: any = cell.value;
      if (v && typeof v === "object" && "result" in v) v = (v as any).result;
      if (v && typeof v === "object" && "text" in v) v = (v as any).text;
      obj[headers[col]] = v;
    });
    rows.push(obj);
  });
  return rows;
}

const DESP_TAB = "(PRO-F-04) DespachosProlub";
const REP_ENT_TAB = "Rep Ent";
const EXT_ORIGENES = new Set([
  "CONSIGNACION BOGOTA",
  "BODEGA MOSQUERA",
  "BOGOTA",
  "CONSIGNACION CALI",
  "BODEGA CALI",
  "BODEGA BARRANQUILLA",
  "BODEGA MEDELLIN",
]);
function ciudadBodega(o: string): string {
  const u = o.toUpperCase();
  if (u.includes("IBAGUE")) return "Ibagué";
  if (u.includes("BOGOTA") || u.includes("MOSQUERA")) return "Bogotá";
  if (u.includes("CALI")) return "Cali";
  if (u.includes("BARRANQUILLA")) return "Barranquilla";
  if (u.includes("MEDELLIN")) return "Medellín";
  return o;
}
function periodoDe(v: any): string | null {
  let dt: Date | null = null;
  if (v instanceof Date) dt = v;
  else if (typeof v === "number" && v > 20000 && v < 80000) {
    // Número de serie de fecha de Google/Excel (días desde 1899-12-30)
    dt = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
  } else if (typeof v === "string") {
    const m = v.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/); // DD-MM-YYYY
    if (m) dt = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    else {
      const d = new Date(v);
      if (!isNaN(d.getTime())) dt = d;
    }
  }
  if (!dt || isNaN(dt.getTime())) return null;
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

function fechaISO(v: any): string | null {
  let dt: Date | null = null;
  if (v instanceof Date) dt = v;
  else if (typeof v === "number" && v > 20000 && v < 80000)
    dt = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
  else if (typeof v === "string") {
    const m = v.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (m) dt = new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])));
    else {
      const d = new Date(v);
      if (!isNaN(d.getTime())) dt = d;
    }
  }
  if (!dt || isNaN(dt.getTime())) return null;
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function basePv(remision: string): string | null {
  const s = String(remision || "").trim().toUpperCase();
  if (!s.startsWith("PV")) return null;
  return s.replace(/-R\d+\s*$/, "").trim();
}

// Normaliza cualquier columna candidata (FACTURA, REMISION2, AUDI1) a la
// misma forma que base_pv (mayúsculas, sin sufijo de revisión -R#), para
// poder cruzarla contra ventas_pv. Devuelve null si queda vacía.
function normKey(v: any): string | null {
  const s = String(v ?? "").trim().toUpperCase().replace(/-R\d+\s*$/, "").trim();
  return s || null;
}

export async function sincronizarDespachos(): Promise<SyncResult> {
  const admin = createAdminClient();
  const fecha = fechaBogota();
  try {
    const fileId = process.env.DRIVE_DESPACHOS_FILE_ID;
    if (!fileId) throw new Error("Falta DRIVE_DESPACHOS_FILE_ID");
    const sheets = sheetsClient();
    // Fuentes de despachos: la hoja actual + (opcional) una hoja histórica
    // con los años anteriores. Se combinan y se acumulan por mes.
    const fuentes: { fileId: string; tab: string }[] = [{ fileId, tab: DESP_TAB }];
    if (process.env.DRIVE_DESPACHOS_HIST_FILE_ID) {
      fuentes.push({
        fileId: process.env.DRIVE_DESPACHOS_HIST_FILE_ID,
        tab: process.env.DRIVE_DESPACHOS_HIST_TAB || DESP_TAB,
      });
    }
    // Índices de columna (0-based) en la pestaña DespachosProlub.
    // Ojo: la columna 26 ("CANAL") trae otra clasificación; el canal real
    // (DIRECTA RETAIL, INDUSTRIA, ...) está en la 45 ("CANAL") y 47 ("CANAL2").
    // REMISION2 = columna T (índice 19); AUDI1 = columna X (índice 23).
    const C = { FECHA: 1, REMISION: 2, FACTURA: 3, ORIGEN: 4, CIUDAD: 5, KILOS: 6, TARIFA: 7, CLIENTE: 8, UNIDADES: 10, REMISION2: 19, AUDI1: 23, CANAL_B: 45, CANAL_C: 47 };
    const canalDe = (row: any[]) => String(row[C.CANAL_B] ?? row[C.CANAL_C] ?? "").trim();

    const agg = new Map<string, any>();
    const detalle: any[] = [];
    const avisos: string[] = [];
    // Leer todas las fuentes y juntar sus filas (saltando el encabezado de cada una).
    const todas: any[][] = [];
    for (const f of fuentes) {
      try {
        const resp = await sheets.spreadsheets.values.get({
          spreadsheetId: f.fileId,
          range: `'${f.tab}'`,
          valueRenderOption: "UNFORMATTED_VALUE",
          dateTimeRenderOption: "SERIAL_NUMBER",
        });
        const vals = (resp.data.values ?? []) as any[][];
        for (let i = 1; i < vals.length; i++) todas.push(vals[i] ?? []);
      } catch (e: any) {
        avisos.push(`No se pudo leer la hoja ${f.fileId} (pestaña "${f.tab}"): ${e?.message ?? e}`);
      }
    }
    const nombre =
      "Seguimiento de Entrega" +
      (fuentes.length > 1 ? ` (${fuentes.length} hojas)` : "") +
      (avisos.length ? ` — ⚠ ${avisos.join(" | ")}` : "");

    for (let i = 0; i < todas.length; i++) {
      const row = todas[i] ?? [];
      const periodo = periodoDe(row[C.FECHA]);
      if (!periodo) continue;
      const origen = String(row[C.ORIGEN] ?? "").trim();
      if (!origen) continue;
      const canal = canalDe(row);
      const es_ext = EXT_ORIGENES.has(origen);
      const tipo = es_ext ? "ext" : origen.toUpperCase().includes("IBAGUE") ? "principal" : "otra";
      const ciudad_entrega = String(row[C.CIUDAD] ?? "").trim();
      const key = `${periodo}|${origen}|${canal}|${ciudad_entrega}`;
      const cur = agg.get(key) ?? {
        periodo, origen, tipo_origen: tipo, ciudad_bodega: ciudadBodega(origen),
        canal, ciudad_entrega, num_despachos: 0, kilos: 0, tarifa: 0, unidades: 0,
      };
      cur.num_despachos += 1;
      cur.kilos += nnum(row[C.KILOS]);
      cur.tarifa += nnum(row[C.TARIFA]);
      cur.unidades += nnum(row[C.UNIDADES]);
      agg.set(key, cur);

      // Detalle por envío (para el cruce con pedidos PV)
      const remision = String(row[C.REMISION] ?? "").trim();
      const factura = String(row[C.FACTURA] ?? "").trim();
      const remision2 = String(row[C.REMISION2] ?? "").trim();
      const audi1 = String(row[C.AUDI1] ?? "").trim();
      detalle.push({
        fecha: fechaISO(row[C.FECHA]),
        periodo,
        remision,
        base_pv: basePv(remision),
        factura,
        remision2,
        audi1,
        // Claves de respaldo para el cruce (FACTURA, REMISION2, AUDI1).
        base_factura: normKey(factura),
        base_remision2: normKey(remision2),
        base_audi1: normKey(audi1),
        origen,
        tipo_origen: tipo,
        ciudad_bodega: ciudadBodega(origen),
        canal,
        ciudad_entrega,
        cliente: String(row[C.CLIENTE] ?? "").trim(),
      });
    }

    // --- Pestaña "Rep Ent": despachos/facturas adicionales para el cruce. ---
    // Formato distinto (respuestas de formulario). No tiene ORIGEN, así que
    // NO alimenta la gráfica externa/Ibagué; solo el detalle para el cruce.
    // Índices 0-based: D=No.FACTURA(3), E=REMISION/TRASLADO(4), F=REMISION-TRASLADO(5),
    // G=CIUDAD(6), H=CLIENTE(7), I=FECHA REMISION(8), K=FECHA DESPACHO(10),
    // S=FACTU2(18), T=REMI2(19), W=LLAVE UNIVERSAL(22), X=FVE(23), Y=CANAL(24).
    const RE = { FACTURA: 3, REM_ALT: 4, REMISION: 5, CIUDAD: 6, CLIENTE: 7, F_REM: 8, F_DESP: 10, FACTU2: 18, REMI2: 19, LLAVE: 22, FVE: 23, CANAL: 24 };
    const fileIds = Array.from(new Set(fuentes.map((f) => f.fileId)));
    for (const fid of fileIds) {
      let vals: any[][] = [];
      try {
        const resp = await sheets.spreadsheets.values.get({
          spreadsheetId: fid,
          range: `'${REP_ENT_TAB}'`,
          valueRenderOption: "UNFORMATTED_VALUE",
          dateTimeRenderOption: "SERIAL_NUMBER",
        });
        vals = (resp.data.values ?? []) as any[][];
      } catch (e: any) {
        avisos.push(`No se pudo leer "${REP_ENT_TAB}" en ${fid}: ${e?.message ?? e}`);
        continue;
      }
      for (let i = 1; i < vals.length; i++) {
        const row = vals[i] ?? [];
        const fechaRaw = row[RE.F_DESP] ?? row[RE.F_REM];
        const periodo = periodoDe(fechaRaw);
        if (!periodo) continue;
        const remision = String(row[RE.REMISION] ?? row[RE.REM_ALT] ?? "").trim();
        const factura = String(row[RE.FACTURA] ?? row[RE.FACTU2] ?? "").trim();
        const base_pv = basePv(remision) ?? basePv(String(row[RE.REMI2] ?? ""));
        // Sin PV ni factura no aporta al cruce.
        if (!base_pv && !factura) continue;
        detalle.push({
          fecha: fechaISO(fechaRaw),
          periodo,
          remision,
          base_pv,
          factura,
          remision2: String(row[RE.REMI2] ?? "").trim(),
          audi1: String(row[RE.LLAVE] ?? row[RE.FVE] ?? "").trim(),
          base_factura: normKey(factura),
          base_remision2: normKey(row[RE.REMI2]),
          base_audi1: normKey(row[RE.LLAVE] ?? row[RE.FVE]),
          origen: "REP ENT",
          tipo_origen: "otra",
          ciudad_bodega: "",
          canal: String(row[RE.CANAL] ?? "").trim(),
          ciudad_entrega: String(row[RE.CIUDAD] ?? "").trim(),
          cliente: String(row[RE.CLIENTE] ?? "").trim(),
        });
      }
    }

    const filas = Array.from(agg.values());
    // Acumular histórico: solo reemplazamos los meses (periodos) que vienen en
    // las hojas; los meses anteriores que ya no estén se conservan.
    const periodosReales = Array.from(new Set(filas.map((f) => f.periodo)));
    const periodosDetalle = Array.from(new Set(detalle.map((d) => d.periodo)));
    if (periodosReales.length > 0) {
      const { error: eDel } = await admin.from("despachos_reales").delete().in("periodo", periodosReales);
      if (eDel) throw new Error(`despachos_reales (limpieza): ${eDel.message}`);
    }
    for (let i = 0; i < filas.length; i += 500) {
      const { error } = await admin.from("despachos_reales").insert(filas.slice(i, i + 500));
      if (error) throw new Error(`despachos_reales: ${error.message}`);
    }
    // Detalle: mismo criterio (reemplaza solo los periodos presentes).
    if (periodosDetalle.length > 0) {
      const { error: eDelD } = await admin.from("despachos_detalle").delete().in("periodo", periodosDetalle);
      if (eDelD) throw new Error(`despachos_detalle (limpieza): ${eDelD.message}`);
    }
    for (let i = 0; i < detalle.length; i += 1000) {
      const { error } = await admin.from("despachos_detalle").insert(detalle.slice(i, i + 1000));
      if (error) throw new Error(`despachos_detalle: ${error.message}`);
    }
    // Mantiene al día las ciudades de entrega por bodega (aditivo, no borra
    // asignaciones manuales). Si falla, no debe tumbar la sincronización.
    try {
      await autoAsignarCiudades(admin);
    } catch (e) {
      console.error("autoAsignarCiudades:", e);
    }
    await admin.from("sync_log").insert({
      fuente: "drive-despachos",
      archivo: nombre,
      fecha_snapshot: fecha,
      filas: filas.length,
      exito: true,
    });
    return { ok: true, archivo: nombre, fecha, filas: filas.length };
  } catch (e: any) {
    const msg = e?.message ?? "Error desconocido";
    await admin.from("sync_log").insert({ fuente: "drive-despachos", fecha_snapshot: fecha, filas: 0, exito: false, error: msg });
    return { ok: false, error: msg };
  }
}

export interface SyncResult {
  ok: boolean;
  archivo?: string;
  fecha?: string;
  filas?: number;
  filas_principal?: number;
  error?: string;
}

// Códigos de bodega del sistema que son externas (para el modelo EOQ).
const CODIGOS_EXTERNOS = new Set([
  "equitel_bogota",
  "equitel_barranquilla",
  "equitel_cali",
  "equitel_medellin",
  "ol_t_cali",
  "ol_t_bogota",
]);
const VENTAS_TAB = "REPORTE DE VENTAS";

// Devuelve el archivo de ventas más reciente: de la carpeta DRIVE_VENTAS_FOLDER_ID
// (toma el .xlsx más nuevo) o, si no hay carpeta, del archivo DRIVE_VENTAS_FILE_ID.
async function bufferVentas(): Promise<{ nombre: string; buf: Buffer }> {
  const folderId = process.env.DRIVE_VENTAS_FOLDER_ID;
  if (folderId) {
    const drive = driveClient();
    const list = await drive.files.list({
      q: `'${folderId}' in parents and trashed=false`,
      orderBy: "modifiedTime desc",
      fields: "files(id,name,mimeType,modifiedTime)",
      pageSize: 30,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    const files = (list.data.files ?? []).filter((f) => {
      const m = f.mimeType || "";
      return (
        m === "application/vnd.google-apps.spreadsheet" ||
        m === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
        (f.name || "").toLowerCase().endsWith(".xlsx")
      );
    });
    if (files.length === 0) throw new Error("No se encontró ningún archivo de ventas en la carpeta de Drive");
    return await descargarPorId(files[0].id!);
  }
  const fileId = process.env.DRIVE_VENTAS_FILE_ID;
  if (!fileId) throw new Error("Falta DRIVE_VENTAS_FOLDER_ID (carpeta con el reporte de ventas)");
  return await descargarPorId(fileId);
}

// Quita acentos y normaliza a MAYÚSCULAS/espacios simples (para comparar encabezados).
function normHdr(v: any): string {
  let s = v;
  if (s && typeof s === "object") s = s.text ?? s.result ?? s.richText?.map((r: any) => r.text).join("") ?? "";
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();
}
const celTexto = (v: any): string => {
  if (v && typeof v === "object") {
    if (v instanceof Date) return v.toISOString();
    return String(v.text ?? v.result ?? v.richText?.map((r: any) => r.text).join("") ?? "");
  }
  return String(v ?? "");
};

// Sincroniza el reporte de ventas (archivo .xlsx en Drive) hacia ventas_detalle:
// cantidades despachadas por SKU / bodega externa / mes. Alimenta el EOQ.
// Lee la pestaña "REPORTE DE VENTAS" en streaming (el archivo es grande).
export async function sincronizarVentas(): Promise<SyncResult> {
  const admin = createAdminClient();
  const fecha = fechaBogota();
  try {
    const { nombre, buf } = await bufferVentas();

    // Detecta la fila de encabezados y mapea las columnas que necesitamos.
    const OBJETIVO: Record<string, string> = {
      "FECHA FACTURA": "FECHA",
      "BODEGA": "BODEGA",
      "ZONA": "ZONA",
      "ARTICULO": "ARTICULO",
      "DESCRIPCION": "DESCRIPCION",
      "CANTIDAD PEDIDA": "CANTIDAD",
      "GALONES": "GALONES",
      "UNIDAD DE NEGOCIO": "UNIDAD",
      // Cliente (varios nombres posibles del encabezado del reporte).
      "CLIENTE": "CLIENTE",
      "NOMBRE CLIENTE": "CLIENTE",
      "NOMBRE DEL CLIENTE": "CLIENTE",
      "RAZON SOCIAL": "CLIENTE",
      "CLIENTE FACTURA": "CLIENTE",
      // Ciudad de entrega (para el consumo por ciudad de las bodegas de despacho).
      "CIUDAD ENTREGA": "CIUDAD",
      "CIUDAD DE ENTREGA": "CIUDAD",
      "CIUDAD DESTINO": "CIUDAD",
      "CIUDAD DE DESTINO": "CIUDAD",
      "CIUDAD": "CIUDAD",
      "MUNICIPIO": "CIUDAD",
      "MUNICIPIO ENTREGA": "CIUDAD",
      "DESTINO": "CIUDAD",
      // Para la revisión de motivos (despacho desde Ibagué vs bodega externa).
      "REMISION": "REMISION",
      "NUMERO REMISION": "REMISION",
      "NOMBRE BODEGA": "BODEGA_NOMBRE",
      "NIT": "NIT",
    };
    function detectar(values: any[]): Record<string, number> | null {
      const map: Record<string, number> = {};
      for (let c = 1; c < values.length; c++) {
        const h = normHdr(values[c]);
        if (OBJETIVO[h] && !(OBJETIVO[h] in map)) map[OBJETIVO[h]] = c;
      }
      // Es la fila de encabezados del reporte si trae al menos estas columnas.
      if ("FECHA" in map && "BODEGA" in map && "ARTICULO" in map && "CANTIDAD" in map) return map;
      return null;
    }

    const agg = new Map<string, any>();
    const aggCli = new Map<string, any>(); // por periodo|codigo|articulo|cliente
    const aggCiudad = new Map<string, any>(); // por periodo|ciudad_norm|articulo (consumo por ciudad de entrega)
    const aggLineas = new Map<string, any>(); // por periodo|pv|articulo|bodega_nombre (detalle de remisión para motivos)
    let col: Record<string, number> | null = null;

    const reader = new (ExcelJS as any).stream.xlsx.WorkbookReader(Readable.from(buf), {
      worksheets: "emit",
      sharedStrings: "cache",
      styles: "ignore",
      hyperlinks: "ignore",
      entries: "ignore",
    });

    for await (const ws of reader) {
      let localCol: Record<string, number> | null = null;
      for await (const row of ws) {
        const values = row.values as any[]; // 1-based (índice 0 vacío)
        if (!localCol) {
          const m = detectar(values);
          if (m) localCol = m;
          continue;
        }
        const periodo = periodoDe(values[localCol.FECHA]);
        if (!periodo) continue;
        const articulo = celTexto(values[localCol.ARTICULO]).trim();
        if (!articulo) continue;

        // Variables compartidas de la línea.
        const ciudad = localCol.CIUDAD ? celTexto(values[localCol.CIUDAD]).trim() : "";
        const ciudad_norm = normCiudad(ciudad);
        const cant = nnum(values[localCol.CANTIDAD]);
        const gal = localCol.GALONES ? nnum(values[localCol.GALONES]) : 0;
        const unidad = localCol.UNIDAD ? celTexto(values[localCol.UNIDAD]).toUpperCase() : "";
        const esRetail = unidad.includes("RETAIL");
        const bod = celTexto(values[localCol.BODEGA]).trim();

        // Consumo por CIUDAD DE ENTREGA: se acumula para TODAS las ventas con
        // ciudad (sin importar la bodega).
        if (ciudad_norm) {
          const kc = `${periodo}|${ciudad_norm}|${articulo}`;
          const cc = aggCiudad.get(kc) ?? {
            periodo, ciudad, ciudad_norm, articulo,
            cantidad: 0, cantidad_retail: 0, galones: 0,
          };
          cc.cantidad += cant;
          if (esRetail) cc.cantidad_retail += cant;
          cc.galones += gal;
          aggCiudad.set(kc, cc);
        }

        // Detalle por remisión (para la revisión de motivos Ibagué vs externa).
        // Se guarda TODA línea con ciudad y remisión, de cualquier bodega.
        if (ciudad_norm && localCol.REMISION) {
          const remision = celTexto(values[localCol.REMISION]).trim();
          const pv = remision.toUpperCase().replace(/-R\d+\s*$/, "").trim();
          if (pv) {
            const bodNom = localCol.BODEGA_NOMBRE ? celTexto(values[localCol.BODEGA_NOMBRE]).trim() : "";
            // "Salió de Ibagué/central" = la línea NO despachó desde una bodega
            // externa satélite (equitel_* / ol_t_*). Cubre la planta de Ibagué y
            // todas sus bodegas centrales (MATERIAL POP, reservas, novedades,
            // consignaciones, etc.), que no están en el MAP de externas. Solo si
            // la bodega que despachó es una externa, la línea salió de la externa.
            const codigoBod = MAP[bod];
            const esExterna = !!codigoBod && CODIGOS_EXTERNOS.has(codigoBod);
            const esIbague = !esExterna;
            const kl = `${periodo}|${pv}|${articulo}|${bodNom}`;
            const cl = aggLineas.get(kl) ?? {
              periodo,
              fecha: fechaISO(values[localCol.FECHA]),
              pv,
              remision,
              cliente: localCol.CLIENTE ? celTexto(values[localCol.CLIENTE]).trim() : "",
              nit: localCol.NIT ? celTexto(values[localCol.NIT]).trim() : "",
              ciudad,
              ciudad_norm,
              bodega_nombre: bodNom,
              es_ibague: esIbague,
              articulo,
              descripcion: localCol.DESCRIPCION ? celTexto(values[localCol.DESCRIPCION]).trim() : "",
              cantidad: 0,
              unidad_negocio: unidad,
              es_retail: esRetail,
            };
            cl.cantidad += cant;
            aggLineas.set(kl, cl);
          }
        }

        const codigo = MAP[bod];
        if (!codigo || !CODIGOS_EXTERNOS.has(codigo)) continue;
        const key = `${periodo}|${codigo}|${articulo}`;
        const cur = agg.get(key) ?? {
          periodo,
          codigo,
          articulo,
          descripcion: localCol.DESCRIPCION ? celTexto(values[localCol.DESCRIPCION]).trim() : "",
          zona: localCol.ZONA ? celTexto(values[localCol.ZONA]).trim() : "",
          cantidad: 0,
          cantidad_retail: 0,
          galones: 0,
        };
        cur.cantidad += cant;
        if (unidad.includes("RETAIL")) cur.cantidad_retail += cant;
        cur.galones += gal;
        agg.set(key, cur);

        // Detalle por cliente (para ver el movimiento del producto por cliente).
        const cliente = (localCol.CLIENTE ? celTexto(values[localCol.CLIENTE]).trim() : "") || "(sin cliente)";
        const keyc = `${key}|${cliente}`;
        const curc = aggCli.get(keyc) ?? { periodo, codigo, articulo, cliente, cantidad: 0, galones: 0 };
        curc.cantidad += cant;
        curc.galones += gal;
        aggCli.set(keyc, curc);
      }
      if (localCol) {
        col = localCol;
        break; // ya procesamos la hoja del reporte de ventas
      }
    }
    if (!col) throw new Error(`No se encontró la pestaña "${VENTAS_TAB}" (o sus encabezados) en ${nombre}`);

    const filas = Array.from(agg.values());
    // Acumular histórico: reemplazamos solo los meses presentes en el archivo.
    const periodos = Array.from(new Set(filas.map((f) => f.periodo)));
    if (periodos.length > 0) {
      const { error: eDel } = await admin.from("ventas_detalle").delete().in("periodo", periodos);
      if (eDel) throw new Error(`ventas_detalle (limpieza): ${eDel.message}`);
    }
    for (let i = 0; i < filas.length; i += 1000) {
      const { error } = await admin.from("ventas_detalle").insert(filas.slice(i, i + 1000));
      if (error) throw new Error(`ventas_detalle: ${error.message}`);
    }

    // Detalle por cliente (mismo criterio de reemplazo por periodo).
    const filasCli = Array.from(aggCli.values());
    if (periodos.length > 0) {
      await admin.from("ventas_detalle_cliente").delete().in("periodo", periodos);
    }
    for (let i = 0; i < filasCli.length; i += 1000) {
      const { error } = await admin.from("ventas_detalle_cliente").insert(filasCli.slice(i, i + 1000));
      if (error) throw new Error(`ventas_detalle_cliente: ${error.message}`);
    }

    // Ventas por ciudad de entrega (consumo por ciudad de las bodegas de despacho).
    const filasCiudad = Array.from(aggCiudad.values());
    const periodosCiudad = Array.from(new Set(filasCiudad.map((f) => f.periodo)));
    if (periodosCiudad.length > 0) {
      await admin.from("ventas_ciudad").delete().in("periodo", periodosCiudad);
    }
    for (let i = 0; i < filasCiudad.length; i += 1000) {
      const { error } = await admin.from("ventas_ciudad").insert(filasCiudad.slice(i, i + 1000));
      if (error) throw new Error(`ventas_ciudad: ${error.message}`);
    }

    // Detalle por remisión (para la revisión de motivos de despacho desde Ibagué).
    const filasLineas = Array.from(aggLineas.values());
    const periodosLineas = Array.from(new Set(filasLineas.map((f) => f.periodo)));
    if (periodosLineas.length > 0) {
      await admin.from("despacho_lineas").delete().in("periodo", periodosLineas);
    }
    for (let i = 0; i < filasLineas.length; i += 1000) {
      const { error } = await admin.from("despacho_lineas").insert(filasLineas.slice(i, i + 1000));
      if (error) throw new Error(`despacho_lineas: ${error.message}`);
    }

    await admin.from("sync_log").insert({
      fuente: "drive-ventas",
      archivo: nombre,
      fecha_snapshot: fecha,
      filas: filas.length,
      exito: true,
    });
    return { ok: true, archivo: nombre, fecha, filas: filas.length };
  } catch (e: any) {
    const msg = e?.message ?? "Error desconocido";
    await admin.from("sync_log").insert({ fuente: "drive-ventas", fecha_snapshot: fecha, filas: 0, exito: false, error: msg });
    return { ok: false, error: msg };
  }
}

export async function sincronizarInventario(): Promise<SyncResult> {
  const admin = createAdminClient();
  const fecha = fechaBogota();
  try {
    const { nombre, buf } = await descargarArchivoReciente();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as any);
    const ws = wb.getWorksheet(SHEET) ?? wb.worksheets[0];
    if (!ws) throw new Error("El archivo no tiene hojas legibles");
    const headers: string[] = [];
    ws.getRow(1).eachCell({ includeEmpty: true }, (cell, col) => {
      headers[col] = String(cell.value ?? "").trim();
    });
    const rows: any[] = [];
    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const obj: any = {};
      row.eachCell({ includeEmpty: true }, (cell, col) => {
        let v: any = cell.value;
        if (v && typeof v === "object" && "result" in v) v = (v as any).result;
        if (v && typeof v === "object" && "text" in v) v = (v as any).text;
        obj[headers[col]] = v;
      });
      rows.push(obj);
    });

    // mapa código bodega del sistema -> id
    const { data: bodegas } = await admin.from("bodegas").select("id, codigo");
    const idByCode: Record<string, number> = {};
    (bodegas ?? []).forEach((b: any) => (idByCode[b.codigo] = b.id));

    // agregación por (bodega, articulo) + inventario_principal (solo A11-001)
    const inv = new Map<string, any>();
    const prin = new Map<string, any>();
    const productos = new Map<string, string>(); // articulo -> descripcion

    for (const r of rows) {
      const codeArch = String(r["Bodega"] ?? "").trim();
      const codigo = MAP[codeArch];
      if (!codigo) continue;
      const articulo = String(r["Artículo"] ?? r["Articulo"] ?? "").trim();
      if (!articulo) continue;
      const bodega_id = idByCode[codigo];
      if (!bodega_id) continue;
      const desc = r["Descripcion"] ?? r["Descripción"] ?? null;
      if (desc && !productos.has(articulo)) productos.set(articulo, String(desc));

      const key = `${bodega_id}|${articulo}`;
      const cur = inv.get(key) ?? {
        fecha_snapshot: fecha,
        bodega_id,
        articulo,
        cantidad_inventario: 0,
        cantidad_disponible: 0,
        galones: 0,
        costo_total: 0,
      };
      cur.cantidad_inventario += nnum(r["Cantidad Inventario"]);
      cur.cantidad_disponible += nnum(r["Cantidad Inv Disponible"]);
      cur.galones += nnum(r["Galones"]);
      cur.costo_total += nnum(r["Costo Total"]);
      inv.set(key, cur);

      if (codeArch === "A11-001") {
        const p = prin.get(articulo) ?? {
          articulo,
          cantidad_disponible: 0,
          cantidad_inventario: 0,
          galones: 0,
          costo_total: 0,
        };
        p.cantidad_disponible += nnum(r["Cantidad Inv Disponible"]);
        p.cantidad_inventario += nnum(r["Cantidad Inventario"]);
        p.galones += nnum(r["Galones"]);
        p.costo_total += nnum(r["Costo Total"]);
        prin.set(articulo, p);
      }
    }

    // 1) asegurar productos (FK)
    const prods = Array.from(productos.entries()).map(([articulo, descripcion]) => ({ articulo, descripcion }));
    for (let i = 0; i < prods.length; i += 500) {
      await admin.from("productos").upsert(prods.slice(i, i + 500), { onConflict: "articulo" });
    }

    // 2) inventario del día: reemplazar el snapshot de hoy
    const invRows = Array.from(inv.values());
    await admin.from("inventario").delete().eq("fecha_snapshot", fecha);
    for (let i = 0; i < invRows.length; i += 500) {
      const { error } = await admin.from("inventario").insert(invRows.slice(i, i + 500));
      if (error) throw new Error(`inventario: ${error.message}`);
    }

    // 3) inventario principal (A11-001) actual
    const prinRows = Array.from(prin.values());
    await admin.from("inventario_principal").delete().gte("cantidad_inventario", -1);
    for (let i = 0; i < prinRows.length; i += 500) {
      const { error } = await admin.from("inventario_principal").insert(prinRows.slice(i, i + 500));
      if (error) throw new Error(`inventario_principal: ${error.message}`);
    }

    await admin.from("sync_log").insert({
      fuente: "drive",
      archivo: nombre,
      fecha_snapshot: fecha,
      filas: invRows.length,
      exito: true,
    });

    return { ok: true, archivo: nombre, fecha, filas: invRows.length, filas_principal: prinRows.length };
  } catch (e: any) {
    const msg = e?.message ?? "Error desconocido";
    await admin.from("sync_log").insert({ fuente: "drive", fecha_snapshot: fecha, filas: 0, exito: false, error: msg });
    return { ok: false, error: msg };
  }
}
