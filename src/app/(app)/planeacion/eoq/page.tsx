import { createClient } from "@/lib/supabase/server";
import { SectionCard, Kpi } from "@/components/ui";
import { num } from "@/lib/format";
import EoqDescargarBtn from "@/components/EoqDescargarBtn";
import SyncInventarioBtn from "@/components/SyncInventarioBtn";

export const dynamic = "force-dynamic";

export default async function EoqPage() {
  const supabase = createClient();

  // ¿Existe la tabla / hay datos?
  const { count: totalReg, error } = await supabase
    .from("ventas_detalle")
    .select("*", { count: "exact", head: true });

  const { data: { user } } = await supabase.auth.getUser();
  let esAdmin = false;
  if (user) {
    const { data: perfil } = await supabase.from("profiles").select("rol").eq("id", user.id).single();
    esAdmin = perfil?.rol === "admin";
  }

  const { data: syncV } = await supabase
    .from("sync_log")
    .select("created_at, exito, error, filas")
    .eq("fuente", "drive-ventas")
    .order("created_at", { ascending: false })
    .limit(1);
  const ultSync = syncV?.[0] as any;

  if (error) {
    return (
      <SectionCard titulo="Pendiente de migración">
        <p className="text-sm text-gray-600">
          Ejecuta <code>2026-08_eoq.sql</code> en Supabase y carga las ventas (
          <code>npm run import-seed</code> o sincroniza desde Drive).
        </p>
      </SectionCard>
    );
  }

  // Meses y bodegas con datos (para mostrar el resumen).
  const { data: bodegasData } = await supabase
    .from("bodegas")
    .select("codigo, nombre")
    .eq("es_externa", true)
    .order("nombre");
  const bodegas = (bodegasData ?? []) as { codigo: string; nombre: string }[];

  return (
    <div className="space-y-6">
      <SectionCard
        titulo="Modelo EOQ por bodega externa"
        desc="Descarga el modelo EOQ en Excel: una hoja por bodega externa, con las cantidades despachadas por SKU mes a mes (histórico que crece con los datos) y las fórmulas del modelo (promedios, DESVEST, clasificación ABC, Min/Max/PP, cuánto queda y cuánto enviar). El archivo se actualiza con las ventas sincronizadas desde Drive."
      >
        <div className="flex flex-col gap-4">
          <EoqDescargarBtn />

          {esAdmin && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500 border-t pt-3">
              <SyncInventarioBtn endpoint="/api/sync-ventas" label="Sincronizar ventas desde Drive" />
              {ultSync?.exito && (
                <span className="text-green-600">
                  Ventas sincronizadas: {new Date(ultSync.created_at).toLocaleString("es-CO")} ({num(ultSync.filas)} registros)
                </span>
              )}
              {ultSync && !ultSync.exito && <span className="text-red-600">Última sync falló: {ultSync.error}</span>}
            </div>
          )}
        </div>
      </SectionCard>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi titulo="Bodegas externas" valor={num(bodegas.length)} />
        <Kpi titulo="Registros de venta (SKU·mes)" valor={num(totalReg ?? 0)} />
      </div>

      <SectionCard titulo="Cómo se arma el archivo" desc="Referencia rápida del contenido de cada hoja.">
        <ul className="text-sm text-gray-600 space-y-1 list-disc pl-5">
          <li>Una hoja por bodega externa ({bodegas.map((b) => b.nombre).join(", ") || "sin bodegas"}).</li>
          <li>Columnas mensuales = cantidades despachadas por SKU desde esa bodega, mes a mes.</li>
          <li>Columnas calculadas: promedios (simple, móvil, ponderado), coeficiente de variación, DESVEST, Min/Max/PP, clasificación ABC y tendencia.</li>
          <li>Inventario a hoy (del último snapshot) y “cuánto queda” = inventario − cantidad mínima.</li>
        </ul>
      </SectionCard>
    </div>
  );
}
