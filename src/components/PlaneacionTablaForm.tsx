"use client";

import { useMemo, useState } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { num, nf1, kilos, KG_POR_GALON } from "@/lib/format";
import { ABC_COLORS } from "@/lib/abc";
import { guardarBorrador, enviarAAprobacion } from "@/app/(app)/planeacion/actions";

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

      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <input
          className="input max-w-sm"
          placeholder="Buscar SKU o producto…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="flex items-center gap-3">
          <div className="text-sm text-right">
            <span className="text-gray-500">Total a enviar: </span>
            <span className="font-semibold">{num(totalUnid)} und</span>
            <span className="text-gray-400"> · </span>
            <span className="font-semibold text-brand">{nf1.format(totalKilos)} kg</span>
          </div>
          <button type="button" onClick={() => setVerResumen(true)} className="btn-ghost">
            Ver resumen del pedido
          </button>
          <button formAction={guardarBorrador} className="btn-ghost">
            Guardar borrador
          </button>
          <button formAction={enviarAAprobacion} className="btn-primary">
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
              <th className="py-2 px-3 text-right">Inv. satélite</th>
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
              return (
                <tr
                  key={r.articulo}
                  className={`border-b border-gray-50 ${sinRotacion ? "bg-red-50" : "hover:bg-gray-50"} ${matches(r) ? "" : "hidden"}`}
                >
                  <td className="py-1.5 px-3">
                    <span className="font-mono text-xs text-gray-500">{r.articulo}</span>
                    <br />
                    <span className="text-gray-800">{r.descripcion}</span>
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
        <div className="fixed inset-0 z-50 bg-black/40 flex items-start md:items-center justify-center p-4 overflow-auto no-print">
          <div className="bg-white rounded-xl w-full max-w-2xl my-8 shadow-xl">
            <div className="printable">
              <div className="p-5 border-b">
                <h3 className="text-lg font-bold text-gray-800">Resumen del pedido</h3>
                <p className="text-sm text-gray-500">
                  {bodegaNombre} · Periodo {periodo.slice(0, 7)}
                </p>
              </div>
              <div className="p-5">
                {pedido.length === 0 ? (
                  <p className="text-sm text-gray-500">
                    Aún no has asignado cantidades. Escribe las cantidades a enviar en la tabla.
                  </p>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="text-left text-gray-500 border-b">
                      <tr>
                        <th className="py-2">SKU</th>
                        <th className="py-2">Producto</th>
                        <th className="py-2 text-right">Cantidad</th>
                        <th className="py-2 text-right">Kilos</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pedido.map((p) => (
                        <tr key={p.articulo} className="border-b border-gray-100">
                          <td className="py-1.5 font-mono text-xs">{p.articulo}</td>
                          <td className="py-1.5">{p.descripcion}</td>
                          <td className="py-1.5 text-right">{num(p.c)}</td>
                          <td className="py-1.5 text-right">{nf1.format(p.kg)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="font-semibold">
                      <tr className="border-t-2">
                        <td className="py-2" colSpan={2}>
                          Total ({pedido.length} SKU)
                        </td>
                        <td className="py-2 text-right">{num(totalUnid)}</td>
                        <td className="py-2 text-right text-brand">{nf1.format(totalKilos)} kg</td>
                      </tr>
                    </tfoot>
                  </table>
                )}
              </div>
            </div>
            <div className="p-4 border-t flex justify-end gap-2 no-print">
              <button type="button" onClick={() => setVerResumen(false)} className="btn-ghost">
                Cerrar
              </button>
              <button type="button" onClick={() => window.print()} className="btn-ghost">
                Imprimir / PDF
              </button>
              <button formAction={enviarAAprobacion} className="btn-primary">
                Enviar a aprobación
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
