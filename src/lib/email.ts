import nodemailer from "nodemailer";

// Transporte de correo. Por defecto Gmail SMTP con App Password (gratis).
// Para migrar a otro proveedor SMTP, cambia host/port/auth por variables de entorno.
function getTransport() {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) {
    throw new Error(
      "Faltan GMAIL_USER / GMAIL_APP_PASSWORD. Configúralos en las variables de entorno."
    );
  }
  return nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });
}

export interface CorreoInput {
  to: string[];
  subject: string;
  html: string;
}

export async function enviarCorreo({ to, subject, html }: CorreoInput) {
  const destinos = Array.from(new Set(to.filter(Boolean)));
  if (destinos.length === 0) {
    return { ok: false, error: "Sin destinatarios" };
  }
  try {
    const transport = getTransport();
    const from =
      process.env.CORREO_REMITENTE ||
      `Abastecimiento Bodegas <${process.env.GMAIL_USER}>`;
    await transport.sendMail({ from, to: destinos, subject, html });
    return { ok: true, error: null as string | null };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? "Error enviando correo" };
  }
}

// Plantilla base de correo (responsive, simple).
export function plantilla(titulo: string, cuerpoHtml: string, url?: string) {
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden">
    <div style="background:#3B2860;color:#fff;padding:18px 24px">
      <h2 style="margin:0;font-size:18px">${titulo}</h2>
      <p style="margin:4px 0 0;font-size:12px;opacity:.85">Abastecimiento de Bodegas Externas</p>
    </div>
    <div style="padding:24px;color:#111827;font-size:14px;line-height:1.6">
      ${cuerpoHtml}
      ${
        url
          ? `<p style="margin-top:24px"><a href="${url}" style="background:#3B2860;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;display:inline-block">Abrir el aplicativo</a></p>`
          : ""
      }
    </div>
    <div style="padding:14px 24px;background:#f9fafb;color:#6b7280;font-size:11px">
      Este es un mensaje automático. No respondas a este correo.
    </div>
  </div>`;
}
