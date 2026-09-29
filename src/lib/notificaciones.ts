import { createAdminClient } from "@/lib/supabase/server";
import { enviarCorreo, plantilla } from "@/lib/email";
import { num, nf1, kilos } from "@/lib/format";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "";

// Cuadro completo (artículo, descripción, cantidad, kilos + totales) para los
// correos del flujo. `campo` decide qué cantidad mostrar: la asignada por
// planeación o la aprobada por el jefe (con respaldo a la asignada).
async function cuadroHtml(
  admin: ReturnType<typeof createAdminClient>,
  periodo: string,
  bodegaId: number,
  campo: "cantidad_asignada" | "cantidad_aprobada" = "cantidad_asignada",
  tipoMov: TipoMov = "abastecer"
) {
  const { data } = await admin
    .from("asignaciones")
    .select("articulo, cantidad_asignada, cantidad_aprobada, productos(descripcion, galones_por_unidad)")
    .eq("periodo", periodo)
    .eq("bodega_id", bodegaId)
    .eq("tipo", tipoMov);

  let totalCant = 0;
  let totalKg = 0;
  const filas = (data ?? [])
    .map((r: any) => {
      const cant =
        campo === "cantidad_aprobada"
          ? Number(r.cantidad_aprobada ?? r.cantidad_asignada ?? 0)
          : Number(r.cantidad_asignada ?? 0);
      if (cant <= 0) return "";
      const kg = kilos(cant, Number(r.productos?.galones_por_unidad ?? 0));
      totalCant += cant;
      totalKg += kg;
      return `<tr>
        <td style="padding:6px 8px;border-bottom:1px solid #eee;font-size:12px">${r.articulo}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #eee">${r.productos?.descripcion ?? ""}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right">${num(cant)}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right">${kg > 0 ? nf1.format(kg) : "—"}</td>
      </tr>`;
    })
    .join("");

  const tabla = `<table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:8px">
    <thead><tr style="background:#f3f4f6">
      <th style="padding:8px;text-align:left">Artículo</th>
      <th style="padding:8px;text-align:left">Descripción</th>
      <th style="padding:8px;text-align:right">Cantidad</th>
      <th style="padding:8px;text-align:right">Kilos</th>
    </tr></thead><tbody>${filas}</tbody>
    <tfoot><tr style="background:#f9fafb;font-weight:bold">
      <td style="padding:8px" colspan="2">Total del envío</td>
      <td style="padding:8px;text-align:right">${num(totalCant)}</td>
      <td style="padding:8px;text-align:right">${nf1.format(totalKg)} kg</td>
    </tr></tfoot></table>`;

  return { tabla, totalCant, totalKg };
}

// Botón grande de color para los correos (más visible para el jefe de bodega).
function boton(url: string, texto: string, color = "#3B2860") {
  return `<a href="${url}" style="background:${color};color:#fff;text-decoration:none;padding:14px 26px;border-radius:10px;display:inline-block;font-size:16px;font-weight:bold;margin:6px 6px 0 0">${texto}</a>`;
}

// Encuentra el correo del jefe de la bodega: primero bodegas.jefe_email,
// si no, un usuario con rol jefe_bodega asignado a esa bodega.
async function jefeDeBodega(admin: ReturnType<typeof createAdminClient>, bodega: any): Promise<string[]> {
  if (bodega?.jefe_email) return [String(bodega.jefe_email)];
  const { data } = await admin
    .from("profiles")
    .select("email")
    .eq("rol", "jefe_bodega")
    .eq("bodega_id", bodega?.id)
    .eq("activo", true);
  return (data ?? []).map((p: any) => p.email).filter(Boolean);
}

function esOLTop(operador: string | null | undefined) {
  const o = (operador ?? "").toUpperCase();
  return o.includes("OL&T") || o.includes("OLT");
}

