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

function leerLineas(formData: FormData) {
  const lineas: { articulo: string; cantidad: number }[] = [];
  for (const [k, v] of formData.entries()) {
    if (k.startsWith("dev::")) {
      const articulo = k.slice(5);
      const cantidad = Number(v || 0);
      if (cantidad > 0) lineas.push({ articulo, cantidad });
    }
  }
  return lineas;
}

// Planeación solicita devolver a la planta -> crea la devolución y notifica a logística.
export async function solicitarDevolucion(formData: FormData) {
  const { supabase, user } = await requireUser();
  const periodo = String(formData.get("periodo"));
  const bodegaId = Number(formData.get("bodega_id"));
  const lineas = leerLineas(formData);
  if (lineas.length === 0) return;

  const now = new Date().toISOString();
  const rows = lineas.map((l) => ({
    periodo,
    bodega_id: bodegaId,
    articulo: l.articulo,
    tipo: "devolver",
    cantidad_sugerida: l.cantidad,
    cantidad_asignada: l.cantidad,
    estado: "asignado",
    creado_por: user.id,
    asignado_at: now,
    updated_at: now,
  }));
  const { error } = await supabase
    .from("asignaciones")
    .upsert(rows, { onConflict: "periodo,bodega_id,articulo,tipo" });
  if (error) throw new Error(error.message);

  await notificarLogistica(periodo, bodegaId, user.id, "devolver");
  revalidatePath("/planeacion/devolver");
  revalidatePath("/abastecimiento");
}
