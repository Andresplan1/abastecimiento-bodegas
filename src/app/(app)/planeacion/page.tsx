import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Bodega } from "@/lib/types";
import { SectionCard } from "@/components/ui";
import PeriodoBodegaSelector from "@/components/PeriodoBodegaSelector";
import PlaneacionForm from "@/components/PlaneacionForm";

export const dynamic = "force-dynamic";

function periodoDefault() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

export default async function PlaneacionPage({
  searchParams,
}: {
  searchParams: { bodega?: string; periodo?: string };
}) {
  await requireRole(["admin", "planeacion"]);
  const supabase = createClient();

  const { data: bodegasData } = await supabase
    .from("bodegas")
    .select("*")
    .eq("es_externa", true)
    .order("nombre");
  const bodegas = (bodegasData ?? []) as Bodega[];
  const bodegaId = Number(searchParams.bodega) || bodegas[0]?.id;
  const periodo = searchParams.periodo || periodoDefault();

  const [{ data: proy }, { data: asig }] = await Promise.all([
    supabase
      .from("proyeccion")
      .select("*, productos(descripcion)")
      .eq("bodega_id", bodegaId)
      .order("sugerido_abastecer", { ascending: false }),
    supabase
      .from("asignaciones")
      .select("articulo, cantidad_asignada")
      .eq("bodega_id", bodegaId)
      .eq("periodo", periodo),
  ]);

  const asignadaPorArt = new Map<string, number>();
  (asig ?? []).forEach((a: any) => asignadaPorArt.set(a.articulo, Number(a.cantidad_asignada)));

  const filas = (proy ?? []).map((r: any) => ({
    articulo: r.articulo,
    descripcion: r.productos?.descripcion ?? null,
    abc: r.abc,
    prom_mensual: r.prom_mensual,
    inventario_actual: r.inventario_actual,
    sugerido_abastecer: r.sugerido_abastecer,
    asignada_actual: asignadaPorArt.has(r.articulo) ? asignadaPorArt.get(r.articulo)! : null,
  }));

  const bodegaSel = bodegas.find((b) => b.id === bodegaId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Planeación de abastecimiento</h1>
          <p className="text-gray-500 text-sm">
            Define las cantidades a enviar a cada bodega externa. La sugerencia viene del modelo (EOQ).
          </p>
        </div>
        <PeriodoBodegaSelector bodegas={bodegas} bodegaId={bodegaId} periodo={periodo} basePath="/planeacion" />
      </div>

      <SectionCard titulo={`${bodegaSel?.nombre ?? ""} · ${periodo.slice(0, 7)}`}>
        {filas.length === 0 ? (
          <p className="text-sm text-gray-500">No hay proyección cargada para esta bodega.</p>
        ) : (
          <PlaneacionForm filas={filas} periodo={periodo} bodegaId={bodegaId} />
        )}
      </SectionCard>
    </div>
  );
}
