import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ROLES } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function PerfilPage() {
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

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-bold text-gray-800">Mi perfil</h1>
      <div className="card p-6 space-y-3 text-sm">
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
        <p className="text-xs text-gray-400 pt-2">
          Para cambiar tu rol o tus asignaciones, contacta a un administrador.
        </p>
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
