"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { notificarDespacho, notificarLiberado } from "@/lib/notificaciones";
import { revisarUno } from "@/lib/flujo-traslado";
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

function claves(formData: FormData) {
  return {
    periodo: String(formData.get("periodo")),
    bodegaId: Number(formData.get("bodega_id")),
    tipo: tipoDe(formData),
  };
}

// Actualiza el estado de TODAS las líneas de un pedido (desde -> hacia).
async function moverEstado(
  supabase: ReturnType<typeof createClient>,
  periodo: string,
  bodegaId: number,
  tipo: TipoMov,
  desde: string[] | null,
  hacia: string,
  extra: Record<string, any> = {}
) {
  let q = supabase
    .from("asignaciones")
    .update({ estado: hacia, ...extra })
    .eq("periodo", periodo)
    .eq("bodega_id", bodegaId)
    .eq("tipo", tipo);
  if (desde) q = q.in("estado", desde);
  const { error } = await q;
  if (error) throw new Error(error.message);
}

async function actualizarHeader(
  supabase: ReturnType<typeof createClient>,
  periodo: string,
  bodegaId: number,
  campos: Record<string, any>
) {
  await supabase
    .from("pedidos_traslado")
    .update(campos)
    .eq("periodo", periodo)
    .eq("bodega_id", bodegaId)
    .eq("tipo", "abastecer");
}

// Administrador / planeación: elimina un pedido completo (periodo + bodega + tipo).
export async function eliminarPedido(formData: FormData) {
  const { supabase, perfil } = await ctx();
  if (!["admin", "planeacion"].includes(perfil.rol)) throw new Error("No autorizado");
  const { periodo, bodegaId, tipo } = claves(formData);
  await supabase.from("asignaciones").delete().eq("periodo", periodo).eq("bodega_id", bodegaId).eq("tipo", tipo);
  if (tipo === "abastecer")
    await supabase.from("pedidos_traslado").delete().eq("periodo", periodo).eq("bodega_id", bodegaId).eq("tipo", "abastecer");
  revalidatePath("/abastecimiento");
  revalidatePath("/planeacion/traslados");
}

// -----------------------------------------------------------------------------
//  FLUJO ABASTECER (nuevo)
// -----------------------------------------------------------------------------

