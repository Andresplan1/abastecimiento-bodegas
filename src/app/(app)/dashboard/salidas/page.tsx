import { createClient } from "@/lib/supabase/server";
import type { Bodega } from "@/lib/types";
import { Kpi, SectionCard } from "@/components/ui";
import { Dona, BarrasBodegas, LineaPorc } from "@/components/charts";
import DashFiltros from "@/components/DashFiltros";
import { num, pct, nf1, KG_POR_GALON } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function SalidasPage({
  searchParams,
}: {
  searchParams: { bodega?: string; anio?: string; mes?: string };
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
  const anios = [anioActual, anioActual - 1, anioActual - 2];

  const [split, resumen, trend, ciudadesB] = await Promise.all([
    supabase.rpc("rpc_split_global", { p_desde: desde, p_hasta: hasta }),
    supabase.rpc("rpc_resumen_bodegas", { p_desde: desde, p_hasta: hasta }),
    supabase.rpc("rpc_trend_externa", { p_desde: desde, p_hasta: hasta }),
    bodegaId
      ? supabase.rpc("rpc_ciudades_bodega", { p_bodega: bodegaId, p_desde: desde, p_hasta: hasta })
      : Promise.resolve({ data: null, error: null } as any),
  ]);

  if (split.error || trend.error) {
    return (
      <SectionCard titulo="Pendiente de migración">
        <p className="text-sm text-gray-600">
          Falta ejecutar <code>2026-07_retail.sql</code> y <code>2026-07_filtros.sql</code> en Supabase.
        </p>
      </SectionCard>
    );
  }

  // Galones externa vs Ibagué: global, o de la bodega seleccionada
  let galExternaGal: number;
  let galIbagueGal: number;
  if (bodegaId && ciudadesB.data) {
    galExternaGal = (ciudadesB.data as any[]).reduce((a, r) => a + Number(r.gal_desde_bodega), 0);
    galIbagueGal = (ciudadesB.data as any[]).reduce((a, r) => a + Number(r.gal_desde_ibague), 0);
  } else {
    const s = (split.data?.[0] ?? { gal_externa: 0, gal_ibague: 0 }) as any;
    galExternaGal = Number(s.gal_externa);
    galIbagueGal = Number(s.gal_ibague);
  }
  const kgExterna = galExternaGal * KG_POR_GALON;
  const kgIbague = galIbagueGal * KG_POR_GALON;
  const kgTotal = kgExterna + kgIbague;
  const pctExterna = kgTotal > 0 ? (kgExterna / kgTotal) * 100 : 0;

  const externas = (resumen.data ?? []).filter((r: any) => r.es_externa);
  const barras = externas.map((r: any) => ({ nombre: r.nombre, valor: Number(r.galones) * KG_POR_GALON }));

  const etiqueta = bodegaSel ? bodegaSel.nombre : "todas las externas";

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <DashFiltros bodegas={bodegas} anios={anios} />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi titulo="Kg totales (RETAIL)" valor={nf1.format(kgTotal)} sub={etiqueta} />
        <Kpi titulo="% salidas desde externas" valor={pct(pctExterna)} sub={`${nf1.format(kgExterna)} kg`} color="text-rojo" />
        <Kpi titulo="% salidas desde Ibagué" valor={pct(100 - pctExterna)} sub={`${nf1.format(kgIbague)} kg`} />
        <Kpi titulo="Factor de conversión" valor={`${KG_POR_GALON} kg/gal`} />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <SectionCard titulo="Reparto de salida (kg)" desc={`Externas vs Planta Ibagué — ${etiqueta}.`}>
          <Dona externa={kgExterna} ibague={kgIbague} />
        </SectionCard>
        <div className="lg:col-span-2">
          <SectionCard titulo="Volumen por bodega externa (kg)" desc="Kilos estimados despachados por cada bodega externa.">
            <BarrasBodegas data={barras} color="#D40024" />
          </SectionCard>
        </div>
      </div>

      <SectionCard
        titulo="Tendencia mensual del % que sale de bodegas externas (RETAIL)"
        desc="Evolución del porcentaje global (todas las externas) que sale de bodegas externas mes a mes."
      >
        <LineaPorc data={(trend.data ?? []).map((r: any) => ({ periodo: r.periodo, pct: Number(r.pct_externa) }))} />
        <p className="text-xs text-gray-400 mt-2">
          Los kilos se estiman con {KG_POR_GALON} kg/galón; el porcentaje en kg coincide con el de galones.
        </p>
      </SectionCard>
    </div>
  );
}