// Contactos informados que aplican a una bodega (lista de contactos_info + vendedores).
async function contactosInformados(admin: ReturnType<typeof createAdminClient>, bodega: any): Promise<string[]> {
  const olt = esOLTop(bodega?.operador);
  const { data } = await admin.from("contactos_info").select("email, ambito, bodega_id, activo");
  const emails = (data ?? [])
    .filter((c: any) => c.activo && c.email)
    .filter((c: any) => {
      if (c.ambito === "todas") return true;
      if (c.ambito === "equitel") return !olt;
      if (c.ambito === "olt") return olt;
      if (c.ambito === "bodega") return Number(c.bodega_id) === Number(bodega?.id);
      return false;
    })
    .map((c: any) => String(c.email));

  // También los vendedores/usuarios asociados a la bodega (compatibilidad).
  const { data: vb } = await admin
    .from("vendedor_bodegas")
    .select("profiles(email, activo)")
    .eq("bodega_id", bodega?.id);
  const vendedores = (vb ?? []).map((r: any) => (r.profiles?.activo ? r.profiles?.email : null)).filter(Boolean);

  return Array.from(new Set([...emails, ...vendedores]));
}

// Tabla simple para informados: SKU, Descripción y Cantidad (sin kilos).
async function cuadroSimpleHtml(
  admin: ReturnType<typeof createAdminClient>,
  periodo: string,
  bodegaId: number,
  campo: "cantidad_asignada" | "cantidad_aprobada"
) {
  const { data } = await admin
    .from("asignaciones")
    .select("articulo, cantidad_asignada, cantidad_aprobada, productos(descripcion)")
    .eq("periodo", periodo)
    .eq("bodega_id", bodegaId)
    .eq("tipo", "abastecer");

  let total = 0;
  const filas = (data ?? [])
    .map((r: any) => {
      const cant =
        campo === "cantidad_aprobada" ? Number(r.cantidad_aprobada ?? r.cantidad_asignada ?? 0) : Number(r.cantidad_asignada ?? 0);
      if (cant <= 0) return "";
      total += cant;
      return `<tr>
        <td style="padding:6px 8px;border-bottom:1px solid #eee;font-size:12px">${r.articulo}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #eee">${r.productos?.descripcion ?? ""}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right">${num(cant)}</td>
      </tr>`;
    })
    .join("");

  return `<table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:8px">
    <thead><tr style="background:#f3f4f6">
      <th style="padding:8px;text-align:left">SKU</th>
      <th style="padding:8px;text-align:left">Descripción</th>
      <th style="padding:8px;text-align:right">Cantidad</th>
    </tr></thead><tbody>${filas}</tbody>
    <tfoot><tr style="background:#f9fafb;font-weight:bold">
      <td style="padding:8px" colspan="2">Total de unidades</td>
      <td style="padding:8px;text-align:right">${num(total)}</td>
    </tr></tfoot></table>`;
}

type Tipo =
  | "asignado"
  | "despachado"
  | "liberado"
  | "aprobacion_jefe"
  | "informativo_jefe"
  | "aprobado_comerciales"
  | "solicitud_traslado"
  | "rechazo_planeacion";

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

// =============================================================================
//  FLUJO DE APROBACIÓN (abastecer)
// =============================================================================

