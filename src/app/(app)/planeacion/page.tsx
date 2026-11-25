import { createClient } from "@/lib/supabase/server";
import type { Bodega } from "@/lib/types";
import { SectionCard, Ayuda } from "@/components/ui";
import PeriodoBodegaSelector from "@/components/PeriodoBodegaSelector";
import PlaneacionTablaForm, { type FilaPlan } from "@/components/PlaneacionTablaForm";
import { num } from "@/lib/format";
import { resolverSolicitud } from "@/app/(app)/solicitudes/actions";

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
  // RETAIL activo por defecto (operación RETAIL); se desactiva con retail=0.
  const soloRetail = searchParams.retail !== "0";

  const [tabla, asig, abc, solic] = await Promise.all([
    supabase.rpc("rpc_planeacion_tabla", { p_bodega: bodegaId, p_meses: 12, p_solo_retail: soloRetail }),
    supabase
      .from("asignaciones")
      .select("articulo, cantidad_asignada")
      .eq("bodega_id", bodegaId)
      .eq("periodo", periodo)
      .eq("tipo", "abastecer"),
    supabase.rpc("rpc_abc_articulos", { p_bodega: bodegaId }),
    supabase
      .from("solicitudes_comercial")
      .select("id, articulo, cantidad, motivo, creado_at, profiles(nombre)")
      .eq("bodega_id", bodegaId)
      .eq("estado", "pendiente")
      .order("creado_at", { ascending: false }),
  ]);

  const asignadaPorArt = new Map<string, number>();
  (asig.data ?? []).forEach((a: any) => asignadaPorArt.set(a.articulo, Number(a.cantidad_asignada)));

  const abcPorArt = new Map<string, string>();
  (abc.data ?? []).forEach((a: any) => abcPorArt.set(a.articulo, a.abc_tend));

  // Solicitudes pendientes del comercial para esta bodega.
  const solicitudes = (solic.data ?? []) as any[];
  const solicitadoPorArt = new Map<string, number>();
  solicitudes.forEach((s) => solicitadoPorArt.set(s.articulo, (solicitadoPorArt.get(s.articulo) ?? 0) + Number(s.cantidad)));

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
    solicitado: solicitadoPorArt.get(r.articulo) ?? 0,
  }));

  const bodegaSel = bodegas.find((b) => b.id === bodegaId);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title">Planeación: ¿qué enviar?</h1>
        <p className="page-desc">Arma la lista de productos y cantidades para enviar a una bodega.</p>
      </div>

      <Ayuda
        titulo="Cómo armar un envío"
        pasos={[
          "Arriba, elige la bodega y el mes.",
          "En la tabla, revisa la columna “A enviar”: ya trae una cantidad sugerida. Puedes cambiarla si lo necesitas.",
          "Las filas en rojo tienen inventario pero no se están vendiendo: revisa si de verdad hay que enviar.",
          "Cuando esté lista, presiona el botón azul “Enviar a aprobación”.",
        ]}
      />

      <div className="flex justify-end">
        <PeriodoBodegaSelector bodegas={bodegas} bodegaId={bodegaId} periodo={periodo} basePath="/planeacion" />
      </div>

      {solicitudes.length > 0 && (
        <SectionCard
          titulo={`Solicitudes de comerciales para ${bodegaSel?.nombre ?? "esta bodega"} (${solicitudes.length})`}
          desc="Pedidos puntuales. Ya están prellenados en la tabla de abajo con su cantidad. Al enviarlos, marca cada uno como incluido."
          destacado
        >
          <div className="overflow-auto border border-gray-100 rounded-lg">
            <table className="w-full text-sm">
              <thead className="text-left text-gray-500 border-b bg-gray-50">
                <tr>
                  <th className="px-3 py-2">Comercial</th>
                  <th className="px-3 py-2">Producto</th>
                  <th className="px-3 py-2 text-right">Cantidad</th>
                  <th className="px-3 py-2">Motivo</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {solicitudes.map((s) => (
                  <tr key={s.id} className="border-t border-gray-100">
                    <td className="px-3 py-1.5">{s.profiles?.nombre ?? "—"}</td>
                    <td className="px-3 py-1.5 codigo">{s.articulo}</td>
                    <td className="px-3 py-1.5 text-right tnum font-semibold">{num(s.cantidad)}</td>
                    <td className="px-3 py-1.5 max-w-[30ch]">{s.motivo}</td>
                    <td className="px-3 py-1.5 text-right">
                      <form action={resolverSolicitud}>
                        <input type="hidden" name="id" value={s.id} />
                        <input type="hidden" name="estado" value="incluida" />
                        <button className="text-sm font-semibold text-green-700 underline">Marcar incluida</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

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
