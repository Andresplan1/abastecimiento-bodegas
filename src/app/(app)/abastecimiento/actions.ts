"use server";

import { createClient } from "@/lib/supabase/server";
import { notificarDespacho, notificarLiberado } from "@/lib/notificaciones";
import { revalidatePath } from "next/cache";

type TipoMov = "abastecer" | "devolver";

async function ctx() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");
  const { data: perfil } = await supabase.from("profiles").select("rol, bodega_id").eq("id", user.id).single();
  return { supabase, user, perfil: perfil as { rol: string; bodega_id: number | null } };
}

function tipoDe(formData: FormData): TipoMov {
  return String(formData.get("tipo")) === "devolver" ? "devolver" : "abastecer";
}

// Administrador / planeación: elimina un pedido completo (periodo + bodega + tipo).
export async function eliminarPedido(formData: FormData) {
  const { supabase, perfil } = await ctx();
  if (!["admin", "planeacion"].includes(perfil.rol)) throw new Error("No autorizado");
  const periodo = String(formData.get("periodo"));
  const bodegaId = Number(formData.get("bodega_id"));
  const tipo = tipoDe(formData);
  const { error } = await supabase
    .from("asignaciones")
    .delete()
    .eq("periodo", periodo)
    .eq("bodega_id", bodegaId)
    .eq("tipo", tipo);
  if (error) throw new Error(error.message);
  revalidatePath("/abastecimiento");
  revalidatePath("/planeacion/traslados");
}

// Logística: marca la salida (despacho / recogida) y notifica.
export async function marcarDespachado(formData: FormData) {
  const { supabase, user, perfil } = await ctx();
  if (!["logistica", "admin"].includes(perfil.rol)) throw new Error("No autorizado");
  const periodo = String(formData.get("periodo"));
  const bodegaId = Number(formData.get("bodega_id"));
  const tipo = tipoDe(formData);
  const { error } = await supabase
    .from("asignaciones")
    .update({ estado: "en_transito", despachado_at: new Date().toISOString() })
    .eq("periodo", periodo)
    .eq("bodega_id", bodegaId)
    .eq("tipo", tipo)
    .eq("estado", "asignado");
  if (error) throw new Error(error.message);
  await notificarDespacho(periodo, bodegaId, user.id, tipo);
  revalidatePath("/abastecimiento");
}

// Confirma recepción. Abastecer: jefe de la bodega. Devolver: logística/planeación (llega a planta).
export async function confirmarRecepcion(formData: FormData) {
  const { supabase, perfil } = await ctx();
  const bodegaId = Number(formData.get("bodega_id"));
  const tipo = tipoDe(formData);
  if (tipo === "devolver") {
    if (!["logistica", "planeacion", "admin"].includes(perfil.rol)) throw new Error("No autorizado");
  } else {
    if (!["jefe_bodega", "admin"].includes(perfil.rol)) throw new Error("No autorizado");
    if (perfil.rol === "jefe_bodega" && perfil.bodega_id !== bodegaId)
      throw new Error("Solo puedes confirmar tu bodega");
  }
  const periodo = String(formData.get("periodo"));
  const { error } = await supabase
    .from("asignaciones")
    .update({ estado: "recibido", recibido_at: new Date().toISOString() })
    .eq("periodo", periodo)
    .eq("bodega_id", bodegaId)
    .eq("tipo", tipo)
    .eq("estado", "en_transito");
  if (error) throw new Error(error.message);
  revalidatePath("/abastecimiento");
}

// Cierra el proceso (libera / recibido en planta) y notifica.
export async function liberar(formData: FormData) {
  const { supabase, user, perfil } = await ctx();
  const bodegaId = Number(formData.get("bodega_id"));
  const tipo = tipoDe(formData);
  if (tipo === "devolver") {
    if (!["logistica", "planeacion", "admin"].includes(perfil.rol)) throw new Error("No autorizado");
  } else {
    if (!["jefe_bodega", "admin"].includes(perfil.rol)) throw new Error("No autorizado");
    if (perfil.rol === "jefe_bodega" && perfil.bodega_id !== bodegaId)
      throw new Error("Solo puedes liberar tu bodega");
  }
  const periodo = String(formData.get("periodo"));
  const { error } = await supabase
    .from("asignaciones")
    .update({ estado: "liberado", liberado_at: new Date().toISOString() })
    .eq("periodo", periodo)
    .eq("bodega_id", bodegaId)
    .eq("tipo", tipo)
    .eq("estado", "recibido");
  if (error) throw new Error(error.message);
  await notificarLiberado(periodo, bodegaId, user.id, tipo);
  revalidatePath("/abastecimiento");
}
