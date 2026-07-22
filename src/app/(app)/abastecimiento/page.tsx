import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ESTADOS } from "@/lib/types";
import type { EstadoAsignacion } from "@/lib/types";
import { num } from "@/lib/format";
import { marcarDespachado, confirmarRecepcion, liberar } from "./actions";

export const dynamic = "force-dynamic";

interface Grupo {
  periodo: string;
  bodega_id: number;
  bodega: string;
  ciudad: string | null;
  estado: EstadoAsignacion;
  lineas: number;
  totalCantidad: number;
}

export default async function AbastecimientoPage() {
  const profile = await requireProfile();
  const supabase = createClient();

  // Vendedores solo ven sus bodegas
  let bodegasVendedor: number[] | null = null;
  if (profile.rol === "vendedor") {
    const { data } = await supabase.from("vendedor_bodegas").select("bodega_id").eq("profile_id", profile.id);
    bodegasVendedor = (data ?? []).map((r: any) => r.bodega_id);
  }

  let query = supabase
    .from("asignaciones")
    .select("periodo, bodega_id, estado, cantidad_asignada, bodegas(nombre, ciudad)")
    .neq("estado", "borrador")
    .order("periodo", { ascending: false });

  const { data } = await query;
  let filas = (data ?? []) as any[];
  if (bodegasVendedor) filas = filas.filter((f) => bodegasVendedor!.includes(f.bodega_id));
  if (profile.rol === "jefe_bodega" && profile.bodega_id)
    filas = filas.filter((f) => f.bodega_id === profile.bodega_id);

  // Agrupar por periodo + bodega
  const mapa = new Map<string, Grupo>();
  for (const f of filas) {
    const key = `${f.periodo}__${f.bodega_id}`;
    const g = mapa.get(key) ?? {
      periodo: f.periodo,
      bodega_id: f.bodega_id,
      bodega: f.bodegas?.nombre ?? "",
      ciudad: f.bodegas?.ciudad ?? null,
      estado: f.estado,
      lineas: 0,
      totalCantidad: 0,
    };
    g.lineas += 1;
    g.totalCantidad += Number(f.cantidad_asignada ?? 0);
    mapa.set(key, g);
  }
  const grupos = Array.from(mapa.values());

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Flujo de abastecimiento</h1>
        <p className="text-gray-500 text-sm">
          Seguimiento: planeación asigna → logística despacha → jefe de bodega confirma y libera.
        </p>
      </div>

      {grupos.length === 0 && (
        <div className="card p-8 text-center text-gray-500 text-sm">
          Aún no hay abastecimientos enviados. Planeación debe asignar cantidades y enviarlas a logística.
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {grupos.map((g) => {
          const est = ESTADOS[g.estado];
          return (
            <div key={g.periodo + g.bodega_id} className="card p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-semibold text-gray-800">{g.bodega}</p>
                  <p className="text-xs text-gray-500">
                    {g.ciudad} · Periodo {g.periodo.slice(0, 7)}
                  </p>
                </div>
                <span className={`badge ${est.color}`}>{est.label}</span>
              </div>

              <div className="flex gap-6 mt-4 text-sm">
                <div>
                  <p className="text-gray-400 text-xs">Productos</p>
                  <p className="font-medium">{g.lineas}</p>
                </div>
                <div>
                  <p className="text-gray-400 text-xs">Cantidad total</p>
                  <p className="font-medium">{num(g.totalCantidad)}</p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {(profile.rol === "logistica" || profile.rol === "admin") && g.estado === "asignado" && (
                  <form action={marcarDespachado}>
                    <input type="hidden" name="periodo" value={g.periodo} />
                    <input type="hidden" name="bodega_id" value={g.bodega_id} />
                    <button className="btn-primary text-xs">Marcar despachado</button>
                  </form>
                )}
                {(profile.rol === "jefe_bodega" || profile.rol === "admin") && g.estado === "en_transito" && (
                  <form action={confirmarRecepcion}>
                    <input type="hidden" name="periodo" value={g.periodo} />
                    <input type="hidden" name="bodega_id" value={g.bodega_id} />
                    <button className="btn-primary text-xs">Confirmar recepción</button>
                  </form>
                )}
                {(profile.rol === "jefe_bodega" || profile.rol === "admin") && g.estado === "recibido" && (
                  <form action={liberar}>
                    <input type="hidden" name="periodo" value={g.periodo} />
                    <input type="hidden" name="bodega_id" value={g.bodega_id} />
                    <button className="btn-primary text-xs">Liberar producto</button>
                  </form>
                )}
                {g.estado === "liberado" && (
                  <span className="text-xs text-green-600">✓ Producto disponible en bodega</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
