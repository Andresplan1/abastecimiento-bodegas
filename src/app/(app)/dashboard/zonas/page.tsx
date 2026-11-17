import { createClient } from "@/lib/supabase/server";
import type { Bodega } from "@/lib/types";
import { SectionCard } from "@/components/ui";
import DashFiltros from "@/components/DashFiltros";
import { BarrasCiudad } from "@/components/charts";
import { num, pct } from "@/lib/format";
import { normCiudad } from "@/lib/norm";
import { CIUDAD_COORDS } from "@/lib/ciudades-coords";
import MapaZonas from "@/components/MapaZonas";

const PALETA_BODEGA = ["#2563eb", "#16a34a", "#ea580c", "#9333ea", "#0891b2", "#dc2626", "#ca8a04", "#db2777"];

// Envolvente convexa (monotone chain) sobre puntos [lat,lng] -> polígono de la zona.
function convexHull(points: [number, number][]): [number, number][] {
  const pts = points
    .map(([la, ln]) => [ln, la] as [number, number])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: [number, number][] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper).map(([ln, la]) => [la, ln] as [number, number]);
}
// Expande el polígono alrededor de su centro para dar aire alrededor de las ciudades.
function expandir(poly: [number, number][], factor = 1.18): [number, number][] {
  const n = poly.length;
  if (!n) return poly;
  const cLat = poly.reduce((a, p) => a + p[0], 0) / n;
  const cLng = poly.reduce((a, p) => a + p[1], 0) / n;
  return poly.map(([la, ln]) => [cLat + (la - cLat) * factor, cLng + (ln - cLng) * factor] as [number, number]);
}
// Para bodegas con 1 o 2 ciudades: un círculo aproximado para que igual sombree un área.
function circuloPoly(lat: number, lng: number, r = 0.18, n = 18): [number, number][] {
  const out: [number, number][] = [];
  const kx = Math.max(Math.cos((lat * Math.PI) / 180), 0.2);
  for (let i = 0; i < n; i++) {
    const t = (i / n) * 2 * Math.PI;
    out.push([lat + r * Math.sin(t), lng + (r * Math.cos(t)) / kx]);
  }
  return out;
}

export const dynamic = "force-dynamic";

