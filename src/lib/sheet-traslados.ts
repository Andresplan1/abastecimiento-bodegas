import { google } from "googleapis";

// -----------------------------------------------------------------------------
//  Lectura del Google Sheet de despachos para confirmar, por TRN:
//    · DESPACHO  → el TRN aparece en REMISION (col C) o FACTURA (col D)
//    · ENTREGA   → esa misma fila tiene un link en "Prueba de Entrega" (col Y)
//  Se usa en el flujo de traslado (detección automática, con respaldo manual).
// -----------------------------------------------------------------------------

const DESP_TAB = process.env.DRIVE_DESPACHOS_TAB || "(PRO-F-04) DespachosProlub";

// Índices dentro del rango C:Y (C = 0):  C=REMISION, D=FACTURA, Y=Prueba de Entrega
const I_REMISION = 0; // C
const I_FACTURA = 1; // D
const I_PRUEBA = 22; // Y  (Y=col25, C=col3 → 25-3 = 22)

function googleAuth() {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = (process.env.GOOGLE_PRIVATE_KEY || "").replace(/\\n/g, "\n");
  if (!email || !key) throw new Error("Faltan GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_PRIVATE_KEY");
  return new google.auth.JWT({
    email,
    key,
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });
}

function norm(s: unknown): string {
  return String(s ?? "").trim().toUpperCase();
}

function esLink(s: unknown): boolean {
  const t = String(s ?? "").trim();
  return /^https?:\/\//i.test(t);
}

export interface EstadoSheet {
  despachado: boolean;
  entregaUrl: string | null;
  error?: string;
}

/**
 * Revisa el Sheet de despachos y devuelve si el TRN ya fue despachado
 * (aparece en REMISION o FACTURA) y, si la tiene, la URL de la prueba de entrega.
 */
export async function estadoTrasladoEnSheet(trn: string): Promise<EstadoSheet> {
  const objetivo = norm(trn);
  if (!objetivo) return { despachado: false, entregaUrl: null };

  const fileId = process.env.DRIVE_DESPACHOS_FILE_ID;
  if (!fileId) return { despachado: false, entregaUrl: null, error: "Falta DRIVE_DESPACHOS_FILE_ID" };

  try {
    const sheets = google.sheets({ version: "v4", auth: googleAuth() });
    const resp = await sheets.spreadsheets.values.get({
      spreadsheetId: fileId,
      range: `'${DESP_TAB}'!C:Y`,
      valueRenderOption: "FORMATTED_VALUE",
    });
    const filas = resp.data.values ?? [];

    let despachado = false;
    let entregaUrl: string | null = null;

    for (const fila of filas) {
      const rem = norm(fila[I_REMISION]);
      const fac = norm(fila[I_FACTURA]);
      const coincide =
        (rem && (rem === objetivo || rem.startsWith(objetivo))) ||
        (fac && (fac === objetivo || fac.startsWith(objetivo)));
      if (!coincide) continue;

      despachado = true;
      const prueba = fila[I_PRUEBA];
      if (esLink(prueba)) {
        entregaUrl = String(prueba).trim();
        break; // fila con despacho + entrega: es la más completa
      }
    }

    return { despachado, entregaUrl };
  } catch (e: any) {
    return { despachado: false, entregaUrl: null, error: e?.message ?? "Error leyendo el Sheet" };
  }
}
