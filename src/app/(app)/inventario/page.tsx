import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Bodega } from "@/lib/types";
import { Kpi, SectionCard, Ayuda } from "@/components/ui";
import InventarioTabla from "@/components/InventarioTabla";
import SyncInventarioBtn from "@/components/SyncInventarioBtn";
import Link from "next/link";
import { num, money } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function InventarioPage({
  searchParams,
}: {
  searchParams: { bodega?: string; retail?: string };
}) {
  const profile = await requireProfile();
  const supabase = createClient();
  // El rol comercial (vendedor) no ve costos, solo cantidades.
  const esComercial = profile.rol === "vendedor";
  // RETAIL activo por defecto (igual que Planeación), para que el consumo concuerde.
  const soloRetail = searchParams.retail !== "0";

  const { data: bodegasData } = await supabase.from("bodegas").select("*").order("nombre");
  const bodegas = (bodegasData ?? []) as Bodega[];
  const bodegaId = Number(searchParams.bodega) || bodegas[0]?.id;

  // Mismo consumo que Planeación (rpc_consumo_articulo), para que los días concuerden.
  const { data: filasData } = await supabase.rpc("rpc_inventario_dias", {
    p_bodega: bodegaId,
    p_solo_retail: soloRetail,
  });
  const filas = (filasData ?? []) as any[];
  const qsRetail = soloRetail ? "" : "&retail=0";

  const { data: fechaData } = await supabase
    .from("inventario")
    .select("fecha_snapshot")
    .order("fecha_snapshot", { ascending: false })
    .limit(1);
  const fecha = fechaData?.[0]?.fecha_snapshot ?? new Date().toISOString().slice(0, 10);

  let valorTotal = 0;
  if (!esComercial) {
    const { data: costoData } = await supabase
      .from("inventario")
      .select("costo_total")
      .eq("bodega_id", bodegaId)
      .eq("fecha_snapshot", fecha);
    valorTotal = (costoData ?? []).reduce((a: number, r: any) => a + Number(r.costo_total ?? 0), 0);
  }

  const bajoStock = filas.filter((f) => f.dias_inventario !== null && f.dias_inventario < 15).length;

  const { data: syncData } = await supabase
    .from("sync_log")
    .select("archivo, fecha_snapshot, exito, error, created_at")
    .eq("fuente", "drive")
    .order("created_at", { ascending: false })
    .limit(1);
  const ultSync = syncData?.[0] as any;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Inventario</h1>
        <p className="page-desc">
          Cuánto producto hay en cada bodega hoy, y cuántos días dura. Solo para consultar.
        </p>
        <p className="text-gray-400 text-base mt-0.5">
          Datos al {fecha}.
          {ultSync?.exito && (
            <span className="text-green-600"> Actualizado ({new Date(ultSync.created_at).toLocaleString("es-CO")}).</span>
          )}
          {ultSync && !ultSync.exito && (
            <span className="text-red-600"> La última actualización falló: {ultSync.error}</span>
          )}
        </p>
        {profile.rol === "admin" && (
          <div className="mt-3">
            <SyncInventarioBtn />
          </div>
        )}
      </div>

      <Ayuda titulo="Cómo leer esta pantalla">
        <p>
          Elige una bodega con los botones de abajo. La columna <b>“Días”</b> dice cuánto dura el inventario:
          si es <b className="text-red-600">menos de 15 días</b>, se está acabando y conviene enviar más.
        </p>
      </Ayuda>

      <div className="flex flex-wrap items-center gap-2">
        {bodegas.map((b) => (
          <Link
            key={b.id}
            href={`/inventario?bodega=${b.id}${qsRetail}`}
            className={`text-base font-medium px-4 py-2.5 rounded-xl border-2 ${
              b.id === bodegaId ? "bg-brand text-white border-brand" : "border-gray-300 text-gray-600 bg-white hover:bg-gray-50"
            }`}
          >
            {b.nombre}
          </Link>
        ))}
        <Link
          href={`/inventario?bodega=${bodegaId}${soloRetail ? "&retail=0" : ""}`}
          className={`ml-auto text-sm font-medium px-3 py-2 rounded-lg border-2 ${
            soloRetail ? "bg-brand text-white border-brand" : "border-gray-300 text-gray-600 bg-white hover:bg-gray-50"
          }`}
          title="Calcular el consumo y los días solo con ventas RETAIL (recomendado, igual que Planeación)"
        >
          Solo RETAIL
        </Link>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi titulo="Productos con inventario" valor={num(filas.length)} />
        <Kpi titulo="Unidades disponibles" valor={num(filas.reduce((a, f) => a + Number(f.cantidad_inventario), 0))} />
        {!esComercial && <Kpi titulo="Valor del inventario" valor={money(valorTotal)} />}
        <Kpi titulo="Productos < 15 días" valor={num(bajoStock)} color="text-red-600" />
      </div>

      <SectionCard titulo="Detalle por producto">
        <div className="mb-3">
          <Link
            href={`/inventario/historico?bodega=${bodegaId}`}
            className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline"
          >
            📅 Ver histórico diario por producto
          </Link>
        </div>
        <InventarioTabla filas={filas} editable={false} fecha={fecha} />
      </SectionCard>
    </div>
  );
}
