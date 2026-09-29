import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { EstadoAsignacion } from "@/lib/types";
import { kilos } from "@/lib/format";
import { Ayuda } from "@/components/ui";
import PedidoCard, { type Grupo } from "@/components/PedidoCard";

export const dynamic = "force-dynamic";

const ESTADOS_APROBADOS = ["aprobado", "traslado_cargado", "en_transito", "recibido", "liberado"];

export default async function AbastecimientoPage() {
  const profile = await requireProfile();
  const supabase = createClient();

  // Vendedores solo ven sus bodegas
  let bodegasVendedor: number[] | null = null;
  if (profile.rol === "vendedor") {
    const { data } = await supabase.from("vendedor_bodegas").select("bodega_id").eq("profile_id", profile.id);
    bodegasVendedor = (data ?? []).map((r: any) => r.bodega_id);
  }

  const [{ data }, { data: headers }] = await Promise.all([
    supabase
      .from("asignaciones")
      .select(
        "periodo, bodega_id, estado, tipo, cantidad_asignada, cantidad_aprobada, articulo, bodegas(nombre, ciudad), productos(descripcion, galones_por_unidad)"
      )
      .neq("estado", "borrador")
      .order("periodo", { ascending: false }),
    supabase.from("pedidos_traslado").select("*"),
  ]);

  const hdrMap = new Map<string, any>();
  (headers ?? []).forEach((h: any) => hdrMap.set(`${h.periodo}__${h.bodega_id}__${h.tipo}`, h));

  let filas = (data ?? []) as any[];
  if (bodegasVendedor) filas = filas.filter((f) => bodegasVendedor!.includes(f.bodega_id));
  if (profile.rol === "jefe_bodega" && profile.bodega_id)
    filas = filas.filter((f) => f.bodega_id === profile.bodega_id);

  // Agrupar por periodo + bodega + tipo, con sus líneas y kilos
  const mapa = new Map<string, Grupo>();
  for (const f of filas) {
    const tipo = f.tipo === "devolver" ? "devolver" : "abastecer";
    const key = `${f.periodo}__${f.bodega_id}__${tipo}`;
    const usarAprobada = ESTADOS_APROBADOS.includes(f.estado);
    const cantidad = usarAprobada
      ? Number(f.cantidad_aprobada ?? f.cantidad_asignada ?? 0)
      : Number(f.cantidad_asignada ?? 0);
    if (usarAprobada && cantidad <= 0) continue; // líneas no aprobadas se ocultan

    const g =
      mapa.get(key) ??
      (() => {
        const h = hdrMap.get(key);
        return {
          periodo: f.periodo,
          bodega_id: f.bodega_id,
          bodega: f.bodegas?.nombre ?? "",
          ciudad: f.bodegas?.ciudad ?? null,
          estado: f.estado as EstadoAsignacion,
          tipo,
          totalCantidad: 0,
          totalKilos: 0,
          lineas: [],
          trn: h?.trn ?? null,
          traslado_pdf_url: h?.traslado_pdf_url ?? null,
          prueba_entrega_url: h?.prueba_entrega_url ?? null,
          motivo_rechazo: h?.motivo_rechazo ?? null,
          aprobado_total: h?.aprobado_total ?? null,
        } as Grupo;
      })();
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
        <h1 className="text-3xl font-bold text-gray-800">Seguimiento de pedidos</h1>
        <p className="text-gray-500 text-lg mt-1">Aquí ves cada pedido y qué le falta para llegar a la bodega.</p>
      </div>

      <Ayuda titulo="¿Cómo funciona esta pantalla?">
        <p>
          Cada tarjeta es un pedido para una bodega. El color de la etiqueta te dice en qué paso va. Los botones te
          muestran <b>qué hacer ahora</b>. Si un pedido no tiene botón, es porque le toca a otra persona (por ejemplo,
          está esperando que el jefe de bodega apruebe por correo).
        </p>
      </Ayuda>

      {grupos.length === 0 && (
        <div className="card p-10 text-center text-gray-600 text-lg">
          Todavía no hay pedidos. Ve a <b>Planeación</b>, arma las cantidades y dale <b>“Enviar a aprobación”</b>.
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
