import { createClient } from "@/lib/supabase/server";
import { Kpi, SectionCard } from "@/components/ui";
import { Dona, DonaMulti, BarrasDespachosMes, BarrasBodegas, LineaPorc, BarrasApiladasABC } from "@/components/charts";
import { ABC_COLORS, ABC_ORDEN } from "@/lib/abc";
import DashFiltros from "@/components/DashFiltros";
import SyncInventarioBtn from "@/components/SyncInventarioBtn";
import type { Bodega } from "@/lib/types";
import { num, money, pct } from "@/lib/format";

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

  // La gráfica "Despachos por mes" muestra siempre el AÑO completo, aunque haya
  // un mes seleccionado (si no, saldría una sola barra).
  const desdeMensual = anio ? `${anio}-01-01` : null;
  const hastaMensual = anio ? `${anio}-12-01` : null;

  // Motivos: mismo criterio que la pestaña "Motivos de despacho" (fecha diaria,
  // 'hasta' a fin de mes / fin de año) para que los valores coincidan.
  const hastaMotivos = anio
    ? mes
      ? `${anio}-${String(mes).padStart(2, "0")}-${String(new Date(anio, mes, 0).getDate()).padStart(2, "0")}`
      : `${anio}-12-31`
    : null;

  const [split, mensual, porOrigen, canales, valorInv, motivos, invAbc] = await Promise.all([
    supabase.rpc("rpc_dreales_split", { p_canal: pCanal, p_desde: desde, p_hasta: hasta, p_ciudad: pCiudad }),
    supabase.rpc("rpc_dreales_mensual", { p_canal: pCanal, p_desde: desdeMensual, p_hasta: hastaMensual, p_ciudad: pCiudad }),
    supabase.rpc("rpc_dreales_por_origen", { p_canal: pCanal, p_desde: desde, p_hasta: hasta, p_ciudad: pCiudad }),
    supabase.rpc("rpc_dreales_canales", {}),
    supabase.rpc("rpc_valor_inventario_externas", {}),
    supabase.rpc("rpc_motivos_ibague_resumen", { p_desde: desde, p_hasta: hastaMotivos, p_solo_retail: false, p_canal: pCanal, p_bodega: bodegaId }),
    supabase.rpc("rpc_inventario_abc", { p_bodega: bodegaId }),
  ]);

  if (split.error) {
    return (
      <SectionCard titulo="Pendiente de migración">
        <p className="text-sm text-gray-600">
          Ejecuta las migraciones pendientes en Supabase y recarga los datos (<code>npm run import-seed</code>).
        </p>
      </SectionCard>
    );
  }

  const s = (split.data?.[0] ?? {}) as any;
  const dExt = Number(s.desp_externa ?? 0);
  const dIba = Number(s.desp_ibague ?? 0);
  const dTot = dExt + dIba;
  const pctDesp = dTot > 0 ? (dExt / dTot) * 100 : 0;

  const canalesList = (canales.data ?? []).map((c: any) => c.canal);

  const { data: { user } } = await supabase.auth.getUser();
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

  const invPorBodega = new Map<number, { nombre: string; valor: number }>();
  (valorInv.data ?? [])
    .filter((r: any) => !bodegaId || r.bodega_id === bodegaId)
    .forEach((r: any) => invPorBodega.set(r.bodega_id, { nombre: r.nombre, valor: Number(r.valor) }));
  const valorInvTotal = Array.from(invPorBodega.values()).reduce((a, b) => a + b.valor, 0);

  // Motivos de despacho desde Ibagué — el conteo es por PEDIDOS (remisiones), no por SKU.
  const ETIQUETA_MOTIVO: Record<number, string> = {
    1: "Faltaba producto en la bodega externa",
    2: "No se revisó inventario por el Comercial",
    3: "Cliente Exclusivo",
  };
  const motivosData = (motivos.data ?? []).map((m: any) => ({
    name: ETIQUETA_MOTIVO[Number(m.motivo)] ?? m.motivo_txt ?? `Motivo ${m.motivo}`,
    value: Number(m.remisiones),
  }));
  const totalMotivos = motivosData.reduce((a: number, m: any) => a + m.value, 0);

  // Serie mensual: si hay un año seleccionado, rellena los 12 meses (ene–dic)
  // aunque algún mes no tenga datos, para que la gráfica muestre todos.
  const mensualRaw = (mensual.data ?? []) as any[];
  let mensualData = mensualRaw;
  if (anio) {
    const byP = new Map(mensualRaw.map((r: any) => [String(r.periodo).slice(0, 10), r]));
    mensualData = Array.from({ length: 12 }, (_, i) => {
      const mm = String(i + 1).padStart(2, "0");
      const key = `${anio}-${mm}-01`;
      const r = byP.get(key);
      return {
        periodo: key,
        desp_externa: Number(r?.desp_externa ?? 0),
        desp_ibague: Number(r?.desp_ibague ?? 0),
      };
    });
  }

  // Despachos por bodega externa (barras) y tendencia mensual del % externas (línea)
  const barrasBodega = (porOrigen.data ?? [])
    .filter((r: any) => r.tipo_origen === "ext")
    .map((r: any) => ({ nombre: r.origen, valor: Number(r.num_despachos) }));
  const trendPct = mensualData.map((r: any) => {
    const e = Number(r.desp_externa);
    const t = e + Number(r.desp_ibague);
    return { periodo: r.periodo, pct: t > 0 ? Math.round((e / t) * 1000) / 10 : 0 };
  });

  // Inventario por clasificación ABC-Tendencia (por bodega externa).
  const abcRows = (invAbc.data ?? []) as any[];
  const abcKeysPresentes = ABC_ORDEN.filter((k) => abcRows.some((r) => r.abc_tend === k && Number(r.valor) > 0));
  const abcPorBodega = new Map<string, any>();
  for (const r of abcRows) {
    if (!abcPorBodega.has(r.bodega)) abcPorBodega.set(r.bodega, { bodega: r.bodega });
    abcPorBodega.get(r.bodega)[r.abc_tend] = (abcPorBodega.get(r.bodega)[r.abc_tend] ?? 0) + Number(r.valor);
  }
  const abcChart = Array.from(abcPorBodega.values());
  // Totales por categoría (para la tabla).
  const abcTotales = ABC_ORDEN.map((k) => ({
    abc: k,
    valor: abcRows.filter((r) => r.abc_tend === k).reduce((a, r) => a + Number(r.valor), 0),
    skus: abcRows.filter((r) => r.abc_tend === k).reduce((a, r) => a + Number(r.skus), 0),
  })).filter((t) => t.valor > 0 || t.skus > 0);
  const abcValorTotal = abcTotales.reduce((a, t) => a + t.valor, 0);

  const periodoTxt = anio ? (mes ? `${anio}-${String(mes).padStart(2, "0")}` : `${anio}`) : "todo el histórico";

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Resumen de abastecimiento</h1>
          <p className="page-desc">
            Datos reales de despacho: cuántos envíos salieron de las bodegas externas y cuántos de Planta Ibagué.
            Canal <b>{canalSel === "TODOS" ? "todos" : canalSel}</b>, bodega{" "}
            <b>{bodegaSel ? bodegaSel.nombre : "todas"}</b>, {periodoTxt}.
          </p>
        </div>
        <DashFiltros canales={canalesList} bodegas={bodegas} anios={anios} />
      </div>

      {esAdmin && (
        <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
          <SyncInventarioBtn endpoint="/api/sync-despachos" label="Sincronizar despachos desde Drive" />
          {ultSyncD?.exito && (
            <span className="text-green-600">Despachos sincronizados: {new Date(ultSyncD.created_at).toLocaleString("es-CO")}</span>
          )}
          {ultSyncD && !ultSyncD.exito && <span className="text-red-600">Última sync falló: {ultSyncD.error}</span>}
        </div>
      )}

      {/* GRÁFICAS primero */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <SectionCard
            titulo="Despachos por mes"
            desc="Envíos mensuales desde bodegas externas (rojo) y Planta Ibagué (morado). El número sobre cada barra es el total del mes."
          >
            <BarrasDespachosMes data={mensualData as any} />
          </SectionCard>
        </div>
        <SectionCard titulo="Reparto de despachos" desc="Del total de envíos, cuántos salieron de externas vs Ibagué." destacado>
          <Dona externa={dExt} ibague={dIba} />
        </SectionCard>
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <SectionCard
            titulo="Despachos por origen"
            desc="Envíos por cada origen (Planta Ibagué, consignaciones y bodegas externas)."
          >
            <div className="overflow-auto max-h-[300px]">
              <table className="w-full text-sm">
                <thead className="text-left text-gray-500 border-b sticky top-0 bg-white">
                  <tr>
                    <th className="py-2">Origen</th>
                    <th className="py-2">Tipo</th>
                    <th className="py-2 text-right">Despachos</th>
                  </tr>
                </thead>
                <tbody>
                  {(porOrigen.data ?? []).map((r: any) => (
                    <tr key={r.origen} className="border-b border-gray-50">
                      <td className="py-1.5 font-medium">{r.origen}</td>
                      <td className="py-1.5">
                        <span
                          className={`badge ${
                            r.tipo_origen === "ext" ? "bg-rojo/10 text-rojo" : r.tipo_origen === "principal" ? "bg-brand/10 text-brand" : "bg-gray-100 text-gray-500"
                          }`}
                        >
                          {r.tipo_origen === "ext" ? "Externa" : r.tipo_origen === "principal" ? "Ibagué" : "Otra"}
                        </span>
                      </td>
                      <td className="py-1.5 text-right">{num(r.num_despachos)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
        <SectionCard
          titulo="% de motivos de no despacho"
          desc="Por qué se despachó desde Ibagué y no desde la bodega externa. El % es por pedidos (remisiones)."
        >
          {totalMotivos === 0 ? (
            <p className="text-sm text-gray-500">
              Aún no hay pedidos clasificados. Ejecuta las migraciones de motivos y sincroniza ventas.
            </p>
          ) : (
            <>
              <DonaMulti data={motivosData} />
              <p className="text-xs text-gray-500 text-center mt-2">
                {totalMotivos.toLocaleString("es-CO")} pedidos revisados
              </p>
            </>
          )}
        </SectionCard>
      </div>

      <SectionCard
        titulo="Despachos por bodega externa"
        desc="Número de envíos por cada origen externo."
      >
        <BarrasBodegas data={barrasBodega} color="#D40024" />
      </SectionCard>

      <SectionCard
        titulo="Tendencia mensual del % de despachos desde externas"
        desc="Evolución del porcentaje de envíos que salen de bodegas externas mes a mes."
      >
        <LineaPorc data={trendPct} />
      </SectionCard>

      {/* TARJETAS después */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi titulo={`Despachos desde ${bodegaSel ? bodegaSel.nombre : "externas"}`} valor={num(dExt)} color="text-rojo" sub={`${pct(pctDesp)} del total`} />
        <Kpi titulo="Despachos desde Planta Ibagué" valor={num(dIba)} />
        <Kpi titulo="% de despachos desde externas" valor={pct(pctDesp)} color="text-rojo" />
        <Kpi titulo="Total de despachos" valor={num(dTot)} />
      </div>

      {/* Almacenamiento: solo valor por bodega */}
      <SectionCard
        titulo="Valor de inventario por bodega externa"
        desc="Costo del inventario almacenado actualmente en cada bodega externa."
      >
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          <Kpi titulo="Valor total almacenado" valor={money(valorInvTotal)} />
        </div>
        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-gray-500 border-b">
              <tr>
                <th className="py-2">Bodega</th>
                <th className="py-2 text-right">Valor almacenado</th>
              </tr>
            </thead>
            <tbody>
              {Array.from(invPorBodega.entries()).map(([id, b]) => (
                <tr key={id} className="border-b border-gray-50">
                  <td className="py-1.5 font-medium">{b.nombre}</td>
                  <td className="py-1.5 text-right">{money(b.valor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Inventario por clasificación ABC-Tendencia */}
      <SectionCard
        titulo="Inventario por clasificación ABC-Tendencia"
        desc="Cómo está distribuido el valor del inventario de cada bodega externa según su clasificación ABC-Tendencia (rotación de los últimos 10 meses). Verde = alta rotación (A); rojo = sin rotación (E). El signo indica la tendencia de la demanda (+ estable/creciente, − decreciente)."
      >
        {abcChart.length === 0 ? (
          <p className="text-sm text-gray-500">
            Aún no hay datos. Ejecuta <code>2026-08_eoq.sql</code>, carga las ventas y sincroniza el inventario.
          </p>
        ) : (
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <BarrasApiladasABC data={abcChart} keys={abcKeysPresentes} formato="money" />
            </div>
            <div className="overflow-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-gray-500 border-b">
                  <tr>
                    <th className="py-2">Clase</th>
                    <th className="py-2 text-right">SKUs</th>
                    <th className="py-2 text-right">Valor</th>
                    <th className="py-2 text-right">%</th>
                  </tr>
                </thead>
                <tbody>
                  {abcTotales.map((t) => (
                    <tr key={t.abc} className="border-b border-gray-50">
                      <td className="py-1.5">
                        <span className="inline-flex items-center gap-2">
                          <span className="h-3 w-3 rounded-sm inline-block" style={{ background: ABC_COLORS[t.abc] ?? "#9ca3af" }} />
                          <span className="font-medium">{t.abc}</span>
                        </span>
                      </td>
                      <td className="py-1.5 text-right">{num(t.skus)}</td>
                      <td className="py-1.5 text-right">{money(t.valor)}</td>
                      <td className="py-1.5 text-right">{pct(abcValorTotal > 0 ? (t.valor / abcValorTotal) * 100 : 0)}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <td className="py-1.5">Total</td>
                    <td className="py-1.5 text-right">{num(abcTotales.reduce((a, t) => a + t.skus, 0))}</td>
                    <td className="py-1.5 text-right">{money(abcValorTotal)}</td>
                    <td className="py-1.5 text-right">100%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
