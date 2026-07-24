import { createClient } from "@/lib/supabase/server";
import type { Bodega } from "@/lib/types";
import { SectionCard, Kpi } from "@/components/ui";
import BodegaSelector from "@/components/BodegaSelector";
import { num, money } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function DevolverPage({ searchParams }: { searchParams: { bodega?: string } }) {
  const supabase = createClient();

  const { data: bodegasData } = await supabase
    .from("bodegas")
    .select("*")
    .eq("es_externa", true)
    .order("nombre");
  const bodegas = [{ id: 0, nombre: "Todas las bodegas externas" } as any, ...((bodegasData ?? []) as Bodega[])];
  const bodegaId = searchParams.bodega ? Number(searchParams.bodega) : 0;

  const { data, error } = await supabase.rpc("rpc_devolver", {
    p_meses: 8,
    p_bodega: bodegaId || null,
  });
  const filas = (data ?? []) as any[];

  const valorTotal = filas.reduce((a, r) => a + Number(r.valor ?? 0), 0);
  const unidades = filas.reduce((a, r) => a + Number(r.cantidad_inventario ?? 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <p className="text-sm text-gray-500 max-w-2xl">
          Productos con inventario en bodegas externas que <b>no han tenido rotación</b> (ni ventas ni despachos)
          en los últimos 8 meses. Candidatos a devolver a la bodega principal para recuperar su valor.
        </p>
        <BodegaSelector bodegas={bodegas as any} basePath="/planeacion/devolver" label="Bodega" />
      </div>

      {error ? (
        <SectionCard titulo="Pendiente de migración">
          <p className="text-sm text-gray-600">
            Falta ejecutar <code>2026-07_retail.sql</code> y recargar las ventas.
          </p>
        </SectionCard>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <Kpi titulo="Productos sin rotación" valor={num(filas.length)} color="text-red-600" />
            <Kpi titulo="Unidades a devolver" valor={num(unidades)} />
            <Kpi titulo="Valor a recuperar" valor={money(valorTotal)} color="text-amber-600" />
          </div>

          <SectionCard titulo="Productos a devolver">
            {filas.length === 0 ? (
              <p className="text-sm text-gray-500">
                No hay productos sin rotación con inventario en esta selección. 🎉
              </p>
            ) : (
              <div className="overflow-auto max-h-[600px]">
                <table className="w-full text-sm">
                  <thead className="text-left text-gray-500 border-b sticky top-0 bg-white">
                    <tr>
                      <th className="py-2 px-2">SKU</th>
                      <th className="py-2 px-2">Producto</th>
                      <th className="py-2 px-2">Bodega</th>
                      <th className="py-2 px-2 text-right">Inventario</th>
                      <th className="py-2 px-2 text-right">Galones</th>
                      <th className="py-2 px-2 text-right">Valor</th>
                      <th className="py-2 px-2">Última venta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filas.map((r, i) => (
                      <tr key={`${r.bodega_id}-${r.articulo}-${i}`} className="border-b border-gray-50 hover:bg-gray-50">
                        <td className="py-1.5 px-2 font-mono text-xs">{r.articulo}</td>
                        <td className="py-1.5 px-2">{r.descripcion}</td>
                        <td className="py-1.5 px-2">{r.bodega}</td>
                        <td className="py-1.5 px-2 text-right">{num(r.cantidad_inventario)}</td>
                        <td className="py-1.5 px-2 text-right">{num(r.galones)}</td>
                        <td className="py-1.5 px-2 text-right">{money(r.valor)}</td>
                        <td className="py-1.5 px-2 text-gray-500">
                          {r.ultima_venta ? String(r.ultima_venta).slice(0, 7) : "Sin registro"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </>
      )}
    </div>
  );
}
