import { createClient } from "@/lib/supabase/server";
import { SectionCard, Kpi } from "@/components/ui";
import { ESTADOS } from "@/lib/types";
import type { EstadoAsignacion } from "@/lib/types";
import { num, nf1, kilos } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function TrasladosPage() {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("asignaciones")
    .select(
      "id, periodo, articulo, cantidad_asignada, cantidad_recibida, estado, bodega_id, bodegas(nombre), productos(descripcion, galones_por_unidad)"
    )
    .eq("tipo", "abastecer")
    .order("periodo", { ascending: false })
    .order("bodega_id");

  const filas = ((data ?? []) as any[]).map((r) => ({
    ...r,
    bodega: r.bodegas?.nombre ?? "",
    descripcion: r.productos?.descripcion ?? "",
    gpu: Number(r.productos?.galones_por_unidad ?? 0),
    kg: kilos(Number(r.cantidad_asignada), Number(r.productos?.galones_por_unidad ?? 0)),
  }));

  // Totales de kilos por estado (para KPIs)
  const porEstado: Record<string, number> = {};
  filas.forEach((f) => (porEstado[f.estado] = (porEstado[f.estado] ?? 0) + f.kg));
  const enProceso = filas
    .filter((f) => ["asignado", "en_transito"].includes(f.estado))
    .reduce((a, f) => a + f.kg, 0);
  const liberado = porEstado["liberado"] ?? 0;
  const totalKg = filas.reduce((a, f) => a + f.kg, 0);

  return (
    <div className="space-y-5">
      <p className="text-sm text-gray-500 max-w-2xl">
        Seguimiento de todo lo que se envía a trasladar a las bodegas satélite: SKU, cantidades, kilos y estado
        (asignado → despachado → recibido → liberado).
      </p>

      {error ? (
        <SectionCard titulo="Sin traslados">
          <p className="text-sm text-gray-600">
            Aún no hay asignaciones registradas, o falta ejecutar la migración en Supabase.
          </p>
        </SectionCard>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Kpi titulo="Líneas de traslado" valor={num(filas.length)} />
            <Kpi titulo="Kg en proceso" valor={nf1.format(enProceso)} color="text-amber-600" sub="asignado + en tránsito" />
            <Kpi titulo="Kg liberados" valor={nf1.format(liberado)} color="text-green-600" />
            <Kpi titulo="Kg totales" valor={nf1.format(totalKg)} />
          </div>

          <SectionCard titulo="Detalle de traslados">
            {filas.length === 0 ? (
              <p className="text-sm text-gray-500">
                Aún no hay traslados. Asigna cantidades en la pestaña “Abastecimiento” y envíalas a logística.
              </p>
            ) : (
              <div className="overflow-auto max-h-[600px]">
                <table className="w-full text-sm">
                  <thead className="text-left text-gray-500 border-b sticky top-0 bg-white">
                    <tr>
                      <th className="py-2 px-2">Bodega</th>
                      <th className="py-2 px-2">Periodo</th>
                      <th className="py-2 px-2">Producto</th>
                      <th className="py-2 px-2 text-right">Cantidad</th>
                      <th className="py-2 px-2 text-right">Kilos</th>
                      <th className="py-2 px-2">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filas.map((f) => {
                      const est = ESTADOS[f.estado as EstadoAsignacion];
                      return (
                        <tr key={f.id} className="border-b border-gray-50 hover:bg-gray-50">
                          <td className="py-1.5 px-2">{f.bodega}</td>
                          <td className="py-1.5 px-2">{String(f.periodo).slice(0, 7)}</td>
                          <td className="py-1.5 px-2">
                            <span className="font-mono text-xs text-gray-500">{f.articulo}</span>
                            <br />
                            <span className="text-gray-800">{f.descripcion}</span>
                          </td>
                          <td className="py-1.5 px-2 text-right">{num(f.cantidad_asignada)}</td>
                          <td className="py-1.5 px-2 text-right font-medium">
                            {f.kg > 0 ? nf1.format(f.kg) : "—"}
                          </td>
                          <td className="py-1.5 px-2">
                            <span className={`badge ${est?.color ?? ""}`}>{est?.label ?? f.estado}</span>
                          </td>
                        </tr>
                      );
                    })}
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
