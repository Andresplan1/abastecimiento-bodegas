"use server";

import { createClient } from "@/lib/supabase/server";
import { notificarDespacho, notificarLiberado } from "@/lib/notificaciones";
import { revalidatePath } from "next/cache";

async function ctx() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");
  const { data: perfil } = await supabase.from("profiles").select("rol, bodega_id").eq("id", user.id).single();
  return { supabase, user, perfil: perfil as { rol: string; bodega_id: number | null } };
}

// Administrador / planeación: elimina un pedido completo (periodo + bodega).
// Útil para borrar traslados de prueba.
export async function eliminarPedido(formData: FormData) {
  const { supabase, perfil } = await ctx();
  if (!["admin", "planeacion"].includes(perfil.rol)) throw new Error("No autorizado");
  const periodo = String(formData.get("periodo"));
  const bodegaId = Number(formData.get("bodega_id"));
  const { error } = await supabase
    .from("asignaciones")
    .delete()
    .eq("periodo", periodo)
    .eq("bodega_id", bodegaId);
  if (error) throw new Error(error.message);
  revalidatePath("/abastecimiento");
  revalidatePath("/planeacion/traslados");
}

// Logística: marca el despacho y notifica a vendedores + jefe de bodega.
export async function marcarDespachado(formData: FormData) {
  const { supabase, user, perfil } = await ctx();
  if (!["logistica", "admin"].includes(perfil.rol)) throw new Error("No autorizado");
  const periodo = String(formData.get("periodo"));
  const bodegaId = Number(formData.get("bodega_id"));
  const { error } = await supabase
    .from("asignaciones")
    .update({ estado: "en_transito", despachado_at: new Date().toISOString() })
    .eq("periodo", periodo)
    .eq("bodega_id", bodegaId)
    .eq("estado", "asignado");
  if (error) throw new Error(error.message);
  await notificarDespacho(periodo, bodegaId, user.id);
  revalidatePath("/abastecimiento");
}

// Jefe de bodega: confirma la recepción del producto.
export async function confirmarRecepcion(formData: FormData) {
  const { supabase, perfil } = await ctx();
  const bodegaId = Number(formData.get("bodega_id"));
  if (!["jefe_bodega", "admin"].includes(perfil.rol)) throw new Error("No autorizado");
  if (perfil.rol === "jefe_bodega" && perfil.bodega_id !== bodegaId)
    throw new Error("Solo puedes confirmar tu bodega");
  const periodo = String(formData.get("periodo"));
  const { error } = await supabase
    .from("asignaciones")
    .update({ estado: "recibido", recibido_at: new Date().toISOString() })
    .eq("periodo", periodo)
    .eq("bodega_id", bodegaId)
    .eq("estado", "en_transito");
  if (error) throw new Error(error.message);
  revalidatePath("/abastecimiento");
}

// Jefe de bodega: libera el producto y notifica a planeación + logística.
export async function liberar(formData: FormData) {
  const { supabase, user, perfil } = await ctx();
  const bodegaId = Number(formData.get("bodega_id"));
  if (!["jefe_bodega", "admin"].includes(perfil.rol)) throw new Error("No autorizado");
  if (perfil.rol === "jefe_bodega" && perfil.bodega_id !== bodegaId)
    throw new Error("Solo puedes liberar tu bodega");
  const periodo = String(formData.get("periodo"));
  const { error } = await supabase
    .from("asignaciones")
    .update({ estado: "liberado", liberado_at: new Date().toISOString() })
    .eq("periodo", periodo)
    .eq("bodega_id", bodegaId)
    .eq("estado", "recibido");
  if (error) throw new Error(error.message);
  await notificarLiberado(periodo, bodegaId, user.id);
  revalidatePath("/abastecimiento");
}
