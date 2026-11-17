import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { SectionCard, Ayuda } from "@/components/ui";
import { agregarCliente, toggleCliente, eliminarCliente } from "./actions";

export const dynamic = "force-dynamic";

export default async function ClientesExclusivosPage() {
  await requireRole(["admin", "logistica", "planeacion"]);
  const admin = createAdminClient();
  const { data } = await admin
    .from("clientes_exclusivos")
    .select("id, nit, nombre, activo")
    .order("nombre");
  const clientes = (data ?? []) as { id: number; nit: string | null; nombre: string; activo: boolean }[];

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Clientes exclusivos</h1>
        <p className="text-gray-600 mt-1">
          Clientes que reciben cargues consolidados desde Ibagué. Sus pedidos se clasifican como <b>Motivo 3</b> en la
          revisión de despachos.
        </p>
      </div>

      <Ayuda titulo="Para qué sirve">
        Si un cliente está aquí (activo), cuando su pedido salga de Ibagué el sistema lo marca como cliente exclusivo y
        no lo cuenta como despacho evitable.
      </Ayuda>

      <SectionCard titulo="Agregar cliente">
        <form action={agregarCliente} className="flex flex-col sm:flex-row gap-2 items-stretch">
          <input name="nit" className="input sm:w-44" placeholder="NIT (opcional)" />
          <input name="nombre" className="input flex-1" placeholder="Nombre del cliente" required />
          <button className="btn-primary-lg sm:flex-none" type="submit">Agregar</button>
        </form>
      </SectionCard>

      <SectionCard titulo={`Lista (${clientes.length})`}>
        {clientes.length === 0 ? (
          <p className="text-gray-500">Aún no hay clientes exclusivos.</p>
        ) : (
          <div className="overflow-auto max-h-[600px] border border-gray-100 rounded-lg">
            <table className="w-full text-sm">
              <thead className="text-left text-gray-500 border-b sticky top-0 bg-gray-50">
                <tr>
                  <th className="px-3 py-2">NIT</th>
                  <th className="px-3 py-2">Cliente</th>
                  <th className="px-3 py-2">Estado</th>
                  <th className="px-3 py-2 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {clientes.map((c) => (
                  <tr key={c.id} className="border-t border-gray-100">
                    <td className="px-3 py-1.5 whitespace-nowrap">{c.nit ?? "—"}</td>
                    <td className="px-3 py-1.5">{c.nombre}</td>
                    <td className="px-3 py-1.5">
                      <span className={`badge ${c.activo ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>
                        {c.activo ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td className="px-3 py-1.5">
                      <div className="flex gap-2 justify-end">
                        <form action={toggleCliente}>
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="activo" value={String(c.activo)} />
                          <button className="text-xs px-2 py-1 rounded border border-gray-300 text-gray-600 hover:bg-gray-50">
                            {c.activo ? "Desactivar" : "Activar"}
                          </button>
                        </form>
                        <form action={eliminarCliente}>
                          <input type="hidden" name="id" value={c.id} />
                          <button className="text-xs px-2 py-1 rounded border border-rojo/40 text-rojo hover:bg-rojo hover:text-white">
                            Quitar
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