// Logística sube el PDF del traslado y registra el TRN. Estado -> traslado_cargado.
export async function cargarTraslado(formData: FormData) {
  const { supabase, perfil } = await ctx();
  if (!["logistica", "admin"].includes(perfil.rol)) throw new Error("Solo logística puede cargar el traslado");
  const { periodo, bodegaId } = claves(formData);
  const trn = String(formData.get("trn") || "").trim();
  if (!trn) throw new Error("Escribe el número TRN del traslado");

  const archivo = formData.get("archivo") as File | null;
  let pdfUrl: string | null = null;
  if (archivo && archivo.size > 0) {
    const ext = (archivo.name.split(".").pop() || "pdf").toLowerCase();
    const path = `traslados/${bodegaId}/${periodo}_${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("soportes")
      .upload(path, archivo, { upsert: true, contentType: archivo.type || "application/pdf" });
    if (upErr) throw new Error(`No se pudo subir el PDF: ${upErr.message}`);
    const { data: pub } = supabase.storage.from("soportes").getPublicUrl(path);
    pdfUrl = pub?.publicUrl ?? null;
  }

  const now = new Date().toISOString();
  await moverEstado(supabase, periodo, bodegaId, "abastecer", ["aprobado"], "traslado_cargado", { updated_at: now });
  await actualizarHeader(supabase, periodo, bodegaId, {
    trn,
    traslado_pdf_url: pdfUrl,
    traslado_cargado_at: now,
    estado: "traslado_cargado",
  });
  revalidatePath("/abastecimiento");
}

// Revisa el Google Sheet por el TRN: confirma despacho (col C/D) y entrega (col Y).
// Usa el admin client para actualizar (la sincronización es una acción controlada).
export async function revisarTrasladoEnSheet(formData: FormData) {
  await ctx(); // exige sesión
  const { periodo, bodegaId } = claves(formData);
  const admin = createAdminClient();
  await revisarUno(admin, periodo, bodegaId);
  revalidatePath("/abastecimiento");
}

// Respaldo manual de logística: marca el despacho aunque el Sheet no lo muestre aún.
export async function confirmarDespachoManual(formData: FormData) {
  const { supabase, user, perfil } = await ctx();
  if (!["logistica", "admin"].includes(perfil.rol)) throw new Error("No autorizado");
  const { periodo, bodegaId } = claves(formData);
  const now = new Date().toISOString();
  await moverEstado(supabase, periodo, bodegaId, "abastecer", ["traslado_cargado"], "en_transito", {
    despachado_at: now,
    updated_at: now,
  });
  await actualizarHeader(supabase, periodo, bodegaId, { estado: "en_transito", despachado_at: now });
  await notificarDespacho(periodo, bodegaId, user.id, "abastecer");
  revalidatePath("/abastecimiento");
}

// Respaldo manual: confirma la entrega en la bodega (si el Sheet no la muestra).
export async function confirmarEntregaManual(formData: FormData) {
  const { supabase, perfil } = await ctx();
  if (!["logistica", "admin", "jefe_bodega"].includes(perfil.rol)) throw new Error("No autorizado");
  const { periodo, bodegaId } = claves(formData);
  if (perfil.rol === "jefe_bodega" && perfil.bodega_id !== bodegaId)
    throw new Error("Solo puedes confirmar tu bodega");
  const now = new Date().toISOString();
  await moverEstado(supabase, periodo, bodegaId, "abastecer", ["en_transito"], "recibido", {
    recibido_at: now,
    updated_at: now,
  });
  await actualizarHeader(supabase, periodo, bodegaId, { estado: "recibido", entregado_at: now });
  revalidatePath("/abastecimiento");
}

// -----------------------------------------------------------------------------
//  DEVOLVER (flujo existente) + cierre común
// -----------------------------------------------------------------------------

// Logística: marca la salida de una devolución (asignado -> en_transito).
export async function marcarDespachado(formData: FormData) {
  const { supabase, user, perfil } = await ctx();
  if (!["logistica", "admin"].includes(perfil.rol)) throw new Error("No autorizado");
  const { periodo, bodegaId, tipo } = claves(formData);
  await moverEstado(supabase, periodo, bodegaId, tipo, ["asignado"], "en_transito", {
    despachado_at: new Date().toISOString(),
  });
  await notificarDespacho(periodo, bodegaId, user.id, tipo);
  revalidatePath("/abastecimiento");
}

// Devolución: confirma recepción en planta (en_transito -> recibido).
export async function confirmarRecepcion(formData: FormData) {
  const { supabase, perfil } = await ctx();
  const { periodo, bodegaId, tipo } = claves(formData);
  if (tipo !== "devolver") throw new Error("Acción solo para devoluciones");
  if (!["logistica", "planeacion", "admin"].includes(perfil.rol)) throw new Error("No autorizado");
  await moverEstado(supabase, periodo, bodegaId, tipo, ["en_transito"], "recibido", {
    recibido_at: new Date().toISOString(),
  });
  revalidatePath("/abastecimiento");
}

// Cierre. Abastecer: planeación LIBERA el producto (recibido -> liberado).
//         Devolver: logística/planeación cierra la devolución.
export async function liberar(formData: FormData) {
  const { supabase, user, perfil } = await ctx();
  const { periodo, bodegaId, tipo } = claves(formData);
  if (tipo === "devolver") {
    if (!["logistica", "planeacion", "admin"].includes(perfil.rol)) throw new Error("No autorizado");
  } else {
    if (!["planeacion", "admin"].includes(perfil.rol)) throw new Error("Solo planeación libera el producto");
  }
  const now = new Date().toISOString();
  await moverEstado(supabase, periodo, bodegaId, tipo, ["recibido"], "liberado", { liberado_at: now });
  if (tipo === "abastecer") await actualizarHeader(supabase, periodo, bodegaId, { estado: "liberado", liberado_at: now });
  await notificarLiberado(periodo, bodegaId, user.id, tipo);
  revalidatePath("/abastecimiento");
}
