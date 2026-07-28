import { google } from "googleapis";
import ExcelJS from "exceljs";
import { createAdminClient } from "@/lib/supabase/server";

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
  "BPT-011": "equitel_pereira",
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

function driveClient() {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = (process.env.GOOGLE_PRIVATE_KEY || "").replace(/\\n/g, "\n");
  if (!email || !key) throw new Error("Faltan GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_PRIVATE_KEY");
  const auth = new google.auth.JWT({
    email,
    key,
    scopes: ["https://www.googleapis.com/auth/drive.readonly"],
  });
  return google.drive({ version: "v3", auth });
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
    return (
      m === "application/vnd.google-apps.spreadsheet" ||
      m === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
      (f.name || "").toLowerCase().endsWith(".xlsx")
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

export interface SyncResult {
  ok: boolean;
  archivo?: string;
  fecha?: string;
  filas?: number;
  filas_principal?: number;
  error?: string;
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
