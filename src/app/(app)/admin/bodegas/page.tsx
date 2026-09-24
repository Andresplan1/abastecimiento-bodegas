import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SectionCard } from "@/components/ui";
import { actualizarJefeBodega } from "./actions";

export const dynamic = "force-dynamic";

export default async function AdminBodegasPage() {
  await requireRole(["admin"]);
  const supabase = createClient();
  const { data } = await supabase
    .from("bodegas")
    .select("id, nombre, ciudad, operador, jefe_nombre, jefe_email")
    .eq("es_externa", true)
    .order("nombre");
  const bodegas = (data ?? []) as any[];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Bodegas y jefes</h1>
        <p className="text-gray-500 text-sm max-w-2xl">
          Configura el correo del jefe de cada bodega externa. A ese correo llega la solicitud de aprobación del envío.
          Las bodegas <b>OL&amp;T</b> reciben el correo solo como información (no requieren aprobación); las bodegas
          <b> Equitel</b> deben aprobar.
        </p>
      </div>

      <SectionCard titulo="Bodegas externas">
        <div className="space-y-3">
          {bodegas.map((b) => {
            const olt = (b.operador ?? "").toUpperCase().includes("OL&T") || (b.operador ?? "").toUpperCase().includes("OLT");
            return (
              <form
                key={b.id}
                action={actualizarJefeBodega}
                className="flex flex-col md:flex-row md:items-end gap-3 border-b border-gray-100 pb-3"
              >
                <input type="hidden" name="id" value={b.id} />
                <div className="md:w-56">
                  <p className="font-semibold text-gray-800">{b.nombre}</p>
                  <p className="text-xs text-gray-500">
                    {b.ciudad} ·{" "}
                    <span className={olt ? "text-emerald-700" : "text-amber-700"}>
                      {olt ? "OL&T (informativo)" : "Equitel (aprueba)"}
                    </span>
                  </p>
                </div>
                <div className="flex-1">
                  <label className="text-xs text-gray-500">Nombre del jefe</label>
                  <input
                    name="jefe_nombre"
                    defaultValue={b.jefe_nombre ?? ""}
                    placeholder="Nombre"
                    className="w-full text-sm border border-gray-300 rounded-md px-3 py-2"
                  />
                </div>
                <div className="flex-1">
                  <label className="text-xs text-gray-500">Correo del jefe</label>
                  <input
                    name="jefe_email"
                    type="email"
                    defaultValue={b.jefe_email ?? ""}
                    placeholder="correo@ejemplo.com"
                    className="w-full text-sm border border-gray-300 rounded-md px-3 py-2"
                  />
                </div>
                <button className="btn-primary text-sm">Guardar</button>
              </form>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
}
