import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ROLES } from "@/lib/types";
import { cambiarMiPassword } from "./actions";

export const dynamic = "force-dynamic";

export default async function PerfilPage({
  searchParams,
}: {
  searchParams: { ok?: string; err?: string };
}) {
  const profile = await requireProfile();
  const supabase = createClient();

  let bodegaNombre = "—";
  if (profile.bodega_id) {
    const { data } = await supabase.from("bodegas").select("nombre").eq("id", profile.bodega_id).single();
    bodegaNombre = data?.nombre ?? "—";
  }
  const { data: cubre } = await supabase
    .from("vendedor_bodegas")
    .select("bodegas(nombre)")
    .eq("profile_id", profile.id);

  const rolLabel = ROLES.find((r) => r.value === profile.rol)?.label ?? profile.rol;

  const errMsg =
    searchParams.err === "corta"
      ? "La contraseña debe tener al menos 6 caracteres."
      : searchParams.err === "nocoincide"
      ? "Las dos contraseñas no son iguales. Escríbelas otra vez."
      : searchParams.err
      ? "No se pudo cambiar la contraseña. Intenta de nuevo."
      : null;

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-3xl font-bold text-gray-800">Mi perfil</h1>
      <div className="card p-6 space-y-3 text-base">
        <Row k="Nombre" v={profile.nombre ?? "—"} />
        <Row k="Correo" v={profile.email ?? "—"} />
        <Row k="Rol" v={rolLabel} />
        <Row k="Zona" v={profile.zona ?? "—"} />
        <Row k="Bodega asignada" v={bodegaNombre} />
        {profile.rol === "vendedor" && (
          <Row
            k="Bodegas que cubre"
            v={
              (cubre ?? []).map((c: any) => c.bodegas?.nombre).filter(Boolean).join(", ") || "—"
            }
          />
        )}
        <p className="text-sm text-gray-400 pt-2">
          Para cambiar tu rol o tus asignaciones, contacta a un administrador.
        </p>
      </div>

      {/* Cambiar mi contraseña */}
      <div className="card p-6">
        <h2 className="text-xl font-bold text-gray-800">Cambiar mi contraseña</h2>
        <p className="text-base text-gray-500 mt-1">
          Escribe tu nueva contraseña dos veces y presiona “Guardar contraseña”.
        </p>

        {searchParams.ok && (
          <div className="mt-4 rounded-xl border-2 border-green-200 bg-green-50 text-green-800 text-base font-semibold p-3">
            ✓ Tu contraseña se cambió correctamente.
          </div>
        )}
        {errMsg && (
          <div className="mt-4 rounded-xl border-2 border-red-200 bg-red-50 text-red-700 text-base font-semibold p-3">
            {errMsg}
          </div>
        )}

        <form action={cambiarMiPassword} className="mt-4 space-y-4">
          <div>
            <label className="label">Nueva contraseña</label>
            <input name="password" type="password" className="input" minLength={6} required placeholder="Al menos 6 caracteres" />
          </div>
          <div>
            <label className="label">Repite la nueva contraseña</label>
            <input name="password2" type="password" className="input" minLength={6} required placeholder="Escríbela otra vez" />
          </div>
          <button className="btn-primary w-full sm:w-auto">Guardar contraseña</button>
        </form>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between border-b border-gray-100 pb-2">
      <span className="text-gray-500">{k}</span>
      <span className="font-medium text-gray-800">{v}</span>
    </div>
  );
}
