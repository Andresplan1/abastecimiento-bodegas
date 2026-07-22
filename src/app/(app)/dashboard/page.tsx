import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Bodega } from "@/lib/types";
import { Kpi, SectionCard } from "@/components/ui";
import DashboardFiltros from "@/components/DashboardFiltros";
import { SerieMensual, BarrasProductos, Dona, BarrasCiudad } from "@/components/charts";
import { num, money, pct } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: { bodega?: string; anio?: string };
}) {
  await requireProfile();
  const supabase = createClient();

  const { data: bodegasData } = await supabase.from("bodegas").select("*").order("nombre");
  const bodegas = (bodegasData ?? []) as Bodega[];
  const externas = bodegas.filter((b) => b.es_externa);

  const bodegaId = Number(searchParams.bodega) || externas[0]?.id;
  const bodegaSel = bodegas.find((b) => b.id === bodegaId);
  const desde = searchParams.anio ? `${searchParams.anio}-01-01` : null;

  const anioActual = new Date().getFullYear();
  const anios = [anioActual, anioActual - 1, anioActual - 2];

  const [serie, top, split, ciudades, resumen] = await Promise.all([
    supabase.rpc("rpc_ventas_mensuales", { p_bodega: bodegaId, p_desde: desde }),
    supabase.rpc("rpc_top_productos", { p_bodega: bodegaId, p_desde: desde, p_limite: 15 }),
    supabase.rpc("rpc_split_global", { p_desde: desde }),
    supabase.rpc("rpc_ciudades_bodega", { p_bodega: bodegaId, p_desde: desde }),
    supabase.rpc("rpc_resumen_bodegas", { p_desde: desde }),
  ]);

  const s = (split.data?.[0] ?? { gal_externa: 0, gal_ibague: 0, venta_externa: 0, venta_ibague: 0 }) as any;
  const totalGal = Number(s.gal_externa) + Number(s.gal_ibague);
  const pctExterna = totalGal > 0 ? (Number(s.gal_externa) / totalGal) * 100 : 0;

  const resumenBodega = (resumen.data ?? []).find((r: any) => r.bodega_id === bodegaId) as any;
  const galBodega = Number(resumenBodega?.galones ?? 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Tableros de despacho</h1>
          <p className="text-gray-500 text-sm">
            Analiza los despachos por producto y bodega, y la distribución externa vs Planta Ibagué.
          </p>
        </div>
        <DashboardFiltros bodegas={externas} anios={anios} />
      </div>

      {/* KPIs globales */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi titulo="Galones totales (todas las bodegas)" valor={num(totalGal)} />
        <Kpi titulo="% desde bodegas externas" valor={pct(pctExterna)} sub={`${num(s.gal_externa)} gal`} color="text-amber-600" />
        <Kpi titulo="% desde Planta Ibagué" valor={pct(100 - pctExterna)} sub={`${num(s.gal_ibague)} gal`} />
        <Kpi titulo={`Galones · ${bodegaSel?.nombre ?? ""}`} valor={num(galBodega)} color="text-amber-600" />
      </div>

      {/* Serie mensual + dona */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <SectionCard titulo={`Despacho mensual (galones) · ${bodegaSel?.nombre ?? ""}`}>
            <SerieMensual data={(serie.data ?? []) as any} campo="galones" />
          </SectionCard>
        </div>
        <SectionCard titulo="Distribución global de galones">
          <Dona externa={Number(s.gal_externa)} ibague={Number(s.gal_ibague)} />
          <p className="text-xs text-gray-500 mt-2">
            Venta neta externa: {money(s.venta_externa)} · Ibagué: {money(s.venta_ibague)}
          </p>
        </SectionCard>
      </div>

      {/* Ciudades: externa vs Ibagué */}
      <SectionCard
        titulo={`Ciudades atendidas por ${bodegaSel?.nombre ?? ""}: ¿cuánto salió desde la externa vs desde Ibagué?`}
      >
        <div className="grid lg:grid-cols-2 gap-6">
          <BarrasCiudad data={(ciudades.data ?? []) as any} />
          <div className="overflow-auto max-h-[360px]">
            <table className="w-full text-sm">
              <thead className="text-left text-gray-500 border-b sticky top-0 bg-white">
                <tr>
                  <th className="py-2">Ciudad</th>
                  <th className="py-2 text-right">Externa</th>
                  <th className="py-2 text-right">Ibagué</th>
                  <th className="py-2 text-right">% externa</th>
                </tr>
              </thead>
              <tbody>
                {(ciudades.data ?? []).map((c: any) => (
                  <tr key={c.ciudad_entrega} className="border-b border-gray-50">
                    <td className="py-1.5">{c.ciudad_entrega || "(sin ciudad)"}</td>
                    <td className="py-1.5 text-right">{num(c.gal_desde_bodega)}</td>
                    <td className="py-1.5 text-right">{num(c.gal_desde_ibague)}</td>
                    <td className="py-1.5 text-right font-medium">{pct(c.pct_desde_bodega)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </SectionCard>

      {/* Top productos */}
      <SectionCard titulo={`Top productos despachados · ${bodegaSel?.nombre ?? ""}`}>
        <BarrasProductos data={(top.data ?? []) as any} />
      </SectionCard>
    </div>
  );
}
