import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import type { Bodega } from "@/lib/types";
import { Kpi, SectionCard } from "@/components/ui";
import { BarrasBodegas } from "@/components/charts";
import DashFiltros from "@/components/DashFiltros";
import MotivoForm from "@/components/MotivoForm";
import { eliminarMotivo } from "./actions";
import { num, nf1 } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function MotivosPage({
  searchParams,
}: {
  searchParams: { bodega?: string; anio?: string; mes?: string };
}) {
  const profile = await requireProfile();
  const supabase = createClient();

  const { data: bodegasData } = await supabase
    .from("bodegas")
    .select("*")
    .eq("es_externa", true)
    .order("nombre");
  const bodegas = (bodegasData ?? []) as Bodega[];
  const bodegaId = Number(searchParams.bodega) || null;

  const anio = searchParams.anio ? Number(searchParams.anio) : null;
  const mes = searchParams.mes ? Number(searchParams.mes) : null;
  let desde: string | null = null;
  let hasta: string | null = null;
  if (anio) {
    if (mes) {
      const mm = String(mes).padStart(2, "0");
      const ultimo = new Date(anio, mes, 0).getDate();
      desde = `${anio}-${mm}-01`;
      hasta = `${anio}-${mm}-${String(ultimo).padStart(2, "0")}`;
    } else {
      desde = `${anio}-01-01`;
      hasta = `${anio}-12-31`;
    }
  }
  const anioActual = new Date().getFullYear();
  const anios = [anioActual, anioActual - 1];

  let lista = supabase
    .from("motivos_no_despacho")
    .select("id, fecha, ciudad_entrega, cliente, motivo, detalle, kilos, bodega_id, bodegas(nombre)")
    .order("fecha", { ascending: false })
    .limit(500);
  if (bodegaId) lista = lista.eq("bodega_id", bodegaId);
  if (desde) lista = lista.gte("fecha", desde);
  if (hasta) lista = lista.lte("fecha", hasta);

  const [resumen, registros] = await Promise.all([
    supabase.rpc("rpc_motivos_resumen", { p_bodega: bodegaId, p_desde: desde, p_hasta: hasta }),
    lista,
  ]);

  if (resumen.error) {
    return (
      <SectionCard titulo="Pendiente de migración">
        <p className="text-sm text-gray-600">
          Ejecuta <code>2026-08_motivos.sql</code> en Supabase para habilitar este módulo.
        </p>
      </SectionCard>
    );
  }

  const rows = (registros.data ?? []) as any[];
  const res = (resumen.data ?? []) as any[];
  const totalReg = res.reduce((a, r) => a + Number(r.n), 0);
  const kilosTot = res.reduce((a, r) => a + Number(r.kilos), 0);
  const principal = res[0];
  const puedeRegistrar = ["planeacion", "logistica", "admin"].includes(profile.rol);
  const puedeBorrar = ["planeacion", "admin"].includes(profile.rol);
  const barras = res.map((r) => ({ nombre: r.motivo, valor: Number(r.n) }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <p className="text-sm text-gray-500 max-w-2xl">
          Motivos por los que <b>no</b> se despachó desde la bodega externa hacia la zona requerida. Mientras se
          define la fuente automática, se registra manualmente. Motivos frecuentes: clientes que sí o sí salen de
          Ibagué, y pedidos donde la bodega externa no tiene todo el producto.
        </p>
        <DashFiltros bodegas={bodegas} anios={anios} />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <Kpi titulo="Casos registrados" valor={num(totalReg)} />
        <Kpi titulo="Motivo más frecuente" valor={principal ? `${num(principal.n)}` : "—"} sub={principal?.motivo ?? ""} color="text-rojo" />
        <Kpi titulo="Kilos afectados" valor={nf1.format(kilosTot)} />
      </div>

      {puedeRegistrar && (
        <SectionCard titulo="Registrar un nuevo motivo">
          <MotivoForm bodegas={bodegas} />
        </SectionCard>
      )}

      <SectionCard titulo="Casos por motivo" desc="Número de casos registrados por cada motivo de no despacho.">
        {barras.length === 0 ? (
          <p className="text-sm text-gray-500">Aún no hay motivos registrados.</p>
        ) : (
          <BarrasBodegas data={barras} color="#D40024" />
        )}
      </SectionCard>

      <SectionCard titulo="Detalle de casos">
        {rows.length === 0 ? (
          <p className="text-sm text-gray-500">Sin registros para el filtro seleccionado.</p>
        ) : (
          <div className="overflow-auto max-h-[520px]">
            <table className="w-full text-sm">
              <thead className="text-left text-gray-500 border-b sticky top-0 bg-white">
                <tr>
                  <th className="py-2 px-2">Fecha</th>
                  <th className="py-2 px-2">Bodega</th>
                  <th className="py-2 px-2">Ciudad/zona</th>
                  <th className="py-2 px-2">Cliente</th>
                  <th className="py-2 px-2">Motivo</th>
                  <th className="py-2 px-2">Detalle</th>
                  <th className="py-2 px-2 text-right">Kilos</th>
                  {puedeBorrar && <th className="py-2 px-2"></th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="py-1.5 px-2">{String(r.fecha).slice(0, 10)}</td>
                    <td className="py-1.5 px-2">{r.bodegas?.nombre ?? "—"}</td>
                    <td className="py-1.5 px-2">{r.ciudad_entrega ?? "—"}</td>
                    <td className="py-1.5 px-2">{r.cliente ?? "—"}</td>
                    <td className="py-1.5 px-2">
                      <span className="badge bg-rojo/10 text-rojo">{r.motivo}</span>
                    </td>
                    <td className="py-1.5 px-2 text-gray-600 max-w-[220px]">{r.detalle ?? ""}</td>
                    <td className="py-1.5 px-2 text-right">{r.kilos != null ? nf1.format(Number(r.kilos)) : "—"}</td>
                    {puedeBorrar && (
                      <td className="py-1.5 px-2 text-right">
                        <form action={eliminarMotivo}>
                          <input type="hidden" name="id" value={r.id} />
                          <button className="text-xs text-red-500 hover:underline">Eliminar</button>
                        </form>
                      </td>
                    )}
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
