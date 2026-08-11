"use server";

import { createClient } from "@/lib/supabase/server";
import { notificarLogistica } from "@/lib/notificaciones";
import { revalidatePath } from "next/cache";

async function requireUser() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");
  return { supabase, user };
}

// Recolecta las líneas del formulario: inputs con nombre art::<articulo> => cantidad,
// y sug::<articulo> => cantidad_sugerida.
function leerLineas(formData: FormData) {
  const lineas: { articulo: string; cantidad: number; sugerida: number }[] = [];
  for (const [k, v] of formData.entries()) {
    if (k.startsWith("art::")) {
      const articulo = k.slice(5);
      const cantidad = Number(v || 0);
      const sugerida = Number(formData.get(`sug::${articulo}`) || 0);
      if (cantidad > 0) lineas.push({ articulo, cantidad, sugerida });
    }
  }
  return lineas;
}

async function upsertLineas(
  supabase: ReturnType<typeof createClient>,
  periodo: string,
  bodegaId: number,
  userId: string,
  estado: "borrador" | "asignado",
  lineas: { articulo: string; cantidad: number; sugerida: number }[]
) {
  const now = new Date().toISOString();
  const rows = lineas.map((l) => ({
    periodo,
    bodega_id: bodegaId,
    articulo: l.articulo,
    tipo: "abastecer",
    cantidad_sugerida: l.sugerida,
    cantidad_asignada: l.cantidad,
    estado,
    creado_por: userId,
    asignado_at: estado === "asignado" ? now : null,
    updated_at: now,
  }));
  if (rows.length === 0) return;
  const { error } = await supabase
    .from("asignaciones")
    .upsert(rows, { onConflict: "periodo,bodega_id,articulo,tipo" });
  if (error) throw new Error(error.message);
}

export async function guardarBorrador(formData: FormData) {
  const { supabase, user } = await requireUser();
  const periodo = String(formData.get("periodo"));
  const bodegaId = Number(formData.get("bodega_id"));
  const lineas = leerLineas(formData);
  await upsertLineas(supabase, periodo, bodegaId, user.id, "borrador", lineas);
  revalidatePath("/planeacion");
  revalidatePath("/abastecimiento");
}

export async function enviarALogistica(formData: FormData) {
  const { supabase, user } = await requireUser();
  const periodo = String(formData.get("periodo"));
  const bodegaId = Number(formData.get("bodega_id"));
  const lineas = leerLineas(formData);
  await upsertLineas(supabase, periodo, bodegaId, user.id, "asignado", lineas);
  await notificarLogistica(periodo, bodegaId, user.id);
  revalidatePath("/planeacion");
  revalidatePath("/abastecimiento");
}
