import { createClient } from "@/lib/supabase/server";
import type { Bodega, EstadoAsignacion } from "@/lib/types";
import { ESTADOS } from "@/lib/types";
import { SectionCard, Kpi } from "@/components/ui";
import BodegaSelector from "@/components/BodegaSelector";
import DevolverForm, { type FilaDev } from "@/components/DevolverForm";
import { num, money } from "@/lib/format";

export const dynamic = "force-dynamic";

function periodoDefault() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

export default async function DevolverPage({ searchParams }: { searchParams: { bodega?: string } }) {
  const supabase = createClient();

  const { data: bodegasData } = await supabase
    .from("bodegas")
    .select("*")
    .eq("es_externa", true)
    .order("nombre");
  const bodegas = (bodegasData ?? []) as Bodega[];
  const bodegaId = Number(searchParams.bodega) || bodegas[0]?.id;
  const bodegaSel = bodegas.find((b) => b.id === bodegaId);
  const periodo = periodoDefault();

  const [dev, enProceso] = await Promise.all([
    supabase.rpc("rpc_devolver", { p_meses: 8, p_bodega: bodegaId }),
    supabase
      .from("asignaciones")
      .select("articulo, cantidad_asignada, estado, periodo, productos(descripcion)")
      .eq("tipo", "devolver")
      .eq("bodega_id", bodegaId)
      .order("periodo", { ascending: false }),
  ]);

  const filas: FilaDev[] = (dev.data ?? []).map((r: any) => ({
    articulo: r.articulo,
    descripcion: r.descripcion,
    cantidad_inventario: Number(r.cantidad_inventario),
    galones: Number(r.galones),
    valor: Number(r.valor),
    dias_inventario: r.dias_inventario === null ? null : Number(r.dias_inventario),
    ultima_venta: r.ultima_venta,
  }));

  const valorTotal = filas.reduce((a, r) => a + r.valor, 0);
  const unidades = filas.reduce((a, r) => a + r.cantidad_inventario, 0);
  const proceso = (enProceso.data ?? []) as any[];

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <p className="text-sm text-gray-500 max-w-2xl">
          Productos con inventario en la bodega externa <b>sin rotación en 8 meses</b>. Solicita su devolución a la
          planta principal; el proceso se sigue igual que un abastecimiento (logística recoge → recibido en planta).
        </p>
        <BodegaSelector bodegas={bodegas} basePath="/planeacion/devolver" label="Bodega externa" />
      </div>

      {dev.error ? (
        <SectionCard titulo="Pendiente de migración">
          <p className="text-sm text-gray-600">
            Ejecuta <code>2026-07_devolver.sql</code> en Supabase.
          </p>
        </SectionCard>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <Kpi titulo="Productos sin rotación" valor={num(filas.length)} color="text-rojo" />
            <Kpi titulo="Unidades" valor={num(unidades)} />
            <Kpi titulo="Valor a recuperar" valor={money(valorTotal)} color="text-amber-600" />
          </div>

          <SectionCard titulo={`Productos a devolver · ${bodegaSel?.nombre ?? ""}`}>
            {filas.length === 0 ? (
              <p className="text-sm text-gray-500">No hay productos sin rotación en esta bodega. 🎉</p>
            ) : (
              <DevolverForm filas={filas} periodo={periodo} bodegaId={bodegaId} />
            )}
          </SectionCard>

          {proceso.length > 0 && (
            <SectionCard titulo="Devoluciones en proceso" desc="Seguimiento de las devoluciones solicitadas desde esta bodega.">
              <div className="overflow-auto max-h-[320px]">
                <table className="w-full text-sm">
                  <thead className="text-left text-gray-500 border-b sticky top-0 bg-white">
                    <tr>
                      <th className="py-2">Periodo</th>
                      <th className="py-2">Producto</th>
                      <th className="py-2 text-right">Cantidad</th>
                      <th className="py-2">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {proceso.map((r, i) => {
                      const est = ESTADOS[r.estado as EstadoAsignacion];
                      return (
                        <tr key={i} className="border-b border-gray-50">
                          <td className="py-1.5">{String(r.periodo).slice(0, 7)}</td>
                          <td className="py-1.5">
                            <span className="font-mono text-xs text-gray-500">{r.articulo}</span> {r.productos?.descripcion ?? ""}
                          </td>
                          <td className="py-1.5 text-right">{num(r.cantidad_asignada)}</td>
                          <td className="py-1.5">
                            <span className={`badge ${est?.color ?? ""}`}>{est?.label ?? r.estado}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}
        </>
      )}
    </div>
  );
}
