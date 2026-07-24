import { createClient } from "@/lib/supabase/server";
import { Kpi, SectionCard } from "@/components/ui";
import { Dona, BarrasBodegas, LineaPorc } from "@/components/charts";
import { num, pct, nf1, KG_POR_GALON } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function SalidasPage() {
  const supabase = createClient();

  const [split, resumen, trend] = await Promise.all([
    supabase.rpc("rpc_split_global", {}),
    supabase.rpc("rpc_resumen_bodegas", {}),
    supabase.rpc("rpc_trend_externa", {}),
  ]);

  if (split.error || trend.error) {
    return (
      <SectionCard titulo="Pendiente de migración">
        <p className="text-sm text-gray-600">
          Falta ejecutar <code>2026-07_retail.sql</code> y recargar las ventas.
        </p>
      </SectionCard>
    );
  }

  const s = (split.data?.[0] ?? { gal_externa: 0, gal_ibague: 0 }) as any;
  const kgExterna = Number(s.gal_externa) * KG_POR_GALON;
  const kgIbague = Number(s.gal_ibague) * KG_POR_GALON;
  const kgTotal = kgExterna + kgIbague;
  const pctExterna = kgTotal > 0 ? (kgExterna / kgTotal) * 100 : 0;

  const externas = (resumen.data ?? []).filter((r: any) => r.es_externa);
  const barras = externas.map((r: any) => ({
    nombre: r.nombre,
    valor: Number(r.galones) * KG_POR_GALON,
  }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi titulo="Kg totales (RETAIL)" valor={nf1.format(kgTotal)} />
        <Kpi titulo="% salidas desde externas" valor={pct(pctExterna)} sub={`${nf1.format(kgExterna)} kg`} color="text-amber-600" />
        <Kpi titulo="% salidas desde Ibagué" valor={pct(100 - pctExterna)} sub={`${nf1.format(kgIbague)} kg`} />
        <Kpi titulo="Factor de conversión" valor={`${KG_POR_GALON} kg/gal`} />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <SectionCard titulo="Reparto de salida (kg)">
          <Dona externa={kgExterna} ibague={kgIbague} />
        </SectionCard>
        <div className="lg:col-span-2">
          <SectionCard titulo="Volumen por bodega externa (kg)">
            <BarrasBodegas data={barras} color="#f59e0b" />
          </SectionCard>
        </div>
      </div>

      <SectionCard titulo="Tendencia mensual del % que sale de bodegas externas (RETAIL)">
        <LineaPorc data={(trend.data ?? []).map((r: any) => ({ periodo: r.periodo, pct: Number(r.pct_externa) }))} />
        <p className="text-xs text-gray-400 mt-2">
          Los kilos se estiman con {KG_POR_GALON} kg/galón; el porcentaje en kg coincide con el de galones.
        </p>
      </SectionCard>
    </div>
  );
}
