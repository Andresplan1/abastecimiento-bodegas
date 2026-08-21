import { NextResponse, type NextRequest } from "next/server";
import { sincronizarVentas } from "@/lib/sync-inventario";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, error: "No autorizado" }, { status: 401 });
  }
  const res = await sincronizarVentas();
  return NextResponse.json(res, { status: res.ok ? 200 : 500 });
}

export async function POST() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, error: "No autenticado" }, { status: 401 });
  const { data: perfil } = await supabase.from("profiles").select("rol").eq("id", user.id).single();
  if (!["planeacion", "admin"].includes(perfil?.rol ?? "")) {
    return NextResponse.json({ ok: false, error: "Solo planeación puede sincronizar ventas" }, { status: 403 });
  }
  const res = await sincronizarVentas();
  return NextResponse.json(res, { status: res.ok ? 200 : 500 });
}
