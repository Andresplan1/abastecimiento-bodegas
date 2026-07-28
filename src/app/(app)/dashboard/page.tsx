import { createClient } from "@/lib/supabase/server";
import { Kpi, SectionCard } from "@/components/ui";
import { Dona, BarrasDespachosMes } from "@/components/charts";
import DashFiltros from "@/components/DashFiltros";
import SyncInventarioBtn from "@/components/SyncInventarioBtn";
import type { Bodega } from "@/lib/types";
import { num, money, pct, nf1 } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ResumenPage({
  searchParams,
}: {
  searchParams: { canal?: string; bodega?: string; anio?: string; mes?: string };
}) {
  const supabase = createClient();

  const { data: bodegasData } = await supabase
    .from("bodegas")
    .select("*")
    .eq("es_externa", true)
    .order("nombre");
  const bodegas = (bodegasData ?? []) as Bodega[];
  const bodegaId = Number(searchParams.bodega) || null;
  const bodegaSel = bodegas.find((b) => b.id === bodegaId);
  const pCiudad = bodegaSel?.ciudad ?? null;

  const canalSel = searchParams.canal ?? "DIRECTA RETAIL";
  const pCanal = canalSel === "TODOS" ? "" : canalSel;
  const anio = searchParams.anio ? Number(searchParams.anio) : null;
  const mes = searchParams.mes ? Number(searchParams.mes) : null;

  let desde: string | null = null;
  let hasta: string | null = null;
  if (anio) {
    if (mes) {
      const mm = String(mes).padStart(2, "0");
      desde = `${anio}-${mm}-01`;
      hasta = `${anio}-${mm}-01`;
    } else {
      desde = `${anio}-01-01`;
      hasta = `${anio}-12-01`;
    }
  }
  const anioActual = new Date().getFullYear();
  const anios = [anioActual, anioActual - 1];

  const [split, mensual, porOrigen, canales, valorInv, devolver] = await Promise.all([
    supabase.rpc("rpc_dreales_split", { p_canal: pCanal, p_desde: desde, p_hasta: hasta, p_ciudad: pCiudad }),
    supabase.rpc("rpc_dreales_mensual", { p_canal: pCanal, p_desde: desde, p_hasta: hasta, p_ciudad: pCiudad }),
    supabase.rpc("rpc_dreales_por_origen", { p_canal: pCanal, p_desde: desde, p_hasta: hasta, p_ciudad: pCiudad }),
    supabase.rpc("rpc_dreales_canales", {}),
    supabase.rpc("rpc_valor_inventario_externas", {}),
    supabase.rpc("rpc_devolver", { p_meses: 8, p_bodega: bodegaId }),
  ]);

  if (split.error) {
    return (
      <SectionCard titulo="Pendiente de migración">
        <p className="text-sm text-gray-600">
          Ejecuta <code>2026-07_despachos_reales.sql</code> en Supabase y recarga los datos
          (<code>npm run import-seed</code>).
        </p>
      </SectionCard>
    );
  }

  const s = (split.data?.[0] ?? {}) as any;
  const dExt = Number(s.desp_externa ?? 0);
  const dIba = Number(s.desp_ibague ?? 0);
  const dTot = dExt + dIba;
  const pctDesp = dTot > 0 ? (dExt / dTot) * 100 : 0;
  const kExt = Number(s.kilos_externa ?? 0);
  const kIba = Number(s.kilos_ibague ?? 0);
  const kTot = kExt + kIba;
  const pctKg = kTot > 0 ? (kExt / kTot) * 100 : 0;
  const fleteTot = Number(s.tarifa_externa ?? 0) + Number(s.tarifa_ibague ?? 0);

  const canalesList = (canales.data ?? []).map((c: any) => c.canal);

  // Rol (para el botón de sincronización) y última sincronización de despachos
  const {
    data: { user },
  } = await supabase.auth.getUser();
  let esAdmin = false;
  if (user) {
    const { data: perfil } = await supabase.from("profiles").select("rol").eq("id", user.id).single();
    esAdmin = perfil?.rol === "admin";
  }
  const { data: syncD } = await supabase
    .from("sync_log")
    .select("created_at, exito, error")
    .eq("fuente", "drive-despachos")
    .order("created_at", { ascending: false })
    .limit(1);
  const ultSyncD = syncD?.[0] as any;

  // Almacenamiento (inventario actual)
  const invPorBodega = new Map<number, { nombre: string; valor: number }>();
  (valorInv.data ?? [])
    .filter((r: any) => !bodegaId || r.bodega_id === bodegaId)
    .forEach((r: any) => invPorBodega.set(r.bodega_id, { nombre: r.nombre, valor: Number(r.valor) }));
  const sinRotValor = new Map<number, number>();
  const sinRotSkus = new Map<number, number>();
  (devolver.data ?? []).forEach((r: any) => {
    sinRotValor.set(r.bodega_id, (sinRotValor.get(r.bodega_id) ?? 0) + Number(r.valor ?? 0));
    sinRotSkus.set(r.bodega_id, (sinRotSkus.get(r.bodega_id) ?? 0) + 1);
  });
  const valorInvTotal = Array.from(invPorBodega.values()).reduce((a, b) => a + b.valor, 0);
  const sinRotValorTotal = Array.from(sinRotValor.values()).reduce((a, b) => a + b, 0);
  const sinRotSkusTotal = Array.from(sinRotSkus.values()).reduce((a, b) => a + b, 0);

  const periodoTxt = anio ? (mes ? `${anio}-${String(mes).padStart(2, "0")}` : `${anio}`) : "todo el histórico";

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <p className="text-sm text-gray-500 max-w-2xl">
          Indicadores para dirección con <b>datos reales de despacho</b> (hoja Seguimiento de Entrega):
          ¿se están usando las bodegas externas y vale la pena el almacenamiento? Canal:{" "}
          <b>{canalSel === "TODOS" ? "todos" : canalSel}</b> · Bodega: <b>{bodegaSel ? bodegaSel.nombre : "todas"}</b> · {periodoTxt}.
        </p>
        <DashFiltros canales={canalesList} bodegas={bodegas} anios={anios} />
      </div>

      {esAdmin && (
        <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
          <SyncInventarioBtn endpoint="/api/sync-despachos" label="Sincronizar despachos desde Drive" />
          {ultSyncD?.exito && (
            <span className="text-green-600">
              Despachos sincronizados: {new Date(ultSyncD.created_at).toLocaleString("es-CO")}
            </span>
          )}
          {ultSyncD && !ultSyncD.exito && <span className="text-red-600">Última sync falló: {ultSyncD.error}</span>}
        </div>
      )}

      {/* 1. Despachos reales */}
      <div>
        <h3 className="text-sm font-semibold text-gray-700 mb-2">
          1. Uso de las bodegas externas — despachos reales (envíos)
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <Kpi titulo="Despachos desde externas" valor={num(dExt)} color="text-rojo" sub={`${pct(pctDesp)} del total`} />
          <Kpi titulo="Despachos desde Ibagué" valor={num(dIba)} />
          <Kpi titulo="Kilos reales desde externas" valor={nf1.format(kExt)} color="text-rojo" sub={`${pct(pctKg)} de los kilos`} />
          <Kpi titulo="Kilos reales desde Ibagué" valor={nf1.format(kIba)} />
          <Kpi titulo="% de despachos desde externas" valor={pct(pctDesp)} color="text-rojo" />
          <Kpi titulo="Flete total (tarifa)" valor={money(fleteTot)} />
        </div>
        <div className="mt-3 text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-3">
          <b>Contraste con el estimado anterior:</b> antes estimábamos ~31,7% de los despachos RETAIL desde externas
          y ~7% de los kilos. Con los <b>despachos reales</b> es <b>{pct(pctDesp)}</b> de los envíos y{" "}
          <b>{pct(pctKg)}</b> de los kilos: las bodegas externas se usan bastante más de lo que sugería el estimado.
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <SectionCard
            titulo="Despachos reales por mes"
            desc="Envíos mensuales desde bodegas externas (rojo) y Planta Ibagué (morado). El número sobre cada barra es el total del mes. Fuente: hoja de Seguimiento de Entrega."
          >
            <BarrasDespachosMes data={(mensual.data ?? []) as any} />
          </SectionCard>
        </div>
        <SectionCard titulo="Reparto de despachos" desc="Del total de envíos, cuántos salieron de externas vs Ibagué.">
          <Dona externa={dExt} ibague={dIba} />
        </SectionCard>
      </div>

      <SectionCard
        titulo="Despachos reales por origen"
        desc="Cada origen tal como aparece en la hoja de despachos (Planta Ibagué, consignaciones y bodegas externas), con sus envíos, kilos reales y flete."
      >
        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-gray-500 border-b">
              <tr>
                <th className="py-2">Origen</th>
                <th className="py-2">Tipo</th>
                <th className="py-2 text-right">Despachos</th>
                <th className="py-2 text-right">Kilos</th>
                <th className="py-2 text-right">Flete</th>
              </tr>
            </thead>
            <tbody>
              {(porOrigen.data ?? []).map((r: any) => (
                <tr key={r.origen} className="border-b border-gray-50">
                  <td className="py-1.5 font-medium">{r.origen}</td>
                  <td className="py-1.5">
                    <span
                      className={`badge ${
                        r.tipo_origen === "ext"
                          ? "bg-rojo/10 text-rojo"
                          : r.tipo_origen === "principal"
                          ? "bg-brand/10 text-brand"
                          : "bg-gray-100 text-gray-500"
                      }`}
                    >
                      {r.tipo_origen === "ext" ? "Externa" : r.tipo_origen === "principal" ? "Ibagué" : "Otra"}
                    </span>
                  </td>
                  <td className="py-1.5 text-right">{num(r.num_despachos)}</td>
                  <td className="py-1.5 text-right">{nf1.format(Number(r.kilos))}</td>
                  <td className="py-1.5 text-right">{money(r.tarifa)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* 2. Almacenamiento */}
      <div>
        <h3 className="text-sm font-semibold text-gray-700 mb-2">
          2. ¿Vale la pena el almacenamiento? — Inventario actual en externas
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <Kpi titulo="Valor almacenado en externas" valor={money(valorInvTotal)} sub="inventario actual" />
          <Kpi titulo="Valor sin rotación (8 meses)" valor={money(sinRotValorTotal)} color="text-rojo" sub="capital inmovilizado / a devolver" />
          <Kpi titulo="SKUs sin rotación (8 meses)" valor={num(sinRotSkusTotal)} color="text-rojo" />
        </div>
      </div>

      <SectionCard
        titulo="Inventario por bodega externa"
        desc="Valor almacenado hoy en cada bodega y cuánto de eso no ha rotado en 8 meses (candidato a devolver)."
      >
        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-gray-500 border-b">
              <tr>
                <th className="py-2">Bodega</th>
                <th className="py-2 text-right">Valor almacenado</th>
                <th className="py-2 text-right">Sin rotación (8m)</th>
                <th className="py-2 text-right">SKUs sin rotación</th>
              </tr>
            </thead>
            <tbody>
              {Array.from(invPorBodega.entries()).map(([id, b]) => (
                <tr key={id} className="border-b border-gray-50">
                  <td className="py-1.5 font-medium">{b.nombre}</td>
                  <td className="py-1.5 text-right">{money(b.valor)}</td>
                  <td className="py-1.5 text-right text-rojo">{money(sinRotValor.get(id) ?? 0)}</td>
                  <td className="py-1.5 text-right">{num(sinRotSkus.get(id) ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
