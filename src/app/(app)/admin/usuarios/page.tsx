import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { ROLES } from "@/lib/types";
import type { Bodega, Profile } from "@/lib/types";
import { actualizarUsuario } from "./actions";

export const dynamic = "force-dynamic";

export default async function UsuariosPage() {
  await requireRole(["admin"]);
  const admin = createAdminClient();

  const [{ data: usuarios }, { data: bodegas }, { data: vb }] = await Promise.all([
    admin.from("profiles").select("*").order("created_at", { ascending: true }),
    admin.from("bodegas").select("*").order("nombre"),
    admin.from("vendedor_bodegas").select("*"),
  ]);

  const bods = (bodegas ?? []) as Bodega[];
  const externas = bods.filter((b) => b.es_externa);
  const cubrePorUsuario = new Map<string, number[]>();
  (vb ?? []).forEach((r: any) => {
    const arr = cubrePorUsuario.get(r.profile_id) ?? [];
    arr.push(r.bodega_id);
    cubrePorUsuario.set(r.profile_id, arr);
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Usuarios y roles</h1>
        <p className="text-gray-500 text-sm">
          Asigna el rol de cada persona. Para vendedores, marca las bodegas externas que cubre:
          recibirán correo cuando se despache hacia ellas. Para jefes de bodega, elige su bodega.
        </p>
      </div>

      <div className="space-y-4">
        {(usuarios as Profile[])?.map((u) => {
          const cubre = cubrePorUsuario.get(u.id) ?? [];
          return (
            <form key={u.id} action={actualizarUsuario} className="card p-5">
              <input type="hidden" name="id" value={u.id} />
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
                <div>
                  <p className="font-semibold text-gray-800">{u.nombre}</p>
                  <p className="text-sm text-gray-500">{u.email}</p>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="activo" defaultChecked={u.activo} />
                  Activo
                </label>
              </div>

              <div className="grid md:grid-cols-3 gap-4">
                <div>
                  <label className="label">Rol</label>
                  <select name="rol" defaultValue={u.rol} className="input">
                    {ROLES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Zona (vendedor)</label>
                  <input name="zona" defaultValue={u.zona ?? ""} className="input" placeholder="Ej: Palmira - Valle del Cauca" />
                </div>
                <div>
                  <label className="label">Bodega (jefe de bodega)</label>
                  <select name="bodega_id" defaultValue={u.bodega_id ?? ""} className="input">
                    <option value="">— Sin bodega —</option>
                    {bods.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-4">
                <label className="label">Bodegas externas que cubre (vendedor)</label>
                <div className="flex flex-wrap gap-2">
                  {externas.map((b) => (
                    <label
                      key={b.id}
                      className="flex items-center gap-2 text-sm border border-gray-200 rounded-lg px-3 py-1.5"
                    >
                      <input
                        type="checkbox"
                        name="bodegas_cubre"
                        value={b.id}
                        defaultChecked={cubre.includes(b.id)}
                      />
                      {b.nombre}
                    </label>
                  ))}
                </div>
              </div>

              <div className="mt-4 text-right">
                <button className="btn-primary">Guardar</button>
              </div>
            </form>
          );
        })}
      </div>
    </div>
  );
}
