import { normCiudad } from "@/lib/norm";
import type { SupabaseClient } from "@supabase/supabase-js";

// Mapea el ORIGEN crudo de los despachos a la bodega que debe "quedarse" con esa
// zona (reparto híbrido): la zona de Bogotá va a OL&T Bogotá y la de Cali a
// OL&T Cali; Costa a Equitel Barranquilla y Antioquia a Equitel Medellín.
// Devuelve una etiqueta de zona; luego se resuelve a la bodega por su nombre.
const ORIGEN_ZONA: Record<string, "bogota" | "cali" | "barranquilla" | "medellin"> = {
  "CONSIGNACION BOGOTA": "bogota",
  "BODEGA MOSQUERA": "bogota",
  "BOGOTA": "bogota",
  "CONSIGNACION CALI": "cali",
  "BODEGA CALI": "cali",
  "BODEG CALI": "cali",
  "BODEGA BARRANQUILLA": "barranquilla",
  "BODEGA MEDELLIN": "medellin",
};

function baseOrigen(s: string): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Une por nombre la zona con la bodega real.
function bodegaDeZona(zona: string, bodegas: { id: number; nombre: string }[]): number | null {
  const up = (s: string) => s.toUpperCase();
  const find = (test: (n: string) => boolean) => bodegas.find((b) => test(up(b.nombre)))?.id ?? null;
  switch (zona) {
    case "bogota": return find((n) => n.includes("OL") && n.includes("BOGOT"));
    case "cali": return find((n) => n.includes("OL") && n.includes("CALI"));
    case "barranquilla": return find((n) => n.includes("EQUITEL") && n.includes("BARRANQ"));
    case "medellin": return find((n) => n.includes("EQUITEL") && n.includes("MEDELL"));
    default: return null;
  }
}

// Mantiene actualizadas las ciudades de entrega por bodega a partir de los
// despachos reales. Es ADITIVA: agrega ciudades nuevas a la bodega que más las
// despacha, pero NO borra ni mueve las que ya estén asignadas (respeta los
// cambios manuales del área de logística). Se llama después de sincronizar
// despachos para que quede al día todos los días.
export async function autoAsignarCiudades(admin: SupabaseClient): Promise<{ agregadas: number }> {
  const { data: bodData } = await admin.from("bodegas").select("id, nombre").eq("es_externa", true);
  const bodegas = (bodData ?? []) as { id: number; nombre: string }[];

  // Cuenta despachos por ciudad y zona.
  const conteo = new Map<string, Map<string, number>>(); // ciudad_norm -> zona -> n
  const displayDe = new Map<string, string>(); // ciudad_norm -> nombre a mostrar
  let desde = 0;
  for (;;) {
    const { data, error } = await admin
      .from("despachos_reales")
      .select("origen, ciudad_entrega, tipo_origen")
      .eq("tipo_origen", "ext")
      .range(desde, desde + 999);
    if (error) throw new Error(error.message);
    const lote = (data ?? []) as any[];
    for (const r of lote) {
      const zona = ORIGEN_ZONA[baseOrigen(r.origen)];
      if (!zona) continue;
      const ciudad = String(r.ciudad_entrega ?? "").trim();
      const cn = normCiudad(ciudad);
      if (!cn) continue;
      if (!conteo.has(cn)) conteo.set(cn, new Map());
      const m = conteo.get(cn)!;
      m.set(zona, (m.get(zona) ?? 0) + 1);
      if (!displayDe.has(cn)) displayDe.set(cn, ciudad);
    }
    if (lote.length < 1000) break;
    desde += 1000;
  }

  // Ciudades que YA están asignadas a cualquier bodega (no se tocan).
  const yaAsignadas = new Set<string>();
  {
    let d = 0;
    for (;;) {
      const { data } = await admin.from("bodega_ciudades").select("ciudad_norm").range(d, d + 999);
      const lote = (data ?? []) as any[];
      for (const r of lote) yaAsignadas.add(String(r.ciudad_norm));
      if (lote.length < 1000) break;
      d += 1000;
    }
  }

  // Para cada ciudad nueva, elige la zona dominante y arma la fila.
  const nuevas: { bodega_id: number; ciudad: string; ciudad_norm: string }[] = [];
  for (const [cn, zonas] of conteo) {
    if (yaAsignadas.has(cn)) continue;
    let mejorZona = ""; let mejorN = -1;
    for (const [z, n] of zonas) if (n > mejorN) { mejorN = n; mejorZona = z; }
    const bid = bodegaDeZona(mejorZona, bodegas);
    if (bid) nuevas.push({ bodega_id: bid, ciudad: displayDe.get(cn) || cn, ciudad_norm: cn });
  }

  if (nuevas.length > 0) {
    await admin.from("bodega_ciudades").upsert(nuevas, { onConflict: "bodega_id,ciudad_norm", ignoreDuplicates: true });
  }
  return { agregadas: nuevas.length };
}
