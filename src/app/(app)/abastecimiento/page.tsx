import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { EstadoAsignacion } from "@/lib/types";
import { kilos } from "@/lib/format";
import PedidoCard, { type Grupo } from "@/components/PedidoCard";

export const dynamic = "force-dynamic";

export default async function AbastecimientoPage() {
  const profile = await requireProfile();
  const supabase = createClient();

  // Vendedores solo ven sus bodegas
  let bodegasVendedor: number[] | null = null;
  if (profile.rol === "vendedor") {
    const { data } = await supabase.from("vendedor_bodegas").select("bodega_id").eq("profile_id", profile.id);
    bodegasVendedor = (data ?? []).map((r: any) => r.bodega_id);
  }

  const { data } = await supabase
    .from("asignaciones")
    .select(
      "periodo, bodega_id, estado, tipo, cantidad_asignada, articulo, bodegas(nombre, ciudad), productos(descripcion, galones_por_unidad)"
    )
    .neq("estado", "borrador")
    .order("periodo", { ascending: false });

  let filas = (data ?? []) as any[];
  if (bodegasVendedor) filas = filas.filter((f) => bodegasVendedor!.includes(f.bodega_id));
  if (profile.rol === "jefe_bodega" && profile.bodega_id)
    filas = filas.filter((f) => f.bodega_id === profile.bodega_id);

  // Agrupar por periodo + bodega, con sus líneas y kilos
  const mapa = new Map<string, Grupo>();
  for (const f of filas) {
    const tipo = f.tipo === "devolver" ? "devolver" : "abastecer";
    const key = `${f.periodo}__${f.bodega_id}__${tipo}`;
    const g =
      mapa.get(key) ??
      ({
        periodo: f.periodo,
        bodega_id: f.bodega_id,
        bodega: f.bodegas?.nombre ?? "",
        ciudad: f.bodegas?.ciudad ?? null,
        estado: f.estado as EstadoAsignacion,
        tipo,
        totalCantidad: 0,
        totalKilos: 0,
        lineas: [],
      } as Grupo);
    const cantidad = Number(f.cantidad_asignada ?? 0);
    const kg = kilos(cantidad, Number(f.productos?.galones_por_unidad ?? 0));
    g.lineas.push({
      articulo: f.articulo,
      descripcion: f.productos?.descripcion ?? null,
      cantidad,
      kg,
    });
    g.totalCantidad += cantidad;
    g.totalKilos += kg;
    mapa.set(key, g);
  }
  const grupos = Array.from(mapa.values());

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Flujo de abastecimiento</h1>
        <p className="text-gray-500 text-sm">
          Seguimiento: planeación asigna → logística despacha → jefe de bodega confirma y libera. Abre cada pedido
          para ver el listado de productos y kilos.
        </p>
      </div>

      {grupos.length === 0 && (
        <div className="card p-8 text-center text-gray-500 text-sm">
          Aún no hay abastecimientos enviados. Planeación debe asignar cantidades y enviarlas a logística.
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {grupos.map((g) => (
          <PedidoCard
            key={g.periodo + g.bodega_id + g.tipo}
            g={g}
            rol={profile.rol}
            perfilBodegaId={profile.bodega_id}
          />
        ))}
      </div>
    </div>
  );
}
