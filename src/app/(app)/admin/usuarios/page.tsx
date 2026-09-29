import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { ROLES } from "@/lib/types";
import type { Bodega, Profile } from "@/lib/types";
import { actualizarUsuario } from "./actions";
import UsuarioAcciones from "@/components/UsuarioAcciones";

export const dynamic = "force-dynamic";

export default async function UsuariosPage() {
  const me = await requireRole(["admin"]);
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
        <h1 className="text-3xl font-bold text-gray-800">Usuarios</h1>
        <p className="text-gray-500 text-lg mt-1">
          Aquí defines qué puede hacer cada persona, restableces contraseñas y eliminas usuarios.
        </p>
      </div>

      <div className="space-y-5">
        {(usuarios as Profile[])?.map((u) => {
          const cubre = cubrePorUsuario.get(u.id) ?? [];
          return (
            <div key={u.id} className="card p-5 md:p-6">
              <form action={actualizarUsuario} className="space-y-4">
                <input type="hidden" name="id" value={u.id} />
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-xl text-gray-800">{u.nombre}</p>
                    <p className="text-base text-gray-500">{u.email}</p>
                  </div>
                  <label className="flex items-center gap-2 text-base font-medium">
                    <input type="checkbox" name="activo" defaultChecked={u.activo} className="w-5 h-5" />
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

                <div>
                  <label className="label">Bodegas externas que cubre (vendedor)</label>
                  <div className="flex flex-wrap gap-2">
                    {externas.map((b) => (
                      <label
                        key={b.id}
                        className="flex items-center gap-2 text-base border-2 border-gray-200 rounded-xl px-3 py-2"
                      >
                        <input
                          type="checkbox"
                          name="bodegas_cubre"
                          value={b.id}
                          defaultChecked={cubre.includes(b.id)}
                          className="w-5 h-5"
                        />
                        {b.nombre}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="text-right">
                  <button className="btn-primary">Guardar cambios</button>
                </div>
              </form>

              <UsuarioAcciones userId={u.id} nombre={u.nombre ?? u.email ?? "usuario"} canDelete={u.id !== me.id} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
