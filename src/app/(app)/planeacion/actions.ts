"use server";

import { createClient } from "@/lib/supabase/server";
import {
  notificarAprobacionJefe,
  notificarInformativoJefe,
  notificarInformados,
  notificarSolicitudTraslado,
} from "@/lib/notificaciones";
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
  estado: "borrador" | "pendiente_aprobacion" | "aprobado",
  lineas: { articulo: string; cantidad: number; sugerida: number }[],
  aprobadaIgualAsignada = false
) {
  const now = new Date().toISOString();
  const rows = lineas.map((l) => ({
    periodo,
    bodega_id: bodegaId,
    articulo: l.articulo,
    tipo: "abastecer",
    cantidad_sugerida: l.sugerida,
    cantidad_asignada: l.cantidad,
    // OL&T se aprueba automáticamente: la cantidad aprobada = la asignada.
    // Equitel: se limpia hasta que el jefe responda.
    cantidad_aprobada: aprobadaIgualAsignada ? l.cantidad : null,
    estado,
    creado_por: userId,
    asignado_at: null,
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

function esOLT(operador: string | null | undefined) {
  const o = (operador ?? "").toUpperCase();
  return o.includes("OL&T") || o.includes("OLT");
}

// Planeación envía el pedido: Equitel → aprobación del jefe; OL&T → informativo (auto-aprobado).
export async function enviarAAprobacion(formData: FormData) {
  const { supabase, user } = await requireUser();
  const periodo = String(formData.get("periodo"));
  const bodegaId = Number(formData.get("bodega_id"));
  const lineas = leerLineas(formData);
  if (lineas.length === 0) throw new Error("No hay cantidades para enviar");

  const { data: bodega } = await supabase.from("bodegas").select("*").eq("id", bodegaId).single();
  const olt = esOLT((bodega as any)?.operador);
  const now = new Date().toISOString();

  // 1) Guarda las líneas con el estado inicial correcto.
  await upsertLineas(
    supabase,
    periodo,
    bodegaId,
    user.id,
    olt ? "aprobado" : "pendiente_aprobacion",
    lineas,
    olt // OL&T: cantidad_aprobada = asignada
  );

  // 2) Crea/actualiza el encabezado del pedido (conserva el token si ya existía).
  const { error: eHdr } = await supabase.from("pedidos_traslado").upsert(
    {
      periodo,
      bodega_id: bodegaId,
      tipo: "abastecer",
      operador: (bodega as any)?.operador ?? null,
      requiere_aprobacion: !olt,
      estado: olt ? "aprobado" : "pendiente_aprobacion",
      jefe_email: (bodega as any)?.jefe_email ?? null,
      aprobado_total: olt ? true : null,
      motivo_rechazo: null,
      resuelto_por: null,
      resuelto_at: null,
      aprobado_at: olt ? now : null,
      creado_por: user.id,
    },
    { onConflict: "periodo,bodega_id,tipo" }
  );
  if (eHdr) throw new Error(eHdr.message);

  // 3) Recupera el token para el correo.
  const { data: hdr } = await supabase
    .from("pedidos_traslado")
    .select("token")
    .eq("periodo", periodo)
    .eq("bodega_id", bodegaId)
    .eq("tipo", "abastecer")
    .single();
  const token = (hdr as any)?.token as string;

  // 4) Correos según el operador.
  if (olt) {
    // OL&T: informativo al jefe + (ya aprobado) avisa informados y pide el traslado a logística.
    await notificarInformativoJefe(periodo, bodegaId, user.id);
    await notificarInformados(periodo, bodegaId, "aprobado", user.id);
    await notificarSolicitudTraslado(periodo, bodegaId, user.id);
  } else {
    // Equitel: pide aprobación al jefe y avisa (copia) a los informados de que hay envío propuesto.
    await notificarAprobacionJefe(periodo, bodegaId, token, user.id);
    await notificarInformados(periodo, bodegaId, "propuesto", user.id);
  }

  revalidatePath("/planeacion");
  revalidatePath("/abastecimiento");
}
