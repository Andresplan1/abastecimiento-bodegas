import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { SectionCard, Ayuda } from "@/components/ui";
import { num } from "@/lib/format";
import { resolverSolicitud } from "@/app/(app)/solicitudes/actions";

export const dynamic = "force-dynamic";

export default async function BandejaSolicitudes() {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("solicitudes_comercial")
    .select("id, bodega_id, articulo, cantidad, motivo, periodo, estado, creado_at, bodegas(nombre), profiles(nombre)")
    .order("creado_at", { ascending: false })
    .limit(300);

  if (error) {
    return (
      <SectionCard titulo="Pendiente de migración">
        <p className="text-sm text-gray-600">
          Ejecuta la migración <code>2026-11_solicitudes_comercial.sql</code> en Supabase para habilitar esta bandeja.
        </p>
      </SectionCard>
    );
  }

  const filas = (data ?? []) as any[];
  // Descripciones de producto (no hay FK, se traen aparte).
  const articulos = Array.from(new Set(filas.map((s) => s.articulo)));
  const descProd = new Map<string, string>();
  if (articulos.length) {
    const { data: prod } = await supabase.from("productos").select("articulo, descripcion").in("articulo", articulos);
    (prod ?? []).forEach((p: any) => descProd.set(p.articulo, p.descripcion ?? ""));
  }

  const pendientes = filas.filter((s) => s.estado === "pendiente");
  const resueltas = filas.filter((s) => s.estado !== "pendiente");

  const Tabla = ({ rows, conAcciones }: { rows: any[]; conAcciones: boolean }) => (
    <div className="overflow-auto border border-gray-100 rounded-lg">
      <table className="w-full text-sm">
        <thead className="text-left text-gray-500 border-b sticky top-0 bg-gray-50">
          <tr>
            <th className="px-3 py-2">Fecha</th>
            <th className="px-3 py-2">Comercial</th>
            <th className="px-3 py-2">Bodega</th>
            <th className="px-3 py-2">Producto</th>
            <th className="px-3 py-2 text-right">Cantidad</th>
            <th className="px-3 py-2">Motivo</th>
            {conAcciones ? <th className="px-3 py-2"></th> : <th className="px-3 py-2">Estado</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.id} className="border-t border-gray-100">
              <td className="px-3 py-1.5 whitespace-nowrap">{String(s.creado_at).slice(0, 10)}</td>
              <td className="px-3 py-1.5">{s.profiles?.nombre ?? "—"}</td>
              <td className="px-3 py-1.5">{s.bodegas?.nombre ?? s.bodega_id}</td>
              <td className="px-3 py-1.5">
                <span className="codigo">{s.articulo}</span>
                <br />
                <span className="text-gray-700">{descProd.get(s.articulo)}</span>
              </td>
              <td className="px-3 py-1.5 text-right tnum font-semibold">{num(s.cantidad)}</td>
              <td className="px-3 py-1.5 max-w-[26ch]">{s.motivo}</td>
              {conAcciones ? (
                <td className="px-3 py-1.5">
                  <div className="flex items-center gap-2 justify-end whitespace-nowrap">
                    <Link href={`/planeacion?bodega=${s.bodega_id}`} className="text-sm text-brand underline">
                      Planear
                    </Link>
                    <form action={resolverSolicitud}>
                      <input type="hidden" name="id" value={s.id} />
                      <input type="hidden" name="estado" value="incluida" />
                      <button className="text-sm font-semibold text-green-700 underline">Incluida</button>
                    </form>
                    <form action={resolverSolicitud}>
                      <input type="hidden" name="id" value={s.id} />
                      <input type="hidden" name="estado" value="rechazada" />
                      <button className="text-sm text-gray-500 underline hover:text-rojo">Rechazar</button>
                    </form>
                  </div>
                </td>
              ) : (
                <td className="px-3 py-1.5">
                  <span
                    className={`badge ${
                      s.estado === "incluida" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                    }`}
                  >
                    {s.estado === "incluida" ? "Incluida" : "Rechazada"}
                  </span>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Solicitudes de comerciales</h1>
        <p className="page-desc">
          Productos que los comerciales piden para una bodega por negociaciones puntuales. Inclúyelos en el
          abastecimiento de la bodega indicada.
        </p>
      </div>

      <Ayuda titulo="Qué hacer">
        <p>
          Entra a <b>Planear</b> la bodega indicada: el producto solicitado ya aparece en la tabla con la cantidad
          prellenada. Cuando lo envíes, marca la solicitud como <b>Incluida</b>.
        </p>
      </Ayuda>

      <SectionCard titulo={`Pendientes (${pendientes.length})`} destacado>
        {pendientes.length === 0 ? (
          <p className="text-sm text-gray-500">No hay solicitudes pendientes.</p>
        ) : (
          <Tabla rows={pendientes} conAcciones />
        )}
      </SectionCard>

      {resueltas.length > 0 && (
        <SectionCard titulo="Historial">
          <Tabla rows={resueltas} conAcciones={false} />
        </SectionCard>
      )}
    </div>
  );
}
