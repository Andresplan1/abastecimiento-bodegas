import { createClient } from "@/lib/supabase/server";
import type { Bodega } from "@/lib/types";
import { Kpi, SectionCard } from "@/components/ui";
import { Dona, BarrasBodegas, LineaPorc } from "@/components/charts";
import DashFiltros from "@/components/DashFiltros";
import { num, pct } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function SalidasPage({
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

  const [split, porOrigen, mensual, canales] = await Promise.all([
    supabase.rpc("rpc_dreales_split", { p_canal: pCanal, p_desde: desde, p_hasta: hasta, p_ciudad: pCiudad }),
    supabase.rpc("rpc_dreales_por_origen", { p_canal: pCanal, p_desde: desde, p_hasta: hasta, p_ciudad: pCiudad }),
    supabase.rpc("rpc_dreales_mensual", { p_canal: pCanal, p_desde: desde, p_hasta: hasta, p_ciudad: pCiudad }),
    supabase.rpc("rpc_dreales_canales", {}),
  ]);

  if (split.error) {
    return (
      <SectionCard titulo="Pendiente de migración">
        <p className="text-sm text-gray-600">Falta ejecutar las migraciones y sincronizar los despachos.</p>
      </SectionCard>
    );
  }

  const s = (split.data?.[0] ?? {}) as any;
  const dExt = Number(s.desp_externa ?? 0);
  const dIba = Number(s.desp_ibague ?? 0);
  const dTot = dExt + dIba;
  const pctExt = dTot > 0 ? (dExt / dTot) * 100 : 0;

  const barras = (porOrigen.data ?? [])
    .filter((r: any) => r.tipo_origen === "ext")
    .map((r: any) => ({ nombre: r.origen, valor: Number(r.num_despachos) }));

  const trend = (mensual.data ?? []).map((r: any) => {
    const e = Number(r.desp_externa);
    const t = e + Number(r.desp_ibague);
    return { periodo: r.periodo, pct: t > 0 ? Math.round((e / t) * 1000) / 10 : 0 };
  });

  const etiqueta = bodegaSel ? bodegaSel.nombre : "todas las externas";

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <DashFiltros canales={(canales.data ?? []).map((c: any) => c.canal)} bodegas={bodegas} anios={anios} />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi titulo={`Despachos · ${etiqueta}`} valor={num(dExt)} color="text-rojo" sub={`${pct(pctExt)} del total`} />
        <Kpi titulo="Despachos desde Ibagué" valor={num(dIba)} />
        <Kpi titulo="% de salidas desde externas" valor={pct(pctExt)} color="text-rojo" />
        <Kpi titulo="Total de despachos" valor={num(dTot)} />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <SectionCard titulo="Reparto de salidas (despachos)" desc={`Externas vs Planta Ibagué — ${etiqueta}.`}>
          <Dona externa={dExt} ibague={dIba} />
        </SectionCard>
        <div className="lg:col-span-2">
          <SectionCard titulo="Despachos por bodega externa" desc="Número de envíos por cada origen externo.">
            <BarrasBodegas data={barras} color="#D40024" />
          </SectionCard>
        </div>
      </div>

      <SectionCard
        titulo="Tendencia mensual del % de despachos desde externas"
        desc="Evolución del porcentaje de envíos que salen de bodegas externas mes a mes."
      >
        <LineaPorc data={trend} />
      </SectionCard>
    </div>
  );
}
