import ExcelJS from "exceljs";
import { createAdminClient } from "@/lib/supabase/server";

const MORADO = "FF3B2860";
const ROJO = "FFD40024";

// Genera un Excel con UNA PESTAÑA POR BODEGA, listando las ciudades de entrega
// que alimentan su consumo (igual que la pestaña de OL&T Bogotá en el Drive).
export async function generarCiudadesWorkbook(): Promise<ExcelJS.Workbook> {
  const admin = createAdminClient();

  const [{ data: bodegasData }, { data: ciudadesData }] = await Promise.all([
    admin.from("bodegas").select("id, nombre").eq("es_externa", true).order("nombre"),
    admin.from("bodega_ciudades").select("bodega_id, ciudad").order("ciudad"),
  ]);
  const bodegas = (bodegasData ?? []) as { id: number; nombre: string }[];
  const ciudades = (ciudadesData ?? []) as { bodega_id: number; ciudad: string }[];

  const porBodega = new Map<number, string[]>();
  for (const c of ciudades) {
    if (!porBodega.has(c.bodega_id)) porBodega.set(c.bodega_id, []);
    porBodega.get(c.bodega_id)!.push(c.ciudad);
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = "Abastecimiento Bodegas Externas · Prolub";

  // Pestaña resumen al inicio.
  const idx = wb.addWorksheet("Resumen", { properties: { tabColor: { argb: ROJO } } });
  idx.getCell(1, 1).value = "Ciudades de entrega por bodega";
  idx.getCell(1, 1).font = { bold: true, size: 14, color: { argb: MORADO } };
  idx.getRow(3).values = ["Bodega", "Ciudades"];
  idx.getRow(3).font = { bold: true };
  bodegas.forEach((b, i) => {
    idx.getRow(4 + i).values = [b.nombre, (porBodega.get(b.id) ?? []).length];
  });
  idx.getColumn(1).width = 32;
  idx.getColumn(2).width = 14;

  for (const b of bodegas) {
    const lista = (porBodega.get(b.id) ?? []).slice().sort((a, z) => a.localeCompare(z));
    const nombreHoja = b.nombre.slice(0, 31).replace(/[\\/?*[\]:]/g, " ");
    const ws = wb.addWorksheet(nombreHoja);
    ws.getCell(1, 1).value = `CIUDADES DE ENTREGA — ${b.nombre}`;
    ws.getCell(1, 1).font = { bold: true, size: 12, color: { argb: MORADO } };
    const hr = ws.getRow(3);
    hr.getCell(1).value = "CIUDAD DE ENTREGA";
    hr.getCell(2).value = "DESPACHAR DESDE";
    hr.eachCell((c) => {
      c.font = { bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: MORADO } };
    });
    lista.forEach((ciudad, i) => {
      const row = ws.getRow(4 + i);
      row.getCell(1).value = ciudad;
      row.getCell(2).value = b.nombre;
    });
    ws.getColumn(1).width = 34;
    ws.getColumn(2).width = 26;
  }

  return wb;
}
