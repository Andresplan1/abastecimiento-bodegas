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
  searchParams: { bodega?: string; anio?: string; mes?: string };
}) {
  const supabase = createClient();
  const { data: bodegasData } = await supabase
    .from("bodegas")
    .select("*")
    .eq("es_externa", true)
    .order("nombre");
  const bodegas = (bodegasData ?? []) as Bodega[];
  const bodegaId = Number(searchParams.bodega) || bodegas[0]?.id;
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

  const [ciudades, cobertura] = await Promise.all([
    supabase.rpc("rpc_ciudades_bodega", { p_bodega: bodegaId, p_desde: desde, p_hasta: hasta }),
    supabase.rpc("rpc_cobertura_ciudad", { p_desde: desde, p_hasta: hasta }),
  ]);

  if (ciudades.error || cobertura.error) {
    return (
      <SectionCard titulo="Pendiente de migración">
        <p className="text-sm text-gray-600">
          Falta ejecutar <code>2026-07_retail.sql</code> y <code>2026-07_filtros.sql</code> en Supabase.
        </p>
      </SectionCard>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <DashFiltros bodegas={bodegas} anios={anios} />
      </div>

      <SectionCard titulo={`Ciudades atendidas por ${bodegaSel?.nombre ?? ""}: externa vs Ibagué (RETAIL)`}>
        <div className="grid lg:grid-cols-2 gap-6">
          <BarrasCiudad data={(ciudades.data ?? []) as any} />
          <div className="overflow-auto max-h-[380px]">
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

      <SectionCard titulo="Cobertura por ciudad — ¿desde qué bodega se despacha cada ciudad? (RETAIL)">
        <div className="overflow-auto max-h-[560px]">
          <table className="w-full text-sm">
            <thead className="text-left text-gray-500 border-b sticky top-0 bg-white">
              <tr>
                <th className="py-2 px-2">Ciudad</th>
                <th className="py-2 px-2">Departamento</th>
                <th className="py-2 px-2 text-right">Gal. Ibagué</th>
                <th className="py-2 px-2 text-right">Gal. externa</th>
                <th className="py-2 px-2 text-right">% externa</th>
                <th className="py-2 px-2">Bodega externa principal</th>
              </tr>
            </thead>
            <tbody>
              {(cobertura.data ?? []).map((c: any) => (
                <tr key={c.ciudad_entrega} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="py-1.5 px-2">{c.ciudad_entrega}</td>
                  <td className="py-1.5 px-2 text-gray-500">{c.departamento}</td>
                  <td className="py-1.5 px-2 text-right">{num(c.gal_ibague)}</td>
                  <td className="py-1.5 px-2 text-right text-rojo">{num(c.gal_externa)}</td>
                  <td className="py-1.5 px-2 text-right font-medium">{pct(c.pct_externa)}</td>
                  <td className="py-1.5 px-2">{c.bodega_externa_principal ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
