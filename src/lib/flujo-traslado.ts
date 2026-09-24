import { estadoTrasladoEnSheet } from "@/lib/sheet-traslados";

// Revisa el Sheet por el TRN de un pedido y avanza su estado:
//   traslado_cargado --(TRN en C/D)--> en_transito
//   en_transito       --(link col Y)--> recibido
// Recibe un admin client (Supabase service role) para poder actualizar sin RLS.
export async function revisarUno(
  admin: any,
  periodo: string,
  bodegaId: number
): Promise<{ cambio: string | null; error?: string }> {
  const { data: hdr } = await admin
    .from("pedidos_traslado")
    .select("trn, estado")
    .eq("periodo", periodo)
    .eq("bodega_id", bodegaId)
    .eq("tipo", "abastecer")
    .single();
  if (!hdr?.trn) return { cambio: null, error: "Aún no hay TRN cargado" };

  const est = await estadoTrasladoEnSheet(hdr.trn);
  if (est.error) return { cambio: null, error: est.error };

  const now = new Date().toISOString();
  let estado: string = hdr.estado;
  let cambio: string | null = null;

  async function mover(desde: string, hacia: string, extraAsig: any, extraHdr: any) {
    await admin
      .from("asignaciones")
      .update({ estado: hacia, updated_at: now, ...extraAsig })
      .eq("periodo", periodo)
      .eq("bodega_id", bodegaId)
      .eq("tipo", "abastecer")
      .eq("estado", desde);
    await admin
      .from("pedidos_traslado")
      .update({ estado: hacia, ...extraHdr })
      .eq("periodo", periodo)
      .eq("bodega_id", bodegaId)
      .eq("tipo", "abastecer");
  }

  if (est.despachado && estado === "traslado_cargado") {
    await mover("traslado_cargado", "en_transito", { despachado_at: now }, { despachado_at: now });
    estado = "en_transito";
    cambio = "despachado";
  }

  if (est.entregaUrl && estado === "en_transito") {
    await mover(
      "en_transito",
      "recibido",
      { recibido_at: now },
      { entregado_at: now, prueba_entrega_url: est.entregaUrl }
    );
    cambio = "entregado";
  }

  return { cambio };
}