export default async function ZonasPage({
  searchParams,
}: {
  searchParams: { canal?: string; bodega?: string; anio?: string; mes?: string };
}) {
  const supabase = createClient();
  const { data: bodegasData } = await supabase
    .from("bodegas")
    .select("*")
    .eq("es_externa", true)
    .order("nombre");
  const bodegas = (bodegasData ?? []) as Bodega[];
  const bodegaId = Number(searchParams.bodega) || null;
  const bodegaSel = bodegas.find((b) => b.id === bodegaId);
  const pCiudad = bodegaSel?.ciudad ?? null;

  const canalSel = searchParams.canal ?? "DIRECTA RETAIL";
  const pCanal = canalSel === "TODOS" ? "" : canalSel;
  const anio = searchParams.anio ? Number(searchParams.anio) : null;
  const mes = searchParams.mes ? Number(searchParams.mes) : null;
  let desde: string | null = null;
  let hasta: string | null = null;
  if (anio) {
    if (mes) {
      const mm = String(mes).padStart(2, "0");
      desde = `${anio}-${mm}-01`;
      hasta = `${anio}-${mm}-01`;
    } else {
      desde = `${anio}-01-01`;
      hasta = `${anio}-12-01`;
    }
  }
  const anioActual = new Date().getFullYear();
  const anios = [anioActual, anioActual - 1];

  const [ciudades, canales, bcRes] = await Promise.all([
    supabase.rpc("rpc_dreales_por_ciudad", { p_canal: pCanal, p_desde: desde, p_hasta: hasta, p_ciudad: pCiudad }),
    supabase.rpc("rpc_dreales_canales", {}),
    supabase.from("bodega_ciudades").select("bodega_id, ciudad, ciudad_norm"),
  ]);

  if (ciudades.error) {
    return (
      <SectionCard titulo="Pendiente de migración">
        <p className="text-sm text-gray-600">Falta ejecutar <code>2026-08_cruce.sql</code> y sincronizar despachos.</p>
      </SectionCard>
    );
  }

  const filas = (ciudades.data ?? []) as any[];
  const chartData = filas.map((c) => ({
    ciudad_entrega: c.ciudad_entrega,
    gal_desde_bodega: Number(c.desp_externa),
    gal_desde_ibague: Number(c.desp_ibague),
  }));

  // ---- Datos para el mapa de bodegas y zonas ----
  const colorByBodega = new Map<number, string>();
  bodegas.forEach((b, i) => colorByBodega.set(b.id, PALETA_BODEGA[i % PALETA_BODEGA.length]));

  // Conteos de despacho por ciudad (según filtros actuales), por nombre normalizado.
  const countsByNorm = new Map<string, { externa: number; ibague: number; total: number }>();
  filas.forEach((c) => {
    const k = normCiudad(c.ciudad_entrega);
    const cur = countsByNorm.get(k) ?? { externa: 0, ibague: 0, total: 0 };
    cur.externa += Number(c.desp_externa);
    cur.ibague += Number(c.desp_ibague);
    cur.total += Number(c.total);
    countsByNorm.set(k, cur);
  });

  const bc = (bcRes.data ?? []) as { bodega_id: number; ciudad: string; ciudad_norm: string }[];
  const sinCoords = new Set<string>();
  const ciudadesMapa = bc
    .map((r) => {
      const key = r.ciudad_norm || normCiudad(r.ciudad);
      const coord = CIUDAD_COORDS[key];
      if (!coord) {
        sinCoords.add(r.ciudad);
        return null;
      }
      const counts = countsByNorm.get(key) ?? { externa: 0, ibague: 0, total: 0 };
      const b = bodegas.find((x) => x.id === r.bodega_id);
      return {
        ciudad: r.ciudad,
        lat: coord[0],
        lng: coord[1],
        bodegaId: r.bodega_id,
        bodegaNombre: b?.nombre ?? "—",
        color: colorByBodega.get(r.bodega_id) ?? "#64748b",
        externa: counts.externa,
        ibague: counts.ibague,
        total: counts.total,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const bodegasMapa = bodegas
    .map((b) => {
      const key = normCiudad(b.ciudad ?? "");
      let coord = CIUDAD_COORDS[key];
      if (!coord) {
        const pts = ciudadesMapa.filter((c) => c.bodegaId === b.id);
        if (pts.length) {
          coord = [
            pts.reduce((a, c) => a + c.lat, 0) / pts.length,
            pts.reduce((a, c) => a + c.lng, 0) / pts.length,
          ];
        }
      }
      if (!coord) return null;
      return { id: b.id, nombre: b.nombre, lat: coord[0], lng: coord[1], color: colorByBodega.get(b.id) ?? "#111827" };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const ciudadesPorBodega = new Map<number, number>();
  ciudadesMapa.forEach((c) => ciudadesPorBodega.set(c.bodegaId, (ciudadesPorBodega.get(c.bodegaId) ?? 0) + 1));

  // Área sombreada (polígono) por bodega, a partir de las ciudades que cubre.
  const zonasMapa = bodegas
    .map((b) => {
      const pts = ciudadesMapa.filter((c) => c.bodegaId === b.id).map((c) => [c.lat, c.lng] as [number, number]);
      const bod = bodegasMapa.find((x) => x.id === b.id);
      if (bod) pts.push([bod.lat, bod.lng]);
      if (pts.length === 0) return null;
      let positions: [number, number][];
      if (pts.length >= 3) {
        positions = expandir(convexHull(pts));
      } else {
        const cLat = pts.reduce((a, p) => a + p[0], 0) / pts.length;
        const cLng = pts.reduce((a, p) => a + p[1], 0) / pts.length;
        positions = circuloPoly(cLat, cLng, pts.length === 1 ? 0.18 : 0.3);
      }
      return { bodegaId: b.id, bodegaNombre: b.nombre, color: colorByBodega.get(b.id) ?? "#64748b", positions };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <DashFiltros canales={(canales.data ?? []).map((c: any) => c.canal)} bodegas={bodegas} anios={anios} />
      </div>

      <SectionCard
        titulo="Mapa de bodegas y zonas que cubre cada una"
        desc="Cada área sombreada es la zona que cubre una bodega externa (punto grande); los puntos pequeños son las ciudades que atiende. Pasa el cursor para ver los despachos."
      >
        <MapaZonas bodegas={bodegasMapa} ciudades={ciudadesMapa} zonas={zonasMapa} />
        <div className="flex flex-wrap gap-x-5 gap-y-2 mt-4">
          {bodegas.map((b) => (
            <div key={b.id} className="flex items-center gap-2 text-sm">
              <span
                className="inline-block h-3.5 w-3.5 rounded-full border border-gray-800"
                style={{ background: colorByBodega.get(b.id) }}
              />
              <span className="font-medium text-gray-700">{b.nombre}</span>
              <span className="text-gray-400">· {ciudadesPorBodega.get(b.id) ?? 0} ciudades</span>
            </div>
          ))}
        </div>
        {sinCoords.size > 0 && (
          <p className="text-xs text-amber-600 mt-3">
            {sinCoords.size} ciudad(es) sin ubicación en el mapa: {Array.from(sinCoords).slice(0, 12).join(", ")}
            {sinCoords.size > 12 ? "…" : ""}. (Se pueden agregar sus coordenadas.)
          </p>
        )}
      </SectionCard>

      <SectionCard
        titulo="Despachos por ciudad: externa vs Ibagué"
        desc="Número de envíos a cada ciudad, separando los que salieron de bodegas externas (rojo) y de Planta Ibagué (morado)."
      >
        <div className="grid lg:grid-cols-2 gap-6">
          <BarrasCiudad data={chartData as any} />
          <div className="overflow-auto max-h-[420px]">
            <table className="w-full text-sm">
              <thead className="text-left text-gray-500 border-b sticky top-0 bg-white">
                <tr>
                  <th className="py-2">Ciudad</th>
                  <th className="py-2 text-right">Externa</th>
                  <th className="py-2 text-right">Ibagué</th>
                  <th className="py-2 text-right">Total</th>
                  <th className="py-2 text-right">% externa</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((c) => (
                  <tr key={c.ciudad_entrega} className="border-b border-gray-50">
                    <td className="py-1.5">{c.ciudad_entrega}</td>
                    <td className="py-1.5 text-right text-rojo">{num(c.desp_externa)}</td>
                    <td className="py-1.5 text-right">{num(c.desp_ibague)}</td>
                    <td className="py-1.5 text-right">{num(c.total)}</td>
                    <td className="py-1.5 text-right font-medium">{pct(c.pct_externa)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
