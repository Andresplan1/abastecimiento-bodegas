import { createClient } from "@/lib/supabase/server";
import { Kpi, SectionCard } from "@/components/ui";
import { SerieMensual, Dona, BarrasBodegas } from "@/components/charts";
import { num, money, pct, nf1, KG_POR_GALON } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ResumenPage() {
  const supabase = createClient();

  const [serie, split, resumen] = await Promise.all([
    supabase.rpc("rpc_ventas_mensuales", {}),
    supabase.rpc("rpc_split_global", {}),
    supabase.rpc("rpc_resumen_bodegas", {}),
  ]);

  if (serie.error) {
    return (
      <SectionCard titulo="Pendiente de migración">
        <p className="text-sm text-gray-600">
          Falta ejecutar <code>2026-07_retail.sql</code> y recargar las ventas (<code>npm run import-seed</code>).
        </p>
      </SectionCard>
    );
  }

  const s = (split.data?.[0] ?? { gal_externa: 0, gal_ibague: 0, venta_externa: 0, venta_ibague: 0 }) as any;
  const totalGal = Number(s.gal_externa) + Number(s.gal_ibague);
  const pctExterna = totalGal > 0 ? (Number(s.gal_externa) / totalGal) * 100 : 0;

  const externas = (resumen.data ?? []).filter((r: any) => r.es_externa);
  const barras = externas.map((r: any) => ({ nombre: r.nombre, valor: Number(r.galones) }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi titulo="Galones RETAIL (total)" valor={num(totalGal)} sub={`${nf1.format(totalGal * KG_POR_GALON)} kg aprox.`} />
        <Kpi titulo="% desde bodegas externas" valor={pct(pctExterna)} sub={`${num(s.gal_externa)} gal`} color="text-amber-600" />
        <Kpi titulo="% desde Planta Ibagué" valor={pct(100 - pctExterna)} sub={`${num(s.gal_ibague)} gal`} />
        <Kpi titulo="Bodegas externas activas" valor={num(externas.filter((r: any) => Number(r.galones) > 0).length)} />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <SectionCard titulo="Unidades vendidas por mes (RETAIL)">
            <SerieMensual data={(serie.data ?? []) as any} campo="cantidad" />
          </SectionCard>
        </div>
        <SectionCard titulo="Reparto de salida (galones)">
          <Dona externa={Number(s.gal_externa)} ibague={Number(s.gal_ibague)} />
          <p className="text-xs text-gray-500 mt-2">
            Venta neta externa: {money(s.venta_externa)} · Ibagué: {money(s.venta_ibague)}
          </p>
        </SectionCard>
      </div>

      <SectionCard titulo="Estado por bodega externa (galones RETAIL)">
        <div className="grid lg:grid-cols-2 gap-6">
          <BarrasBodegas data={barras} color="#D40024" />
          <div className="overflow-auto max-h-[360px]">
            <table className="w-full text-sm">
              <thead className="text-left text-gray-500 border-b sticky top-0 bg-white">
                <tr>
                  <th className="py-2">Bodega</th>
                  <th className="py-2 text-right">Galones</th>
                  <th className="py-2 text-right">Kg aprox.</th>
                  <th className="py-2 text-right">Venta neta</th>
                </tr>
              </thead>
              <tbody>
                {externas.map((r: any) => (
                  <tr key={r.bodega_id} className="border-b border-gray-50">
                    <td className="py-1.5">{r.nombre}</td>
                    <td className="py-1.5 text-right">{num(r.galones)}</td>
                    <td className="py-1.5 text-right">{nf1.format(Number(r.galones) * KG_POR_GALON)}</td>
                    <td className="py-1.5 text-right">{money(r.venta_neta)}</td>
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