// A) Equitel: pide aprobación al jefe de la bodega (correo con botón a la página).
export async function notificarAprobacionJefe(
  periodo: string,
  bodegaId: number,
  token: string,
  creadoPor?: string
) {
  const admin = createAdminClient();
  const bodega = await bodegaInfo(admin, bodegaId);
  const to = await jefeDeBodega(admin, bodega);
  const { tabla, totalKg } = await cuadroHtml(admin, periodo, bodegaId, "cantidad_asignada");
  const url = `${APP_URL}/aprobar/${token}`;

  const asunto = `Aprobar envío a ${bodega?.nombre} (${periodo.slice(0, 7)})`;
  const cuerpo = plantilla(
    `Envío por aprobar · ${bodega?.nombre}`,
    `<p>Hola${bodega?.jefe_nombre ? " " + bodega.jefe_nombre : ""},</p>
     <p>Planeación preparó el siguiente envío para <b>${bodega?.nombre}</b> (periodo ${periodo.slice(0, 7)}).
        Por favor revísalo y respóndenos: puedes <b>aprobar todo</b>, <b>aprobar solo lo que quepa</b> ajustando cantidades,
        o <b>rechazarlo</b> indicando el motivo.</p>
     ${tabla}
     <p style="margin-top:8px">Total del envío: <b>${nf1.format(totalKg)} kg</b>.</p>
     <div style="margin-top:18px">${boton(url, "Abrir para aprobar o ajustar", "#0f7a3a")}</div>
     <p style="font-size:12px;color:#6b7280;margin-top:16px">No necesitas usuario ni contraseña. El botón te lleva a una página segura de esta solicitud.</p>`
  );
  const res = await enviarCorreo({ to, subject: asunto, html: cuerpo });
  await registrar(admin, "aprobacion_jefe", periodo, bodegaId, to, asunto, cuerpo, res, creadoPor);
  return res;
}

// B) OL&T: solo informativo (siempre reciben lo despachado; no requiere respuesta).
export async function notificarInformativoJefe(
  periodo: string,
  bodegaId: number,
  creadoPor?: string
) {
  const admin = createAdminClient();
  const bodega = await bodegaInfo(admin, bodegaId);
  const to = await jefeDeBodega(admin, bodega);
  const { tabla, totalKg } = await cuadroHtml(admin, periodo, bodegaId, "cantidad_asignada");

  const asunto = `Envío programado a ${bodega?.nombre} (${periodo.slice(0, 7)})`;
  const cuerpo = plantilla(
    `Envío programado · ${bodega?.nombre}`,
    `<p>Hola${bodega?.jefe_nombre ? " " + bodega.jefe_nombre : ""},</p>
     <p>Te informamos que se programó el siguiente envío para <b>${bodega?.nombre}</b> (periodo ${periodo.slice(0, 7)}).
        Es solo informativo; no requiere aprobación.</p>
     ${tabla}
     <p style="margin-top:8px">Total del envío: <b>${nf1.format(totalKg)} kg</b>.</p>`
  );
  const res = await enviarCorreo({ to, subject: asunto, html: cuerpo });
  await registrar(admin, "informativo_jefe", periodo, bodegaId, to, asunto, cuerpo, res, creadoPor);
  return res;
}

// C) Informa a comerciales y demás contactos informados de la bodega.
//    fase 'propuesto' = al solicitar aprobación (cantidades propuestas).
//    fase 'aprobado'  = al aprobar (cantidades aprobadas).
export async function notificarInformados(
  periodo: string,
  bodegaId: number,
  fase: "propuesto" | "aprobado",
  creadoPor?: string
) {
  const admin = createAdminClient();
  const bodega = await bodegaInfo(admin, bodegaId);
  const to = await contactosInformados(admin, bodega);
  if (to.length === 0) return { ok: false, error: "Sin contactos informados" };

  const campo = fase === "aprobado" ? "cantidad_aprobada" : "cantidad_asignada";
  const tabla = await cuadroSimpleHtml(admin, periodo, bodegaId, campo);

  const aprobado = fase === "aprobado";
  const asunto = aprobado
    ? `Se despachará a ${bodega?.nombre} — tener en stock (${periodo.slice(0, 7)})`
    : `Envío propuesto a ${bodega?.nombre} — pendiente de aprobación (${periodo.slice(0, 7)})`;
  const cuerpo = plantilla(
    aprobado ? `Se va a despachar a ${bodega?.nombre}` : `Envío propuesto a ${bodega?.nombre}`,
    aprobado
      ? `<p>Se aprobó el envío para <b>${bodega?.nombre}</b> (${bodega?.ciudad ?? ""}), periodo ${periodo.slice(0, 7)}.</p>
         <p>Estos son los productos y cantidades que se van a despachar a esa bodega. Por favor <b>ténganlo en cuenta
            para mantener el stock</b>.</p>
         ${tabla}
         <p style="font-size:12px;color:#6b7280;margin-top:10px">Correo informativo. No requiere acción.</p>`
      : `<p>Se solicitó la aprobación de un envío para <b>${bodega?.nombre}</b> (${bodega?.ciudad ?? ""}), periodo
            ${periodo.slice(0, 7)}. Estas son las cantidades propuestas (pueden cambiar al aprobarse):</p>
         ${tabla}
         <p style="font-size:12px;color:#6b7280;margin-top:10px">Correo informativo. No requiere acción.</p>`
  );
  const res = await enviarCorreo({ to, subject: asunto, html: cuerpo });
  await registrar(admin, aprobado ? "aprobado_comerciales" : "informativo_jefe", periodo, bodegaId, to, asunto, cuerpo, res, creadoPor);
  return res;
}

