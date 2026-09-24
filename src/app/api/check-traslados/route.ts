import { NextResponse, type NextRequest } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { revisarUno } from "@/lib/flujo-traslado";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

// Revisa el Sheet para todos los pedidos que esperan despacho o entrega,
// y avanza su estado automáticamente. Lo dispara el cron de Vercel.
async function correr() {
  const admin = createAdminClient();
  const { data: pendientes, error } = await admin
    .from("pedidos_traslado")
    .select("periodo, bodega_id, trn, estado")
    .in("estado", ["traslado_cargado", "en_transito"])
    .not("trn", "is", null);
  if (error) return { ok: false, error: error.message };

  const cambios: any[] = [];
  for (const p of pendientes ?? []) {
    try {
      const r = await revisarUno(admin, (p as any).periodo, (p as any).bodega_id);
      if (r.cambio) cambios.push({ bodega_id: (p as any).bodega_id, periodo: (p as any).periodo, cambio: r.cambio });
    } catch {
      // continúa con el siguiente pedido
    }
  }
  return { ok: true, revisados: (pendientes ?? []).length, cambios };
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, error: "No autorizado" }, { status: 401 });
  }
  const res = await correr();
  return NextResponse.json(res, { status: res.ok ? 200 : 500 });
}

export async function POST() {
  // POST manual: exige sesión de logística/planeación/admin.
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, error: "No autenticado" }, { status: 401 });
  const { data: perfil } = await supabase.from("profiles").select("rol").eq("id", user.id).single();
  if (!["logistica", "planeacion", "admin"].includes(perfil?.rol ?? "")) {
    return NextResponse.json({ ok: false, error: "No autorizado" }, { status: 403 });
  }
  const res = await correr();
  return NextResponse.json(res, { status: res.ok ? 200 : 500 });
}
