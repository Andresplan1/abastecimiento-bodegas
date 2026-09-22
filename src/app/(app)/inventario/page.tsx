import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Bodega } from "@/lib/types";
import { Kpi, SectionCard } from "@/components/ui";
import InventarioTabla from "@/components/InventarioTabla";
import SyncInventarioBtn from "@/components/SyncInventarioBtn";
import Link from "next/link";
import { num, money } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function InventarioPage({
  searchParams,
}: {
  searchParams: { bodega?: string };
}) {
  const profile = await requireProfile();
  const supabase = createClient();

  const { data: bodegasData } = await supabase.from("bodegas").select("*").order("nombre");
  const bodegas = (bodegasData ?? []) as Bodega[];
  const bodegaId = Number(searchParams.bodega) || bodegas[0]?.id;

  const { data: filasData } = await supabase
    .from("v_dias_inventario")
    .select("*")
    .eq("bodega_id", bodegaId);
  const filas = (filasData ?? []) as any[];

  const { data: fechaData } = await supabase
    .from("inventario")
    .select("fecha_snapshot")
    .order("fecha_snapshot", { ascending: false })
    .limit(1);
  const fecha = fechaData?.[0]?.fecha_snapshot ?? new Date().toISOString().slice(0, 10);

  const { data: costoData } = await supabase
    .from("inventario")
    .select("costo_total")
    .eq("bodega_id", bodegaId)
    .eq("fecha_snapshot", fecha);
  const valorTotal = (costoData ?? []).reduce((a: number, r: any) => a + Number(r.costo_total ?? 0), 0);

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
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Inventario y días de inventario</h1>
          <p className="text-gray-500 text-sm">
            Solo consulta. Inventario al {fecha}.
            {ultSync?.exito && (
              <span className="text-green-600">
                {" "}· sincronizado desde <b>{ultSync.archivo}</b> ({new Date(ultSync.created_at).toLocaleString("es-CO")})
              </span>
            )}
            {ultSync && !ultSync.exito && (
              <span className="text-red-600"> · última sincronización de inventario falló: {ultSync.error}</span>
            )}
          </p>
          {profile.rol === "admin" && (
            <div className="mt-2">
              <SyncInventarioBtn />
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {bodegas.map((b) => (
            <Link
              key={b.id}
              href={`/inventario?bodega=${b.id}`}
              className={`text-xs px-3 py-1.5 rounded-lg border ${
                b.id === bodegaId ? "bg-brand text-white border-brand" : "border-gray-300 text-gray-600"
              }`}
            >
              {b.nombre}
            </Link>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi titulo="Productos con inventario" valor={num(filas.length)} />
        <Kpi titulo="Unidades en inventario" valor={num(filas.reduce((a, f) => a + Number(f.cantidad_inventario), 0))} />
        <Kpi titulo="Valor del inventario" valor={money(valorTotal)} />
        <Kpi titulo="Productos < 15 días" valor={num(bajoStock)} color="text-red-600" />
      </div>

      <SectionCard titulo="Detalle por producto">
        <InventarioTabla filas={filas} editable={false} fecha={fecha} />
      </SectionCard>
    </div>
  );
}
