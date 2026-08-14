import { createClient } from "@/lib/supabase/server";
import type { Bodega } from "@/lib/types";
import { SectionCard } from "@/components/ui";
import DashFiltros from "@/components/DashFiltros";
import { BarrasCiudad } from "@/components/charts";
import { num, pct } from "@/lib/format";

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

  const [ciudades, canales] = await Promise.all([
    supabase.rpc("rpc_dreales_por_ciudad", { p_canal: pCanal, p_desde: desde, p_hasta: hasta, p_ciudad: pCiudad }),
    supabase.rpc("rpc_dreales_canales", {}),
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

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <DashFiltros canales={(canales.data ?? []).map((c: any) => c.canal)} bodegas={bodegas} anios={anios} />
      </div>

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
