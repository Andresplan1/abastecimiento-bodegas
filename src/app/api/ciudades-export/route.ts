import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generarCiudadesWorkbook } from "@/lib/ciudades-export";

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
  if (!["logistica", "admin"].includes(perfil?.rol ?? "")) {
    return NextResponse.json({ ok: false, error: "Solo logística puede descargar este archivo" }, { status: 403 });
  }

  try {
    const wb = await generarCiudadesWorkbook();
    const buf = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
    const fecha = new Date().toISOString().slice(0, 10);
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Ciudades_por_bodega_${fecha}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? "Error generando el archivo" }, { status: 500 });
  }
}
