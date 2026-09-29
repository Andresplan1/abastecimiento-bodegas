"use client";

import { Fragment, useMemo, useState } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { num, nf1, kilos, KG_POR_GALON, mesCorto } from "@/lib/format";
import { ABC_COLORS } from "@/lib/abc";
import { imprimirResumenEnvio } from "@/lib/print-resumen";
import { guardarBorrador, enviarAAprobacion } from "@/app/(app)/planeacion/actions";
import { serieYStats, detalleClientes } from "@/app/(app)/planeacion/detalle-actions";
import type { SerieStats, DetalleClientes } from "@/lib/detalle-types";

export interface FilaPlan {
  articulo: string;
  descripcion: string | null;
  inv_satelite: number;
  inv_principal_disp: number;
  consumo_mes_zona: number;
  galones_por_unidad: number;
  sugerido: number;
  asignada_actual: number | null;
  abc?: string | null;
}

// Días objetivo de cobertura para la sugerencia y tope máximo.
const DIAS_OBJETIVO = 15;
const DIAS_TOPE = 30;

// Cantidad sugerida = lo que falta para cubrir ~DIAS_OBJETIVO días de consumo,
// SIN pasar de DIAS_TOPE (30) días de cobertura total. Sin consumo, no sugiere.
function sugerir(f: FilaPlan): number {
  const consumo = Number(f.consumo_mes_zona) || 0;
  if (consumo <= 0) return 0;
  const inv = Number(f.inv_satelite) || 0;
  const cd = consumo / 30; // consumo diario
  // meta: cubrir 15 días (redondeo hacia arriba) pero sin exceder 30 días.
  const meta = Math.min(Math.ceil(cd * DIAS_OBJETIVO), Math.floor(cd * DIAS_TOPE));
  return Math.max(0, meta - inv);
}

// Máximo que se puede enviar sin que la cobertura total pase de 30 días.
// Sin consumo no aplica tope (∞).
function maxEnviar30(f: FilaPlan): number {
  const consumo = Number(f.consumo_mes_zona) || 0;
  if (consumo <= 0) return Infinity;
  const inv = Number(f.inv_satelite) || 0;
  return Math.max(0, Math.floor((consumo / 30) * DIAS_TOPE) - inv);
}

// Valor por defecto del campo "A enviar": la sugerencia, o lo guardado, pero
// SIEMPRE topado a 30 días de cobertura (para no arrastrar borradores viejos).
function valorInicial(f: FilaPlan): number {
  const base = f.asignada_actual ?? sugerir(f);
  return Math.min(base, maxEnviar30(f));
}

// ABC-Tendencia efectiva: sin consumo registrado (o clase E) => "E-".
function abcDe(f: FilaPlan): string {
  return f.abc && f.abc.charAt(0) !== "E" ? f.abc : "E-";
}

