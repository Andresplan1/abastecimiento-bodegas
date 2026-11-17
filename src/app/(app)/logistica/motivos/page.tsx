import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SectionCard, Kpi, Ayuda } from "@/components/ui";
import { DonaMulti } from "@/components/charts";
import { num } from "@/lib/format";
import Link from "next/link";

export const dynamic = "force-dynamic";

const LABEL: Record<number, string> = {
  1: "Faltaba producto en la bodega externa",
  2: "No se revisó inventario por el Comercial",
  3: "Cliente Exclusivo",
};
const COLOR: Record<number, string> = { 1: "text-amber-600", 2: "text-rojo", 3: "text-brand" };

export default async function MotivosPage({
  searchParams,
}: {
  searchParams: { retail?: string; motivo?: string; anio?: string; mes?: string; canal?: string; bodega?: string };
}) {
  await requireRole(["logistica", "admin", "planeacion"]);
  const supabase = createClient();
  const soloRetail = searchParams.retail === "1";
  const motivoFiltro = searchParams.motivo ? Number(searchParams.motivo) : null;
  const anio = searchParams.anio ? Number(searchParams.anio) : null;
  const mes = searchParams.mes ? Number(searchParams.mes) : null;
  const canalFiltro = (searchParams.canal || "").trim();
  const bodegaFiltro = searchParams.bodega ? Number(searchParams.bodega) : null;

  // Rango de fechas (los despachos son por día, por eso 'hasta' va a fin de mes).
  let desdeF: string | null = null;
  let hastaF: string | null = null;
  if (anio) {
    if (mes) {
      const mm = String(mes).padStart(2, "0");
      const ld = new Date(anio, mes, 0).getDate();
      desdeF = `${anio}-${mm}-01`;
      hastaF = `${anio}-${mm}-${String(ld).padStart(2, "0")}`;
    } else {
      desdeF = `${anio}-01-01`;
      hastaF = `${anio}-12-31`;
    }
  }
  const anioActual = new Date().getFullYear();
  const anios = [anioActual, anioActual - 1, anioActual - 2];
  const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
  const pCanal = canalFiltro || null;

  const [resumenRes, detalleRes, canalesRes, bodegasRes] = await Promise.all([
    supabase.rpc("rpc_motivos_ibague_resumen", { p_desde: desdeF, p_hasta: hastaF, p_solo_retail: soloRetail, p_canal: pCanal, p_bodega: bodegaFiltro }),
    supabase.rpc("rpc_motivos_ibague", { p_desde: desdeF, p_hasta: hastaF, p_solo_retail: soloRetail, p_canal: pCanal, p_bodega: bodegaFiltro }),
    supabase.rpc("rpc_dreales_canales", {}),
    supabase.from("bodegas").select("id, nombre").eq("es_externa", true).order("nombre"),
  ]);
  const canales = ((canalesRes.data ?? []) as any[]).map((c) => c.canal).filter(Boolean);
  const bodegasExt = ((bodegasRes.data ?? []) as any[]) as { id: number; nombre: string }[];

  if (resumenRes.error) {
    return (
      <SectionCard titulo="Pendiente de migración">
        <p className="text-sm text-gray-600">
          Ejecuta las migraciones de motivos (<code>2026-10_motivos_*.sql</code>) y sincroniza ventas.
        </p>
      </SectionCard>
    );
  }

  const resumen = (resumenRes.data ?? []) as any[];
  const totalPed = resumen.reduce((a, r) => a + Number(r.remisiones), 0);
  const dona = resumen.map((r) => ({ name: LABEL[Number(r.motivo)] ?? r.motivo_txt, value: Number(r.remisiones) }));
  const porMot = new Map<number, { rem: number; und: number }>();
  resumen.forEach((r) => porMot.set(Number(r.motivo), { rem: Number(r.remisiones), und: Number(r.unidades) }));

  let detalle = (detalleRes.data ?? []) as any[];
  if (motivoFiltro) detalle = detalle.filter((d) => Number(d.motivo) === motivoFiltro);
  const detalleVis = detalle.slice(0, 500);

  const qs = (extra: Record<string, string | null>) => {
    const p = new URLSearchParams();
    if (soloRetail) p.set("retail", "1");
    if (motivoFiltro) p.set("motivo", String(motivoFiltro));
    if (anio) p.set("anio", String(anio));
    if (mes) p.set("mes", String(mes));
    if (canalFiltro) p.set("canal", canalFiltro);
    if (bodegaFiltro) p.set("bodega", String(bodegaFiltro));
    for (const [k, v] of Object.entries(extra)) {
      if (v === null) p.delete(k);
      else p.set(k, v);
    }
    const s = p.toString();
    return s ? `?${s}` : "";
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Motivos de despacho desde Ibagué</h1>
        <p className="text-gray-500 text-sm mt-1">
          Pedidos entregados en ciudades con bodega externa que salieron de Ibagué, y por qué. El conteo es por pedidos.
        </p>
      </div>

      <Ayuda titulo="Cómo leerlo">
        El <b>Motivo 2</b> es el que hay que atacar: la bodega externa tenía todo, pero igual se despachó desde Ibagué.
        El Motivo 1 es porque faltaba producto, y el Motivo 3 son clientes exclusivos (cargue consolidado).
      </Ayuda>

      {/* Filtro por año y mes */}
      <form className="flex flex-wrap items-end gap-2">
        {soloRetail && <input type="hidden" name="retail" value="1" />}
        {motivoFiltro && <input type="hidden" name="motivo" value={String(motivoFiltro)} />}
        <div>
          <label className="label">Año</label>
          <select name="anio" className="input" defaultValue={anio ?? ""}>
            <option value="">Todos</option>
            {anios.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Mes</label>
          <select name="mes" className="input" defaultValue={mes ?? ""}>
            <option value="">Todo el año</option>
            {MESES.map((nm, i) => (
              <option key={i} value={i + 1}>{nm}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Canal</label>
          <select name="canal" className="input" defaultValue={canalFiltro}>
            <option value="">Todos</option>
            {canales.map((c: string) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Bodega</label>
          <select name="bodega" className="input" defaultValue={bodegaFiltro ?? ""}>
            <option value="">Todas</option>
            {bodegasExt.map((b) => (
              <option key={b.id} value={b.id}>{b.nombre}</option>
            ))}
          </select>
        </div>
        <button className="btn-ghost" type="submit">Ver</button>
        {(anio || mes || canalFiltro || bodegaFiltro) && (
          <Link href={`/logistica/motivos${qs({ anio: null, mes: null, canal: null, bodega: null })}`} className="text-sm text-gray-500 underline self-center">
            Quitar filtros
          </Link>
        )}
      </form>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/logistica/motivos${qs({ retail: soloRetail ? null : "1" })}`}
          className={`text-sm px-3 py-1.5 rounded-lg border-2 ${soloRetail ? "bg-brand text-white border-brand" : "border-gray-300 text-gray-600"}`}>
          Solo RETAIL
        </Link>
        <span className="text-gray-300">|</span>
        {[null, 1, 2, 3].map((m) => (
          <Link key={String(m)} href={`/logistica/motivos${qs({ motivo: m === null ? null : String(m) })}`}
            className={`text-sm px-3 py-1.5 rounded-lg border-2 ${(motivoFiltro ?? null) === m ? "bg-brand text-white border-brand" : "border-gray-300 text-gray-600"}`}>
            {m === null ? "Todos" : `Motivo ${m}`}
          </Link>
        ))}
        <a href={`/api/motivos-export${qs({})}`} className="btn-ghost text-sm ml-auto">⬇️ Descargar Excel</a>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi titulo="Pedidos revisados" valor={num(totalPed)} />
        <Kpi titulo="M1 · Faltaba producto en la externa" valor={num(porMot.get(1)?.rem ?? 0)} color="text-amber-600" />
        <Kpi titulo="M2 · No se revisó inventario (Comercial)" valor={num(porMot.get(2)?.rem ?? 0)} color="text-rojo" />
        <Kpi titulo="M3 · Cliente Exclusivo" valor={num(porMot.get(3)?.rem ?? 0)} color="text-brand" />
      </div>

      {totalPed > 0 && (
        <SectionCard titulo="Distribución por motivo (pedidos)">
          <DonaMulti data={dona} />
        </SectionCard>
      )}

      <SectionCard titulo={`Detalle${motivoFiltro ? ` · Motivo ${motivoFiltro}` : ""}`}>
        {detalleVis.length === 0 ? (
          <p className="text-sm text-gray-500">Sin pedidos para este filtro.</p>
        ) : (
          <div className="overflow-auto max-h-[600px] border border-gray-100 rounded-lg">
            <table className="w-full text-sm">
              <thead className="text-left text-gray-500 border-b sticky top-0 bg-gray-50 z-10">
                <tr>
                  <th className="px-3 py-2">Pedido</th>
                  <th className="px-3 py-2">Fecha</th>
                  <th className="px-3 py-2">Cliente</th>
                  <th className="px-3 py-2">Ciudad</th>
                  <th className="px-3 py-2">Bodega externa</th>
                  <th className="px-3 py-2">Motivo</th>
                  <th className="px-3 py-2 text-right">Unidades</th>
                </tr>
              </thead>
              <tbody>
                {detalleVis.map((d, i) => (
                  <tr key={i} className="border-t border-gray-100">
                    <td className="px-3 py-1.5 font-medium">{d.pv}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap">{d.fecha}</td>
                    <td className="px-3 py-1.5">{d.cliente}</td>
                    <td className="px-3 py-1.5">{d.ciudad}</td>
                    <td className="px-3 py-1.5">{d.bodega_externa}</td>
                    <td className={`px-3 py-1.5 font-semibold ${COLOR[Number(d.motivo)] ?? ""}`}>
                      {Number(d.motivo)} · {LABEL[Number(d.motivo)]}
                    </td>
                    <td className="px-3 py-1.5 text-right">{num(Number(d.unidades))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {detalle.length > detalleVis.length && (
          <p className="text-xs text-gray-500 mt-2">
            Mostrando {detalleVis.length} de {num(detalle.length)} pedidos. Descarga el Excel para ver todos.
          </p>
        )}
      </SectionCard>
    </div>
  );
}
