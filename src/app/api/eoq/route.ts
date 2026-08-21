import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generarEoqWorkbook } from "@/lib/eoq";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, error: "No autenticado" }, { status: 401 });
  const { data: perfil } = await supabase.from("profiles").select("rol").eq("id", user.id).single();
  if (!["planeacion", "admin"].includes(perfil?.rol ?? "")) {
    return NextResponse.json({ ok: false, error: "Solo planeación puede descargar el modelo EOQ" }, { status: 403 });
  }

  try {
    const { wb } = await generarEoqWorkbook();
    const buf = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
    const fecha = new Date().toISOString().slice(0, 10);
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Modelo_EOQ_${fecha}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? "Error generando el modelo" }, { status: 500 });
  }
}