// D) Al APROBARSE: solicita a logística realizar el traslado de lo aprobado.
export async function notificarSolicitudTraslado(
  periodo: string,
  bodegaId: number,
  creadoPor?: string
) {
  const admin = createAdminClient();
  const bodega = await bodegaInfo(admin, bodegaId);
  const { data: logistica } = await admin
    .from("profiles")
    .select("email")
    .eq("rol", "logistica")
    .eq("activo", true);
  const to = (logistica ?? []).map((p: any) => p.email).filter(Boolean);
  const { tabla, totalKg } = await cuadroHtml(admin, periodo, bodegaId, "cantidad_aprobada");

  const asunto = `Traslado por realizar → ${bodega?.nombre} (${periodo.slice(0, 7)})`;
  const cuerpo = plantilla(
    `Traslado por realizar · ${bodega?.nombre}`,
    `<p>El envío a <b>${bodega?.nombre}</b> (${periodo.slice(0, 7)}) fue aprobado. Por favor realiza el traslado de estas
        cantidades y sube el <b>PDF del traslado</b> en el aplicativo para continuar el proceso.</p>
     ${tabla}
     <p style="margin-top:8px">Total del envío: <b>${nf1.format(totalKg)} kg</b>.</p>`,
    `${APP_URL}/abastecimiento`
  );
  const res = await enviarCorreo({ to, subject: asunto, html: cuerpo });
  await registrar(admin, "solicitud_traslado", periodo, bodegaId, to, asunto, cuerpo, res, creadoPor);
  return res;
}

// E) Si el jefe RECHAZA: avisa a planeación para corregir.
export async function notificarRechazoPlaneacion(
  periodo: string,
  bodegaId: number,
  motivo: string,
  resueltoPor?: string
) {
  const admin = createAdminClient();
  const bodega = await bodegaInfo(admin, bodegaId);
  const { data: dest } = await admin
    .from("profiles")
    .select("email")
    .in("rol", ["planeacion", "admin"])
    .eq("activo", true);
  const to = (dest ?? []).map((p: any) => p.email).filter(Boolean);

  const asunto = `Rechazado el envío a ${bodega?.nombre} (${periodo.slice(0, 7)})`;
  const cuerpo = plantilla(
    `Envío rechazado · ${bodega?.nombre}`,
    `<p>El jefe de <b>${bodega?.nombre}</b> rechazó el envío del periodo ${periodo.slice(0, 7)}.</p>
     <p><b>Motivo:</b> ${motivo || "(sin motivo)"}</p>
     <p>Por favor corrige las cantidades y vuelve a enviarlo a aprobación desde el aplicativo.</p>`,
    `${APP_URL}/planeacion`
  );
  const res = await enviarCorreo({ to, subject: asunto, html: cuerpo });
  await registrar(admin, "rechazo_planeacion", periodo, bodegaId, to, asunto, cuerpo, res, resueltoPor);
  return res;
}