export default function PlaneacionTablaForm({
  filas,
  periodo,
  bodegaId,
  bodegaNombre = "",
  soloRetail = false,
}: {
  filas: FilaPlan[];
  periodo: string;
  bodegaId: number;
  bodegaNombre?: string;
  soloRetail?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [q, setQ] = useState("");
  const [verResumen, setVerResumen] = useState(false);
  const [abcLetra, setAbcLetra] = useState("todos");
  const [cant, setCant] = useState<Record<string, number>>(() => {
    const o: Record<string, number> = {};
    filas.forEach((f) => (o[f.articulo] = valorInicial(f)));
    return o;
  });

  // Fila expandida con consumo/estadísticas + ventana de detalle por cliente.
  const [expandido, setExpandido] = useState<string | null>(null);
  const [statsCache, setStatsCache] = useState<Record<string, SerieStats | "cargando">>({});
  const [detArt, setDetArt] = useState<string | null>(null);
  const [detData, setDetData] = useState<DetalleClientes | "cargando" | null>(null);

  async function toggleExpandir(articulo: string) {
    if (expandido === articulo) {
      setExpandido(null);
      return;
    }
    setExpandido(articulo);
    if (!statsCache[articulo]) {
      setStatsCache((p) => ({ ...p, [articulo]: "cargando" }));
      try {
        const s = await serieYStats(bodegaId, articulo);
        setStatsCache((p) => ({ ...p, [articulo]: s }));
      } catch {
        setStatsCache((p) => {
          const q = { ...p };
          delete q[articulo];
          return q;
        });
      }
    }
  }

  async function abrirDetalle(articulo: string) {
    setDetArt(articulo);
    setDetData("cargando");
    try {
      setDetData(await detalleClientes(bodegaId, articulo));
    } catch {
      setDetData({ meses: [], filas: [] });
    }
  }

  function toggleRetail(on: boolean) {
    const p = new URLSearchParams(searchParams.toString());
    if (on) p.set("retail", "1");
    else p.delete("retail");
    router.push(`${pathname}?${p.toString()}`);
  }

  const [diasPreset, setDiasPreset] = useState("todos");
  const [diasMin, setDiasMin] = useState("");
  const [diasMax, setDiasMax] = useState("");

  const diasHoyDe = (r: FilaPlan) => {
    const consumo = Number(r.consumo_mes_zona) || 0;
    return consumo > 0 ? (r.inv_satelite / consumo) * 30 : null;
  };

  const pasaDias = (r: FilaPlan) => {
    const d = diasHoyDe(r);
    if (diasPreset === "critico" && !(d !== null && d < 15)) return false;
    if (diasPreset === "medio" && !(d !== null && d >= 15 && d < 30)) return false;
    if (diasPreset === "alto" && !(d !== null && d >= 30)) return false;
    if (diasPreset === "sin" && d !== null) return false;
    if (diasMin !== "" && (d === null || d < Number(diasMin))) return false;
    if (diasMax !== "" && (d === null || d > Number(diasMax))) return false;
    return true;
  };

  const pasaAbc = (r: FilaPlan) => abcLetra === "todos" || abcDe(r).charAt(0) === abcLetra;

  const matches = (r: FilaPlan) =>
    (r.articulo.toLowerCase().includes(q.toLowerCase()) ||
      (r.descripcion ?? "").toLowerCase().includes(q.toLowerCase())) &&
    pasaDias(r) &&
    pasaAbc(r);

  const visibles = filas.filter(matches).length;

  const totalKilos = useMemo(
    () => filas.reduce((a, f) => a + kilos(cant[f.articulo] ?? 0, f.galones_por_unidad), 0),
    [cant, filas]
  );
  const totalUnid = useMemo(
    () => filas.reduce((a, f) => a + (Number(cant[f.articulo]) || 0), 0),
    [cant, filas]
  );

  const pedido = useMemo(
    () =>
      filas
        .map((f) => {
          const c = Number(cant[f.articulo]) || 0;
          return { ...f, c, kg: kilos(c, f.galones_por_unidad) };
        })
        .filter((f) => f.c > 0),
    [cant, filas]
  );

  return (
    <form>
      <input type="hidden" name="periodo" value={periodo} />
      <input type="hidden" name="bodega_id" value={bodegaId} />

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-3">
        <input
          className="input w-full lg:max-w-sm"
          placeholder="Buscar SKU o producto…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="text-sm w-full sm:w-auto">
            <span className="text-gray-500">Total a enviar: </span>
            <span className="font-semibold">{num(totalUnid)} und</span>
            <span className="text-gray-400"> · </span>
            <span className="font-semibold text-brand">{nf1.format(totalKilos)} kg</span>
          </div>
          <button type="button" onClick={() => setVerResumen(true)} className="btn-ghost flex-1 sm:flex-none">
            Ver resumen
          </button>
          <button formAction={guardarBorrador} className="btn-ghost flex-1 sm:flex-none">
            Guardar borrador
          </button>
          <button formAction={enviarAAprobacion} className="btn-primary flex-1 sm:flex-none">
            Enviar a aprobación
          </button>
        </div>
      </div>

      {/* Filtro tipo Excel para la columna "Días hoy" */}
      <div className="flex flex-wrap items-center gap-2 mb-3 text-sm bg-gray-50 border border-gray-100 rounded-lg px-3 py-2">
        <span className="text-gray-500 font-medium">Filtrar Días hoy:</span>
        <select
          className="input !py-1 !px-2 !w-auto"
          value={diasPreset}
          onChange={(e) => setDiasPreset(e.target.value)}
        >
          <option value="todos">Todos</option>
          <option value="critico">Crítico (&lt; 15)</option>
          <option value="medio">Medio (15–30)</option>
          <option value="alto">Alto (≥ 30)</option>
          <option value="sin">Sin consumo (∞)</option>
        </select>
        <span className="text-gray-400">rango:</span>
        <input
          type="number"
          step="any"
          className="input !py-1 !px-2 w-20"
          placeholder="desde"
          value={diasMin}
          onChange={(e) => setDiasMin(e.target.value)}
        />
        <input
          type="number"
          step="any"
          className="input !py-1 !px-2 w-20"
          placeholder="hasta"
          value={diasMax}
          onChange={(e) => setDiasMax(e.target.value)}
        />
        {(diasPreset !== "todos" || diasMin !== "" || diasMax !== "") && (
          <button
            type="button"
            className="text-xs text-brand hover:underline"
            onClick={() => {
              setDiasPreset("todos");
              setDiasMin("");
              setDiasMax("");
            }}
          >
            Limpiar
          </button>
        )}
        <span className="text-gray-300">|</span>
        <span className="text-gray-500 font-medium">ABC:</span>
        <select className="input !py-1 !px-2 !w-auto" value={abcLetra} onChange={(e) => setAbcLetra(e.target.value)}>
          <option value="todos">Todos</option>
          <option value="A">A (alta rotación)</option>
          <option value="B">B</option>
          <option value="C">C</option>
          <option value="D">D</option>
          <option value="E">E (sin rotación)</option>
        </select>
        <span className="text-gray-300">|</span>
        <label className="flex items-center gap-1.5 cursor-pointer select-none">
          <input type="checkbox" checked={soloRetail} onChange={(e) => toggleRetail(e.target.checked)} />
          <span className="text-gray-600 font-medium">Solo RETAIL</span>
        </label>
        <span className="text-gray-400 ml-auto">{visibles} de {filas.length} productos</span>
      </div>

      <div className="overflow-auto max-h-[600px] border border-gray-100 rounded-lg">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 border-b sticky top-0 bg-gray-50 z-10">
            <tr>
              <th className="py-2 px-3">Producto</th>
              <th className="py-2 px-3 text-center">ABC</th>
              <th className="py-2 px-3 text-right">Inv. satélite<br /><span className="font-normal text-[10px]">(disponible)</span></th>
              <th className="py-2 px-3 text-right">Inv. propio A11-001<br /><span className="font-normal text-[10px]">(disponible)</span></th>
              <th className="py-2 px-3 text-right">Consumo prom/mes<br /><span className="font-normal text-[10px]">(zona)</span></th>
              <th className="py-2 px-3 text-right">Días hoy</th>
              <th className="py-2 px-3 text-right">Días c/ envío</th>
              <th className="py-2 px-3 text-right">A enviar (und)</th>
              <th className="py-2 px-3 text-right">Kilos</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((r) => {
              const c = cant[r.articulo] ?? 0;
              const kg = kilos(c, r.galones_por_unidad);
              const faltaPropio = c > r.inv_principal_disp;
              const consumo = Number(r.consumo_mes_zona) || 0;
              const diasHoy = consumo > 0 ? (r.inv_satelite / consumo) * 30 : null;
              const diasEnvio = consumo > 0 ? ((r.inv_satelite + c) / consumo) * 30 : null;
              // Inventario en la satélite pero SIN consumo (no rota): resaltar en rojo.
              const sinRotacion = consumo === 0 && r.inv_satelite > 0;
              const colorDias = (d: number | null) =>
                d === null ? "text-gray-400" : d < 15 ? "text-red-600" : d < 30 ? "text-amber-600" : "text-green-600";
              const abierto = expandido === r.articulo;
              const st = statsCache[r.articulo];
              return (
                <Fragment key={r.articulo}>
                <tr
                  className={`border-b border-gray-50 ${sinRotacion ? "bg-red-50" : abierto ? "bg-indigo-50" : "hover:bg-gray-50"} ${matches(r) ? "" : "hidden"}`}
                >
                  <td className="py-1.5 px-3">
                    <button
                      type="button"
                      onClick={() => toggleExpandir(r.articulo)}
                      className="text-left w-full group"
                      title="Ver consumo y estadísticas"
                    >
                      <span className="text-brand mr-1">{abierto ? "▾" : "▸"}</span>
                      <span className="font-mono text-xs text-gray-500">{r.articulo}</span>
                      <br />
                      <span className="text-gray-800 group-hover:text-brand underline decoration-dotted decoration-gray-300">
                        {r.descripcion}
                      </span>
                    </button>
                    {sinRotacion && (
                      <span className="ml-2 text-[10px] font-semibold text-red-600 bg-red-100 rounded px-1.5 py-0.5 align-middle">
                        inventario sin rotación
                      </span>
                    )}
                  </td>
                  <td className="py-1.5 px-3 text-center">
                    {(() => {
                      // Sin consumo registrado (sin ABC, o clase E) => E-.
                      const abcTend = abcDe(r);
                      return (
                        <span
                          className="inline-block rounded px-1.5 py-0.5 text-[11px] font-bold text-white"
                          style={{ background: ABC_COLORS[abcTend] ?? "#9ca3af" }}
                          title="Clasificación ABC-Tendencia (rotación últimos 10 meses)"
                        >
                          {abcTend}
                        </span>
                      );
                    })()}
                  </td>
                  <td className={`py-1.5 px-3 text-right ${sinRotacion ? "text-red-600 font-semibold" : ""}`}>
                    {num(r.inv_satelite)}
                  </td>
                  <td className={`py-1.5 px-3 text-right ${r.inv_principal_disp <= 0 ? "text-red-500" : ""}`}>
                    {num(r.inv_principal_disp)}
                  </td>
                  <td className="py-1.5 px-3 text-right">{nf1.format(r.consumo_mes_zona)}</td>
                  <td className={`py-1.5 px-3 text-right ${colorDias(diasHoy)}`}>
                    {diasHoy === null ? "—" : nf1.format(diasHoy)}
                  </td>
                  <td className={`py-1.5 px-3 text-right font-medium ${colorDias(diasEnvio)}`}>
                    {diasEnvio === null ? "—" : nf1.format(diasEnvio)}
                  </td>
                  <td className="py-1.5 px-3 text-right">
                    <input type="hidden" name={`sug::${r.articulo}`} value={sugerir(r)} />
                    <input
                      name={`art::${r.articulo}`}
                      type="number"
                      step="any"
                      min="0"
                      value={c}
                      onChange={(e) =>
                        setCant((p) => ({ ...p, [r.articulo]: Number(e.target.value) }))
                      }
                      className={`input !py-1 !px-2 w-24 text-right ${
                        faltaPropio ? "border-amber-400 bg-amber-50" : ""
                      }`}
                      title={faltaPropio ? "Supera el inventario disponible en A11-001" : ""}
                    />
                  </td>
                  <td className="py-1.5 px-3 text-right font-medium">{kg > 0 ? nf1.format(kg) : "—"}</td>
                </tr>

                {abierto && (
                  <tr className="bg-indigo-50/60">
                    <td colSpan={9} className="px-4 py-4">
                      {st === "cargando" || st === undefined ? (
                        <p className="text-gray-500 text-sm">Cargando consumo…</p>
                      ) : (
                        <div className="space-y-3">
                          {/* Estadísticas */}
                          <div className="flex flex-wrap gap-2">
                            <Chip label="Promedio / mes" valor={nf1.format(st.promedio)} />
                            <Chip label="Prom. ponderado (3m)" valor={nf1.format(st.ponderado)} />
                            <Chip label="Coef. variación" valor={`${nf1.format(st.cv * 100)}%`} />
                            <Chip label="Desv. estándar" valor={nf1.format(st.desvest)} />
                          </div>
                          {/* Serie 12 meses */}
                          <div className="overflow-x-auto">
                            <div className="flex gap-1 min-w-max">
                              {st.meses.map((m, i) => (
                                <div key={m} className="text-center border border-indigo-100 rounded-lg bg-white px-2 py-1 min-w-[52px]">
                                  <div className="text-[10px] text-gray-400 uppercase">{mesCorto(m)}</div>
                                  <div className={`text-sm font-semibold ${st.valores[i] > 0 ? "text-gray-800" : "text-gray-300"}`}>
                                    {num(st.valores[i])}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div>
                            <button
                              type="button"
                              onClick={() => abrirDetalle(r.articulo)}
                              className="btn-ghost text-sm"
                            >
                              Ver detalle por cliente
                            </button>
                          </div>
                        </div>
                      )}
                    </td>
                  </tr>
                )}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot className="sticky bottom-0 bg-gray-100 font-semibold">
            <tr>
              <td className="py-2 px-3">Totales</td>
              <td></td>
              <td></td>
              <td></td>
              <td></td>
              <td></td>
              <td></td>
              <td className="py-2 px-3 text-right">{num(totalUnid)}</td>
              <td className="py-2 px-3 text-right text-brand">{nf1.format(totalKilos)} kg</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="text-xs text-gray-400 mt-2">
        Kilos ≈ unidades × galones/unidad × {KG_POR_GALON} kg/galón (densidad promedio, ajustable por SKU).
        Los campos en <span className="text-amber-600">ámbar</span> superan el inventario disponible en la bodega
        principal A11-001. La sugerencia busca cubrir <b>15 días</b> de consumo, <b>sin pasar de 30 días</b> de
        cobertura (si no hay consumo, sugiere 0). La columna <b>ABC</b> es la clasificación ABC-Tendencia (rotación de
        los últimos 10 meses; A = alta rotación … E = sin rotación, con signo de tendencia + / −). Las
        filas en <span className="text-red-600">rojo</span> tienen inventario en la satélite <b>sin consumo</b> (no
        rota): revísalas. Solo se envían a logística las líneas con cantidad mayor a 0.
      </p>

      {verResumen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
          onClick={() => setVerResumen(false)}
        >
          <div
            className="bg-white w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[92vh] sm:max-h-[85vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Encabezado fijo */}
            <div className="flex-none px-5 py-4 bg-brand text-white flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold">Resumen del pedido</h3>
                <p className="text-sm text-white/80">
                  {bodegaNombre} · {periodo.slice(0, 7)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVerResumen(false)}
                aria-label="Cerrar"
                className="flex-none w-10 h-10 grid place-items-center rounded-full hover:bg-white/15 text-2xl leading-none"
              >
                ×
              </button>
            </div>

            {/* Totales destacados */}
            <div className="flex-none grid grid-cols-3 divide-x divide-gray-100 border-b bg-gray-50 text-center">
              <div className="py-3">
                <p className="text-xs text-gray-500">Productos</p>
                <p className="text-xl font-bold text-gray-800">{pedido.length}</p>
              </div>
              <div className="py-3">
                <p className="text-xs text-gray-500">Unidades</p>
                <p className="text-xl font-bold text-gray-800">{num(totalUnid)}</p>
              </div>
              <div className="py-3">
                <p className="text-xs text-gray-500">Kilos</p>
                <p className="text-xl font-bold text-brand">{nf1.format(totalKilos)}</p>
              </div>
            </div>

            {/* Lista (única parte con scroll) */}
            <div className="flex-1 overflow-y-auto printable">
              {pedido.length === 0 ? (
                <p className="p-6 text-base text-gray-500 text-center">
                  Aún no has puesto cantidades. Escribe cuánto enviar en la columna “A enviar”.
                </p>
              ) : (
                <table className="w-full text-base">
                  <thead className="sticky top-0 bg-white shadow-sm">
                    <tr className="text-left text-gray-500 text-sm">
                      <th className="py-3 px-4 font-semibold">Producto</th>
                      <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">Cantidad</th>
                      <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">Kilos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pedido.map((p, i) => (
                      <tr key={p.articulo} className={i % 2 ? "bg-gray-50/60" : ""}>
                        <td className="py-3 px-4">
                          <div className="font-medium text-gray-800 leading-snug">{p.descripcion}</div>
                          <div className="text-xs text-gray-400 font-mono">{p.articulo}</div>
                        </td>
                        <td className="py-3 px-3 text-right font-semibold whitespace-nowrap">{num(p.c)}</td>
                        <td className="py-3 px-4 text-right text-gray-600 whitespace-nowrap">{nf1.format(p.kg)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Botones fijos abajo */}
            <div className="flex-none px-4 py-3 border-t bg-white flex flex-col sm:flex-row sm:justify-end gap-2 no-print">
              <button type="button" onClick={() => setVerResumen(false)} className="btn-ghost w-full sm:w-auto">
                Cerrar
              </button>
              <button
                type="button"
                onClick={() =>
                  imprimirResumenEnvio({
                    bodega: bodegaNombre,
                    periodo,
                    lineas: pedido.map((p) => ({
                      articulo: p.articulo,
                      descripcion: p.descripcion,
                      cantidad: p.c,
                      kg: p.kg,
                    })),
                  })
                }
                className="btn-ghost w-full sm:w-auto"
              >
                Descargar PDF
              </button>
              <button formAction={enviarAAprobacion} className="btn-primary w-full sm:w-auto">
                Enviar a aprobación
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ventana de detalle por cliente */}
      {detArt && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setDetArt(null)}
        >
          <div
            className="bg-white w-full sm:max-w-4xl rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[92vh] sm:max-h-[85vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex-none px-5 py-4 bg-brand text-white flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold">Detalle por cliente</h3>
                <p className="text-sm text-white/80">
                  {filas.find((f) => f.articulo === detArt)?.descripcion ?? detArt} · {detArt}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetArt(null)}
                aria-label="Cerrar"
                className="flex-none w-10 h-10 grid place-items-center rounded-full hover:bg-white/15 text-2xl leading-none"
              >
                ×
              </button>
            </div>

            <div className="flex-1 overflow-auto">
              {detData === "cargando" || detData === null ? (
                <p className="p-6 text-base text-gray-500 text-center">Cargando…</p>
              ) : detData.filas.length === 0 ? (
                <p className="p-6 text-base text-gray-500 text-center">
                  Aún no hay datos por cliente para este producto. (Si acabas de agregar esta función, vuelve a
                  sincronizar las ventas para que se carguen.)
                </p>
              ) : (
                <table className="text-sm border-collapse">
                  <thead className="sticky top-0 bg-gray-100 z-10">
                    <tr className="text-gray-600">
                      <th className="py-2 px-3 text-left sticky left-0 bg-gray-100 z-20 min-w-[220px]">Cliente</th>
                      {detData.meses.map((m) => (
                        <th key={m} className="py-2 px-3 text-right whitespace-nowrap uppercase text-xs">
                          {mesCorto(m)}
                        </th>
                      ))}
                      <th className="py-2 px-3 text-right font-bold whitespace-nowrap">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detData.filas.map((f, i) => (
                      <tr key={f.cliente} className={i % 2 ? "bg-gray-50/60" : ""}>
                        <td className="py-2 px-3 sticky left-0 bg-inherit font-medium text-gray-800 min-w-[220px]">
                          {f.cliente}
                        </td>
                        {f.valores.map((v, j) => (
                          <td key={j} className={`py-2 px-3 text-right ${v > 0 ? "" : "text-gray-300"}`}>
                            {num(v)}
                          </td>
                        ))}
                        <td className="py-2 px-3 text-right font-bold text-brand">{num(f.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="flex-none px-4 py-3 border-t bg-white flex justify-end">
              <button type="button" onClick={() => setDetArt(null)} className="btn-ghost w-full sm:w-auto">
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}

// Chip de estadística para la fila expandida.
function Chip({ label, valor }: { label: string; valor: string }) {
  return (
    <div className="bg-white border border-indigo-100 rounded-xl px-3 py-2">
      <div className="text-[11px] text-gray-500">{label}</div>
      <div className="text-lg font-bold text-brand">{valor}</div>
    </div>
  );
}
