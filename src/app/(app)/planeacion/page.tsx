import { createClient } from "@/lib/supabase/server";
import type { Bodega } from "@/lib/types";
import { SectionCard } from "@/components/ui";
import PeriodoBodegaSelector from "@/components/PeriodoBodegaSelector";
import PlaneacionTablaForm, { type FilaPlan } from "@/components/PlaneacionTablaForm";

export const dynamic = "force-dynamic";

function periodoDefault() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

export default async function PlaneacionPage({
  searchParams,
}: {
  searchParams: { bodega?: string; periodo?: string; retail?: string };
}) {
  const supabase = createClient();

  const { data: bodegasData } = await supabase
    .from("bodegas")
    .select("*")
    .eq("es_externa", true)
    .order("nombre");
  const bodegas = (bodegasData ?? []) as Bodega[];
  const bodegaId = Number(searchParams.bodega) || bodegas[0]?.id;
  const periodo = searchParams.periodo || periodoDefault();
  const soloRetail = searchParams.retail === "1";

  const [tabla, asig, abc] = await Promise.all([
    supabase.rpc("rpc_planeacion_tabla", { p_bodega: bodegaId, p_meses: 12, p_solo_retail: soloRetail }),
    supabase
      .from("asignaciones")
      .select("articulo, cantidad_asignada")
      .eq("bodega_id", bodegaId)
      .eq("periodo", periodo)
      .eq("tipo", "abastecer"),
    supabase.rpc("rpc_abc_articulos", { p_bodega: bodegaId }),
  ]);

  const asignadaPorArt = new Map<string, number>();
  (asig.data ?? []).forEach((a: any) => asignadaPorArt.set(a.articulo, Number(a.cantidad_asignada)));

  const abcPorArt = new Map<string, string>();
  (abc.data ?? []).forEach((a: any) => abcPorArt.set(a.articulo, a.abc_tend));

  const filas: FilaPlan[] = (tabla.data ?? []).map((r: any) => ({
    articulo: r.articulo,
    descripcion: r.descripcion,
    inv_satelite: Number(r.inv_satelite),
    inv_principal_disp: Number(r.inv_principal_disp),
    consumo_mes_zona: Number(r.consumo_mes_zona),
    galones_por_unidad: Number(r.galones_por_unidad),
    sugerido: Number(r.sugerido),
    asignada_actual: asignadaPorArt.has(r.articulo) ? asignadaPorArt.get(r.articulo)! : null,
    abc: abcPorArt.get(r.articulo) ?? null,
  }));

  const bodegaSel = bodegas.find((b) => b.id === bodegaId);

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <p className="text-sm text-gray-500 max-w-2xl">
          Tabla unificada por bodega satélite: inventario propio y en la principal (A11-001), consumo de la
          zona y cantidad a enviar en unidades y kilos. Solo producto terminado.
        </p>
        <PeriodoBodegaSelector bodegas={bodegas} bodegaId={bodegaId} periodo={periodo} basePath="/planeacion" />
      </div>

      {tabla.error ? (
        <SectionCard titulo="Pendiente de migración">
          <p className="text-sm text-gray-600">
            Falta ejecutar la migración <code>2026-07_planeacion.sql</code> en Supabase para habilitar esta vista.
          </p>
        </SectionCard>
      ) : (
        <SectionCard titulo={`${bodegaSel?.nombre ?? ""} · ${periodo.slice(0, 7)}`}>
          {filas.length === 0 ? (
            <p className="text-sm text-gray-500">No hay datos para esta bodega.</p>
          ) : (
            <PlaneacionTablaForm
              key={`${bodegaId}-${periodo}-${soloRetail}`}
              filas={filas}
              periodo={periodo}
              bodegaId={bodegaId}
              bodegaNombre={bodegaSel?.nombre ?? ""}
              soloRetail={soloRetail}
            />
          )}
        </SectionCard>
      )}
    </div>
  );
}
