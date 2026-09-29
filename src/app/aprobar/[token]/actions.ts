"use server";

import { createAdminClient } from "@/lib/supabase/server";
import {
  notificarInformados,
  notificarSolicitudTraslado,
  notificarRechazoPlaneacion,
} from "@/lib/notificaciones";
import { redirect } from "next/navigation";

// Carga el encabezado del pedido a partir del token (público, sin login).
async function pedidoPorToken(admin: ReturnType<typeof createAdminClient>, token: string) {
  const { data } = await admin.from("pedidos_traslado").select("*").eq("token", token).single();
  return data as any;
}

// El jefe APRUEBA (todo o parcial) desde el correo.
export async function aprobarPorToken(formData: FormData) {
  const admin = createAdminClient();
  const token = String(formData.get("token"));
  const modo = String(formData.get("modo") || "total"); // 'total' | 'parcial'
  const ped = await pedidoPorToken(admin, token);
  if (!ped) throw new Error("Solicitud no encontrada");
  if (ped.estado && ped.estado !== "pendiente_aprobacion") {
    redirect(`/aprobar/${token}`); // ya resuelto
  }

  // Líneas del pedido.
  const { data: lineas } = await admin
    .from("asignaciones")
    .select("articulo, cantidad_asignada")
    .eq("periodo", ped.periodo)
    .eq("bodega_id", ped.bodega_id)
    .eq("tipo", "abastecer");

  const now = new Date().toISOString();
  let todoIgual = true;

  for (const l of lineas ?? []) {
    const asignada = Number((l as any).cantidad_asignada ?? 0);
    let aprobada = asignada;
    if (modo === "parcial") {
      const raw = formData.get(`cant::${(l as any).articulo}`);
      aprobada = Math.max(0, Math.min(asignada, Number(raw ?? asignada)));
      if (aprobada !== asignada) todoIgual = false;
    }
    await admin
      .from("asignaciones")
      .update({ cantidad_aprobada: aprobada, estado: "aprobado", updated_at: now })
      .eq("periodo", ped.periodo)
      .eq("bodega_id", ped.bodega_id)
      .eq("tipo", "abastecer")
      .eq("articulo", (l as any).articulo);
  }

  const aprobadoTotal = modo === "total" ? true : todoIgual;
  await admin
    .from("pedidos_traslado")
    .update({
      estado: "aprobado",
      aprobado_total: aprobadoTotal,
      resuelto_por: ped.jefe_email || "Jefe de bodega",
      resuelto_at: now,
      aprobado_at: now,
      motivo_rechazo: null,
    })
    .eq("id", ped.id);

  // Avisos: informados (comerciales y demás) + solicitud de traslado a logística.
  await notificarInformados(ped.periodo, ped.bodega_id, "aprobado", undefined);
  await notificarSolicitudTraslado(ped.periodo, ped.bodega_id, undefined);

  redirect(`/aprobar/${token}`);
}

// El jefe RECHAZA con un motivo.
export async function rechazarPorToken(formData: FormData) {
  const admin = createAdminClient();
  const token = String(formData.get("token"));
  const motivo = String(formData.get("motivo") || "").trim();
  const ped = await pedidoPorToken(admin, token);
  if (!ped) throw new Error("Solicitud no encontrada");
  if (ped.estado && ped.estado !== "pendiente_aprobacion") {
    redirect(`/aprobar/${token}`);
  }

  const now = new Date().toISOString();
  await admin
    .from("asignaciones")
    .update({ estado: "rechazado", updated_at: now })
    .eq("periodo", ped.periodo)
    .eq("bodega_id", ped.bodega_id)
    .eq("tipo", "abastecer");

  await admin
    .from("pedidos_traslado")
    .update({
      estado: "rechazado",
      aprobado_total: false,
      motivo_rechazo: motivo || "(sin motivo)",
      resuelto_por: ped.jefe_email || "Jefe de bodega",
      resuelto_at: now,
    })
    .eq("id", ped.id);

  await notificarRechazoPlaneacion(ped.periodo, ped.bodega_id, motivo, ped.jefe_email || undefined);

  redirect(`/aprobar/${token}`);
}
