import { NextResponse, type NextRequest } from "next/server";
import { sincronizarInventario } from "@/lib/sync-inventario";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

// Cron diario de Vercel: GET con Authorization: Bearer CRON_SECRET.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, error: "No autorizado" }, { status: 401 });
  }
  const res = await sincronizarInventario();
  return NextResponse.json(res, { status: res.ok ? 200 : 500 });
}

// Disparo manual desde el aplicativo (solo administrador).
export async function POST() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, error: "No autenticado" }, { status: 401 });
  const { data: perfil } = await supabase.from("profiles").select("rol").eq("id", user.id).single();
  if (perfil?.rol !== "admin") {
    return NextResponse.json({ ok: false, error: "Solo el administrador puede sincronizar" }, { status: 403 });
  }
  const res = await sincronizarInventario();
  return NextResponse.json(res, { status: res.ok ? 200 : 500 });
}
