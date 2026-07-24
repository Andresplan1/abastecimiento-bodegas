import { createClient } from "@/lib/supabase/server";
import type { Bodega } from "@/lib/types";
import { Kpi, SectionCard } from "@/components/ui";
import { Dona, BarrasBodegas, BarrasDespachosMes } from "@/components/charts";
import ResumenFiltros from "@/components/ResumenFiltros";
import { num, money, pct, nf1 } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ResumenPage({
  searchParams,
}: {
  searchParams: { bodega?: string; anio?: string; mes?: string };
}) {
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
      desde = `${anio}-${mm}-01`;
      hasta = `${anio}-${mm}-01`;
    } else {
      desde = `${anio}-01-01`;
      hasta = `${anio}-12-01`;
    }
  }
  const anioActual = new Date().getFullYear();
  const anios = [anioActual, anioActual - 1, anioActual - 2];

  const [desSplit, mensual, desBodega, valorInv, devolver, resumen] = await Promise.all([
    supabase.rpc("rpc_despachos_split", { p_bodega: bodegaId, p_desde: desde, p_hasta: hasta }),
    supabase.rpc("rpc_despachos_mensual_split", { p_bodega: bodegaId, p_desde: desde, p_hasta: hasta }),
    supabase.rpc("rpc_despachos_por_bodega", { p_desde: desde, p_hasta: hasta }),
    supabase.rpc("rpc_valor_inventario_externas", {}),
    supabase.rpc("rpc_devolver", { p_meses: 8, p_bodega: bodegaId }),
    supabase.rpc("rpc_resumen_bodegas", { p_desde: desde, p_hasta: hasta }),
  ]);

  if (desSplit.error || mensual.error) {
    return (
      <SectionCard titulo="Pendiente de migración">
        <p className="text-sm text-gray-600">
          Ejecuta <code>2026-07_despachos.sql</code> (actualizado) en Supabase y recarga los datos
          (<code>npm run import-seed</code>).
        </p>
      </SectionCard>
    );
  }

  const d = (desSplit.data?.[0] ?? { despachos_externa: 0, despachos_ibague: 0 }) as any;
  const desExt = Number(d.despachos_externa);
  const desIba = Number(d.despachos_ibague);
  const desTotal = desExt + desIba;
  const pctDesExt = desTotal > 0 ? (desExt / desTotal) * 100 : 0;
  const meses = (mensual.data ?? []).filter((r: any) => Number(r.desp_externa) + Number(r.desp_ibague) > 0).length || 1;
  const promMes = desExt / meses;

  const despPorBodega = new Map<number, number>();
  (desBodega.data ?? []).forEach((r: any) => despPorBodega.set(r.bodega_id, Number(r.num_despachos)));

  const invPorBodega = new Map<number, number>();
  (valorInv.data ?? []).forEach((r: any) => invPorBodega.set(r.bodega_id, Number(r.valor)));

  const sinRotValor = new Map<number, number>();
  const sinRotSkus = new Map<number, number>();
  (devolver.data ?? []).forEach((r: any) => {
    sinRotValor.set(r.bodega_id, (sinRotValor.get(r.bodega_id) ?? 0) + Number(r.valor ?? 0));
    sinRotSkus.set(r.bodega_id, (sinRotSkus.get(r.bodega_id) ?? 0) + 1);
  });

  const externas = bodegas.filter((b) => !bodegaId || b.id === bodegaId);
  const ventaPorBodega = new Map<number, number>();
  (resumen.data ?? []).forEach((r: any) => ventaPorBodega.set(r.bodega_id, Number(r.venta_neta)));

  const valorInvTotal = externas.reduce((a, b) => a + (invPorBodega.get(b.id) ?? 0), 0);
  const sinRotValorTotal = externas.reduce((a, b) => a + (sinRotValor.get(b.id) ?? 0), 0);
  const sinRotSkusTotal = externas.reduce((a, b) => a + (sinRotSkus.get(b.id) ?? 0), 0);

  const barras = externas.map((b) => ({ nombre: b.nombre, valor: despPorBodega.get(b.id) ?? 0 }));
  const bodegaSel = bodegas.find((b) => b.id === bodegaId);
  const etiqueta = bodegaSel ? bodegaSel.nombre : "bodegas externas";
  const periodoTxt = anio ? (mes ? `${anio}-${String(mes).padStart(2, "0")}` : `${anio}`) : "todo el histórico";

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <p className="text-sm text-gray-500 max-w-2xl">
          Indicadores para dirección: <b>¿se están usando las bodegas externas</b> (despachos a clientes) y{" "}
          <b>¿vale la pena seguir pagando el almacenamiento?</b> Filtro actual: <b>{etiqueta}</b> · {periodoTxt}.
        </p>
        <ResumenFiltros bodegas={bodegas} anios={anios} />
      </div>

      {/* 1. Uso de las bodegas: despachos */}
      <div>
        <h3 className="text-sm font-semibold text-gray-700 mb-2">
          1. ¿Se usan las bodegas? — Despachos (envíos a clientes)
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Kpi titulo={`Despachos desde ${etiqueta}`} valor={num(desExt)} color="text-rojo" sub="envíos a clientes" />
          <Kpi titulo="Despachos desde Planta Ibagué" valor={num(desIba)} />
          <Kpi titulo="% de despachos desde externas" valor={pct(pctDesExt)} color="text-rojo" />
          <Kpi titulo="Promedio despachos/mes (externas)" valor={nf1.format(promMes)} />
        </div>
      </div>

      {/* 2. Almacenamiento: ¿vale la pena? */}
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

      {/* Gráficos */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <SectionCard
            titulo="Despachos por mes (histórico)"
            desc="Envíos mensuales desde bodegas externas (rojo) y Planta Ibagué (morado). El número sobre cada barra es el total del mes. Sirve para ver si las externas ganan o pierden participación en el tiempo."
          >
            <BarrasDespachosMes data={(mensual.data ?? []) as any} />
          </SectionCard>
        </div>
        <SectionCard
          titulo="Reparto de despachos"
          desc="Del total de envíos del período, cuántos salieron de bodegas externas vs Planta Ibagué."
        >
          <Dona externa={desExt} ibague={desIba} />
        </SectionCard>
      </div>

      <SectionCard
        titulo="Despachos por bodega externa"
        desc="Número de envíos que hizo cada bodega externa. Una bodega con muy pocos despachos frente a lo que cuesta almacenar allí es candidata a revisar."
      >
        <BarrasBodegas data={barras} color="#D40024" />
      </SectionCard>

      {/* Diagnóstico por bodega */}
      <SectionCard
        titulo="Diagnóstico por bodega externa"
        desc="Resumen por bodega: cuánto movió (despachos y venta), cuánto tiene almacenado hoy y cuánto de eso no ha rotado en 8 meses."
      >
        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-gray-500 border-b">
              <tr>
                <th className="py-2">Bodega</th>
                <th className="py-2 text-right">Despachos</th>
                <th className="py-2 text-right">Venta neta</th>
                <th className="py-2 text-right">Valor almacenado</th>
                <th className="py-2 text-right">Sin rotación (8m)</th>
                <th className="py-2 text-right">SKUs sin rotación</th>
              </tr>
            </thead>
            <tbody>
              {externas.map((b) => (
                <tr key={b.id} className="border-b border-gray-50">
                  <td className="py-1.5 font-medium">{b.nombre}</td>
                  <td className="py-1.5 text-right text-rojo font-medium">{num(despPorBodega.get(b.id) ?? 0)}</td>
                  <td className="py-1.5 text-right">{money(ventaPorBodega.get(b.id) ?? 0)}</td>
                  <td className="py-1.5 text-right">{money(invPorBodega.get(b.id) ?? 0)}</td>
                  <td className="py-1.5 text-right text-rojo">{money(sinRotValor.get(b.id) ?? 0)}</td>
                  <td className="py-1.5 text-right">{num(sinRotSkus.get(b.id) ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
