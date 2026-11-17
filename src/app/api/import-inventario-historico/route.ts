import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { importarInventarioHistorico } from "@/lib/sync-inventario";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, error: "No autenticado" }, { status: 401 });
  const { data: perfil } = await supabase.from("profiles").select("rol").eq("id", user.id).single();
  if (!["admin", "logistica", "planeacion"].includes(perfil?.rol ?? "")) {
    return NextResponse.json({ ok: false, error: "No autorizado" }, { status: 403 });
  }
  const url = new URL(req.url);
  const skip = Math.max(0, Number(url.searchParams.get("skip") || "0"));
  const take = Math.min(Math.max(1, Number(url.searchParams.get("take") || "8")), 40);
  try {
    const r = await importarInventarioHistorico(skip, take);
    return NextResponse.json(r);
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? "Error en la importación" }, { status: 500 });
  }
}
