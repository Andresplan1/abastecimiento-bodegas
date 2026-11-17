import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const LABEL: Record<number, string> = {
  1: "Faltaba producto en la bodega externa",
  2: "No se revisó inventario por el Comercial",
  3: "Cliente Exclusivo",
};

export async function GET(req: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, error: "No autenticado" }, { status: 401 });
  const { data: perfil } = await supabase.from("profiles").select("rol").eq("id", user.id).single();
  if (!["logistica", "admin", "planeacion"].includes(perfil?.rol ?? "")) {
    return NextResponse.json({ ok: false, error: "No autorizado" }, { status: 403 });
  }
  const url = new URL(req.url);
  const soloRetail = url.searchParams.get("retail") === "1";
  const motivoFiltro = url.searchParams.get("motivo") ? Number(url.searchParams.get("motivo")) : null;
  const anio = url.searchParams.get("anio") ? Number(url.searchParams.get("anio")) : null;
  const mes = url.searchParams.get("mes") ? Number(url.searchParams.get("mes")) : null;
  const canal = (url.searchParams.get("canal") || "").trim() || null;
  const bodega = url.searchParams.get("bodega") ? Number(url.searchParams.get("bodega")) : null;
  let desdeF: string | null = null;
  let hastaF: string | null = null;
  if (anio) {
    if (mes) {
      const mm = String(mes).padStart(2, "0");
      const ld = new Date(anio, mes, 0).getDate();
      desdeF = `${anio}-${mm}-01`;
      hastaF = `${anio}-${mm}-${String(ld).padStart(2, "0")}`;
    } else {
      desdeF = `${anio}-01-01`;
      hastaF = `${anio}-12-31`;
    }
  }

  const { data, error } = await supabase.rpc("rpc_motivos_ibague", {
    p_desde: desdeF,
    p_hasta: hastaF,
    p_solo_retail: soloRetail,
    p_canal: canal,
    p_bodega: bodega,
  });
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  let filas = (data ?? []) as any[];
  if (motivoFiltro) filas = filas.filter((d) => Number(d.motivo) === motivoFiltro);

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Motivos Ibagué");
  ws.columns = [
    { header: "Pedido", key: "pv", width: 20 },
    { header: "Fecha", key: "fecha", width: 12 },
    { header: "NIT", key: "nit", width: 14 },
    { header: "Cliente", key: "cliente", width: 38 },
    { header: "Ciudad", key: "ciudad", width: 18 },
    { header: "Bodega externa", key: "bodega_externa", width: 20 },
    { header: "Motivo", key: "motivo", width: 8 },
    { header: "Descripción motivo", key: "motivo_txt", width: 42 },
    { header: "Unidades", key: "unidades", width: 12 },
    { header: "Unidades retail", key: "unidades_retail", width: 14 },
    { header: "SKUs desde Ibagué", key: "productos_ibague", width: 16 },
    { header: "SKUs faltantes", key: "productos_faltantes", width: 14 },
  ];
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF3B2860" } };
  for (const f of filas) {
    ws.addRow({
      pv: f.pv,
      fecha: f.fecha,
      nit: f.nit,
      cliente: f.cliente,
      ciudad: f.ciudad,
      bodega_externa: f.bodega_externa,
      motivo: Number(f.motivo),
      motivo_txt: LABEL[Number(f.motivo)] ?? f.motivo_txt,
      unidades: Number(f.unidades),
      unidades_retail: Number(f.unidades_retail),
      productos_ibague: Number(f.productos_ibague),
      productos_faltantes: Number(f.productos_faltantes),
    });
  }
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 12 } };
  ws.views = [{ state: "frozen", ySplit: 1 }];

  const buf = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
  const fecha = new Date().toISOString().slice(0, 10);
  return new NextResponse(buf, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="Motivos_Ibague_${fecha}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
