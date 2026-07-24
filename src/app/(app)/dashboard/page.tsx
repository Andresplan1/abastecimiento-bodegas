import { createClient } from "@/lib/supabase/server";
import type { Bodega } from "@/lib/types";
import { Kpi, SectionCard } from "@/components/ui";
import { SerieMensual, Dona, BarrasBodegas } from "@/components/charts";
import ResumenFiltros from "@/components/ResumenFiltros";
import { num, money, pct, nf1, KG_POR_GALON } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ResumenPage({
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

  const [desSplit, serie, gSplit, resumen, desBodega] = await Promise.all([
    supabase.rpc("rpc_despachos_split", { p_bodega: bodegaId, p_desde: desde, p_hasta: hasta }),
    supabase.rpc("rpc_ventas_mensuales", { p_bodega: bodegaId, p_desde: desde, p_hasta: hasta }),
    supabase.rpc("rpc_split_global", { p_desde: desde, p_hasta: hasta }),
    supabase.rpc("rpc_resumen_bodegas", { p_desde: desde, p_hasta: hasta }),
    supabase.rpc("rpc_despachos_por_bodega", { p_desde: desde, p_hasta: hasta }),
  ]);

  if (desSplit.error) {
    return (
      <SectionCard titulo="Pendiente de migración">
        <p className="text-sm text-gray-600">
          Falta ejecutar <code>2026-07_despachos.sql</code> en Supabase y recargar los datos
          (<code>npm run import-seed</code>).
        </p>
      </SectionCard>
    );
  }

  const d = (desSplit.data?.[0] ?? { despachos_externa: 0, despachos_ibague: 0 }) as any;
  const desExt = Number(d.despachos_externa);
  const desIba = Number(d.despachos_ibague);
  const desTotal = desExt + desIba;
  const pctDesExt = desTotal > 0 ? (desExt / desTotal) * 100 : 0;

  const g = (gSplit.data?.[0] ?? { gal_externa: 0, gal_ibague: 0 }) as any;
  const galTotal = Number(g.gal_externa) + Number(g.gal_ibague);
  const pctGalExt = galTotal > 0 ? (Number(g.gal_externa) / galTotal) * 100 : 0;

  const despPorBodega = new Map<number, number>();
  (desBodega.data ?? []).forEach((r: any) => despPorBodega.set(r.bodega_id, Number(r.num_despachos)));
  const externas = (resumen.data ?? []).filter((r: any) => r.es_externa);
  const barras = externas.map((r: any) => ({ nombre: r.nombre, valor: despPorBodega.get(r.bodega_id) ?? 0 }));

  const bodegaSel = bodegas.find((b) => b.id === bodegaId);
  const etiquetaExt = bodegaSel ? bodegaSel.nombre : "bodegas externas";

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <ResumenFiltros bodegas={bodegas} anios={anios} />
      </div>

      {/* % de despachos (número de envíos) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi titulo={`Despachos · ${etiquetaExt}`} valor={num(desExt)} color="text-rojo" />
        <Kpi titulo="Despachos · Planta Ibagué" valor={num(desIba)} />
        <Kpi titulo="% despachos desde externas" valor={pct(pctDesExt)} color="text-rojo" />
        <Kpi titulo="Total de despachos" valor={num(desTotal)} />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <SectionCard titulo="Reparto de despachos (número de envíos)">
          <Dona externa={desExt} ibague={desIba} />
          <p className="text-xs text-gray-500 mt-2">
            En volumen (galones) el reparto es {pct(pctGalExt)} externas / {pct(100 - pctGalExt)} Ibagué. Los
            despachos son envíos (cliente + fecha), no galones.
          </p>
        </SectionCard>
        <div className="lg:col-span-2">
          <SectionCard titulo={`Unidades vendidas por mes (RETAIL) · ${bodegaSel ? bodegaSel.nombre : "todas"}`}>
            <SerieMensual data={(serie.data ?? []) as any} campo="cantidad" />
          </SectionCard>
        </div>
      </div>

      <SectionCard titulo="Estado por bodega externa (RETAIL)">
        <div className="grid lg:grid-cols-2 gap-6">
          <BarrasBodegas data={barras} color="#D40024" />
          <div className="overflow-auto max-h-[360px]">
            <table className="w-full text-sm">
              <thead className="text-left text-gray-500 border-b sticky top-0 bg-white">
                <tr>
                  <th className="py-2">Bodega</th>
                  <th className="py-2 text-right">Despachos</th>
                  <th className="py-2 text-right">Galones</th>
                  <th className="py-2 text-right">Venta neta</th>
                </tr>
              </thead>
              <tbody>
                {externas.map((r: any) => (
                  <tr key={r.bodega_id} className="border-b border-gray-50">
                    <td className="py-1.5">{r.nombre}</td>
                    <td className="py-1.5 text-right font-medium text-rojo">{num(despPorBodega.get(r.bodega_id) ?? 0)}</td>
                    <td className="py-1.5 text-right">{num(r.galones)}</td>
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
