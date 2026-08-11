import { createAdminClient } from "@/lib/supabase/server";
import { enviarCorreo, plantilla } from "@/lib/email";
import { num } from "@/lib/format";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "";

type Tipo = "asignado" | "despachado" | "liberado";

type TipoMov = "abastecer" | "devolver";

// Construye la tabla HTML de líneas del movimiento (periodo + bodega + tipo).
async function lineasHtml(
  admin: ReturnType<typeof createAdminClient>,
  periodo: string,
  bodegaId: number,
  tipoMov: TipoMov = "abastecer"
) {
  const { data } = await admin
    .from("asignaciones")
    .select("articulo, cantidad_asignada, cantidad_recibida, productos(descripcion)")
    .eq("periodo", periodo)
    .eq("bodega_id", bodegaId)
    .eq("tipo", tipoMov);

  const filas = (data ?? [])
    .map(
      (r: any) =>
        `<tr>
          <td style="padding:4px 8px;border-bottom:1px solid #eee">${r.articulo}</td>
          <td style="padding:4px 8px;border-bottom:1px solid #eee">${r.productos?.descripcion ?? ""}</td>
          <td style="padding:4px 8px;border-bottom:1px solid #eee;text-align:right">${num(r.cantidad_asignada)}</td>
        </tr>`
    )
    .join("");
  return `<table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:8px">
    <thead><tr style="background:#f3f4f6">
      <th style="padding:6px 8px;text-align:left">Artículo</th>
      <th style="padding:6px 8px;text-align:left">Descripción</th>
      <th style="padding:6px 8px;text-align:right">Cantidad</th>
    </tr></thead><tbody>${filas}</tbody></table>`;
}

async function bodegaInfo(admin: ReturnType<typeof createAdminClient>, bodegaId: number) {
  const { data } = await admin.from("bodegas").select("*").eq("id", bodegaId).single();
  return data as any;
}

async function registrar(
  admin: ReturnType<typeof createAdminClient>,
  tipo: Tipo,
  periodo: string,
  bodegaId: number,
  destinatarios: string[],
  asunto: string,
  cuerpo: string,
  resultado: { ok: boolean; error: string | null },
  creadoPor?: string
) {
  await admin.from("notificaciones").insert({
    tipo,
    periodo,
    bodega_id: bodegaId,
    destinatarios,
    asunto,
    cuerpo,
    exito: resultado.ok,
    error: resultado.error,
    creado_por: creadoPor ?? null,
  });
}

// 1) Planeación -> Logística: hay cantidades por despachar (o por devolver).
export async function notificarLogistica(
  periodo: string,
  bodegaId: number,
  creadoPor?: string,
  tipoMov: TipoMov = "abastecer"
) {
  const admin = createAdminClient();
  const bodega = await bodegaInfo(admin, bodegaId);
  const { data: logistica } = await admin
    .from("profiles")
    .select("email")
    .eq("rol", "logistica")
    .eq("activo", true);
  const to = (logistica ?? []).map((p: any) => p.email).filter(Boolean);

  const tabla = await lineasHtml(admin, periodo, bodegaId, tipoMov);
  const dev = tipoMov === "devolver";
  const asunto = dev
    ? `Nueva devolución por coordinar → ${bodega?.nombre} (${periodo.slice(0, 7)})`
    : `Nuevo abastecimiento por despachar → ${bodega?.nombre} (${periodo.slice(0, 7)})`;
  const cuerpo = plantilla(
    dev ? "Cantidades por devolver a la planta" : "Cantidades por despachar",
    dev
      ? `<p>Planeación solicitó <b>devolver</b> las siguientes cantidades desde <b>${bodega?.nombre}</b> hacia la planta principal (periodo ${periodo.slice(0, 7)}).</p>
         <p>Por favor coordina la recogida y márcala en el aplicativo.</p>${tabla}`
      : `<p>Planeación asignó las siguientes cantidades para <b>${bodega?.nombre}</b> (periodo ${periodo.slice(0, 7)}).</p>
         <p>Por favor coordina el despacho y márcalo en el aplicativo cuando salga.</p>${tabla}`,
    `${APP_URL}/abastecimiento`
  );
  const res = await enviarCorreo({ to, subject: asunto, html: cuerpo });
  await registrar(admin, "asignado", periodo, bodegaId, to, asunto, cuerpo, res, creadoPor);
  return res;
}

