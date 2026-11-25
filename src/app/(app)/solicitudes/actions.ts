"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

async function conUsuario() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");
  return { supabase, user };
}

// El comercial crea una solicitud puntual de un producto para una bodega.
export async function crearSolicitud(formData: FormData) {
  const { supabase, user } = await conUsuario();
  const bodega_id = Number(formData.get("bodega_id") || 0);
  const articulo = String(formData.get("articulo") || "").trim();
  const cantidad = Number(formData.get("cantidad") || 0);
  const motivo = String(formData.get("motivo") || "").trim();
  const periodoRaw = String(formData.get("periodo") || "").trim();
  const periodo = periodoRaw ? `${periodoRaw.slice(0, 7)}-01` : null;
  if (!bodega_id || !articulo || cantidad <= 0) return;
  await supabase.from("solicitudes_comercial").insert({
    creado_por: user.id,
    bodega_id,
    articulo,
    cantidad,
    motivo: motivo || null,
    periodo,
    estado: "pendiente",
  });
  revalidatePath("/solicitudes");
  revalidatePath("/planeacion/solicitudes");
  revalidatePath("/planeacion");
}

// El autor cancela su propia solicitud (mientras siga pendiente).
export async function cancelarSolicitud(formData: FormData) {
  const { supabase } = await conUsuario();
  const id = Number(formData.get("id") || 0);
  if (!id) return;
  await supabase.from("solicitudes_comercial").delete().eq("id", id);
  revalidatePath("/solicitudes");
}

// Planeación marca la solicitud como incluida o rechazada.
export async function resolverSolicitud(formData: FormData) {
  const { supabase, user } = await conUsuario();
  const id = Number(formData.get("id") || 0);
  const estado = String(formData.get("estado") || "");
  if (!id || !["incluida", "rechazada", "pendiente"].includes(estado)) return;
  await supabase
    .from("solicitudes_comercial")
    .update({ estado, resuelto_por: user.id, resuelto_at: new Date().toISOString() })
    .eq("id", id);
  revalidatePath("/planeacion/solicitudes");
  revalidatePath("/planeacion");
}