// 2) Logística marca salida. Abastecer: notifica vendedores + jefe destino.
//    Devolver: notifica planeación + jefe de la bodega que devuelve.
export async function notificarDespacho(
  periodo: string,
  bodegaId: number,
  creadoPor?: string,
  tipoMov: TipoMov = "abastecer"
) {
  const admin = createAdminClient();
  const bodega = await bodegaInfo(admin, bodegaId);
  const dev = tipoMov === "devolver";
  const tabla = await lineasHtml(admin, periodo, bodegaId, tipoMov);

  let to: string[];
  if (dev) {
    const { data: dest } = await admin
      .from("profiles")
      .select("email")
      .in("rol", ["planeacion", "logistica"])
      .eq("activo", true);
    to = (dest ?? []).map((p: any) => p.email).filter(Boolean);
  } else {
    const { data: vb } = await admin
      .from("vendedor_bodegas")
      .select("profiles(email, activo)")
      .eq("bodega_id", bodegaId);
    const vendedores = (vb ?? []).map((r: any) => (r.profiles?.activo ? r.profiles?.email : null)).filter(Boolean);
    const { data: jefes } = await admin
      .from("profiles")
      .select("email")
      .eq("rol", "jefe_bodega")
      .eq("bodega_id", bodegaId)
      .eq("activo", true);
    const jefesEmails = (jefes ?? []).map((p: any) => p.email).filter(Boolean);
    to = Array.from(new Set([...vendedores, ...jefesEmails]));
  }

  const asunto = dev
    ? `Producto en devolución desde ${bodega?.nombre} → planta (${periodo.slice(0, 7)})`
    : `Producto despachado hacia ${bodega?.nombre} (${periodo.slice(0, 7)})`;
  const cuerpo = plantilla(
    dev ? "Devolución en tránsito" : "Producto en tránsito",
    dev
      ? `<p>Logística recogió el producto en <b>${bodega?.nombre}</b> para devolverlo a la planta principal.</p>${tabla}`
      : `<p>Logística despachó producto hacia <b>${bodega?.nombre}</b> (${bodega?.ciudad ?? ""}).</p>
         <p>Vendedores de la zona: tengan en cuenta la próxima disponibilidad. Jefe de bodega: confirma la recepción en el aplicativo cuando llegue.</p>${tabla}`,
    `${APP_URL}/abastecimiento`
  );
  const res = await enviarCorreo({ to, subject: asunto, html: cuerpo });
  await registrar(admin, "despachado", periodo, bodegaId, to, asunto, cuerpo, res, creadoPor);
  return res;
}

// 3) Cierre. Abastecer: producto liberado en la bodega. Devolver: recibido en planta.
export async function notificarLiberado(
  periodo: string,
  bodegaId: number,
  creadoPor?: string,
  tipoMov: TipoMov = "abastecer"
) {
  const admin = createAdminClient();
  const bodega = await bodegaInfo(admin, bodegaId);
  const dev = tipoMov === "devolver";
  const { data: dest } = await admin
    .from("profiles")
    .select("email")
    .in("rol", ["planeacion", "logistica"])
    .eq("activo", true);
  const to = (dest ?? []).map((p: any) => p.email).filter(Boolean);

  const asunto = dev
    ? `Devolución recibida en planta desde ${bodega?.nombre} (${periodo.slice(0, 7)})`
    : `Producto recibido y liberado en ${bodega?.nombre} (${periodo.slice(0, 7)})`;
  const cuerpo = plantilla(
    dev ? "Devolución completada" : "Producto liberado",
    dev
      ? `<p>La devolución desde <b>${bodega?.nombre}</b> fue recibida en la planta principal (periodo ${periodo.slice(0, 7)}). Proceso cerrado.</p>`
      : `<p>El jefe de <b>${bodega?.nombre}</b> confirmó la recepción y liberó el producto del periodo ${periodo.slice(0, 7)}.</p>
         <p>El inventario de esta bodega ya puede considerarse disponible.</p>`,
    `${APP_URL}/abastecimiento`
  );
  const res = await enviarCorreo({ to, subject: asunto, html: cuerpo });
  await registrar(admin, "liberado", periodo, bodegaId, to, asunto, cuerpo, res, creadoPor);
  return res;
}
