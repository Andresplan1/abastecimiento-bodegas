"use client";

import { useState } from "react";
import { ESTADOS } from "@/lib/types";
import type { EstadoAsignacion, Rol } from "@/lib/types";
import { num, nf1 } from "@/lib/format";
import { imprimirResumenEnvio } from "@/lib/print-resumen";
import {
  cargarTraslado,
  revisarTrasladoEnSheet,
  confirmarDespachoManual,
  confirmarEntregaManual,
  liberar,
  marcarDespachado,
  confirmarRecepcion,
  eliminarPedido,
} from "@/app/(app)/abastecimiento/actions";

export interface Linea {
  articulo: string;
  descripcion: string | null;
  cantidad: number;
  kg: number;
}

export interface Grupo {
  periodo: string;
  bodega_id: number;
  bodega: string;
  ciudad: string | null;
  estado: EstadoAsignacion;
  tipo: "abastecer" | "devolver";
  totalCantidad: number;
  totalKilos: number;
  lineas: Linea[];
  trn?: string | null;
  traslado_pdf_url?: string | null;
  prueba_entrega_url?: string | null;
  motivo_rechazo?: string | null;
  aprobado_total?: boolean | null;
}

export default function PedidoCard({
  g,
  rol,
}: {
  g: Grupo;
  rol: Rol;
  perfilBodegaId?: number | null;
}) {
  const [abierto, setAbierto] = useState(false);
  const est = ESTADOS[g.estado];
  const dev = g.tipo === "devolver";

  const esLogistica = ["logistica", "admin"].includes(rol);
  const esPlaneacion = ["planeacion", "admin"].includes(rol);

  function Hidden() {
    return (
      <>
        <input type="hidden" name="periodo" value={g.periodo} />
        <input type="hidden" name="bodega_id" value={g.bodega_id} />
        <input type="hidden" name="tipo" value={g.tipo} />
      </>
    );
  }

  return (
    <div className={`card p-5 ${dev ? "border-amber-300" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <p className="font-semibold text-gray-800">{g.bodega}</p>
            <span className={`badge ${dev ? "bg-amber-100 text-amber-800" : "bg-brand/10 text-brand"}`}>
              {dev ? "Devolución" : "Abastecimiento"}
            </span>
          </div>
          <p className="text-xs text-gray-500">
            {g.ciudad} · Periodo {g.periodo.slice(0, 7)}
          </p>
        </div>
        <span className={`badge ${est.color}`}>{est.label}</span>
      </div>

      <div className="flex gap-6 mt-4 text-sm">
        <div>
          <p className="text-gray-400 text-xs">Productos</p>
          <p className="font-medium">{g.lineas.length}</p>
        </div>
        <div>
          <p className="text-gray-400 text-xs">Cantidad total</p>
          <p className="font-medium">{num(g.totalCantidad)}</p>
        </div>
        <div>
          <p className="text-gray-400 text-xs">Kilos totales</p>
          <p className="font-medium text-brand">{nf1.format(g.totalKilos)} kg</p>
        </div>
      </div>

      {/* Datos del traslado, si existen */}
      {(g.trn || g.traslado_pdf_url || g.prueba_entrega_url) && (
        <div className="mt-3 text-xs text-gray-600 space-y-1 bg-gray-50 rounded-lg p-2">
          {g.trn && (
            <div>
              TRN: <span className="font-mono font-semibold">{g.trn}</span>
            </div>
          )}
          {g.traslado_pdf_url && (
            <div>
              <a href={g.traslado_pdf_url} target="_blank" rel="noreferrer" className="text-brand underline">
                Ver PDF del traslado
              </a>
            </div>
          )}
          {g.prueba_entrega_url && (
            <div>
              <a href={g.prueba_entrega_url} target="_blank" rel="noreferrer" className="text-brand underline">
                Ver prueba de entrega
              </a>
            </div>
          )}
        </div>
      )}

      {/* Rechazo: motivo */}
      {g.estado === "rechazado" && (
        <div className="mt-3 text-sm bg-red-50 border border-red-100 rounded-lg p-3 text-red-700">
          <b>Rechazado por el jefe.</b> {g.motivo_rechazo ? `Motivo: ${g.motivo_rechazo}` : ""}
          {esPlaneacion && (
            <div className="mt-2">
              <a href="/planeacion" className="btn-primary text-xs inline-block">
                Corregir en planeación
              </a>
            </div>
          )}
        </div>
      )}

      {/* Aprobado parcial: aviso */}
      {!dev && g.aprobado_total === false && ["aprobado", "traslado_cargado", "en_transito", "recibido", "liberado"].includes(g.estado) && (
        <p className="mt-2 text-xs text-amber-700">✂️ Aprobado con ajustes (cantidades parciales).</p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => setAbierto(true)} className="btn-ghost">
          Ver productos
        </button>

        {/* --- ABASTECER: pasos del flujo --- */}
        {!dev && g.estado === "pendiente_aprobacion" && (
          <span className="text-base text-amber-700 self-center font-medium">
            ⏳ Esperando que el jefe de bodega apruebe (le llegó un correo).
          </span>
        )}

        {!dev && g.estado === "aprobado" && esLogistica && (
          <form action={cargarTraslado} className="w-full mt-1 bg-emerald-50 border-2 border-emerald-200 rounded-2xl p-4 space-y-3">
            <Hidden />
            <p className="text-base font-bold text-emerald-800">Paso a seguir: realiza el traslado y súbelo aquí</p>
            <div>
              <label className="label text-emerald-900">1. Escribe el número TRN del traslado</label>
              <input
                name="trn"
                placeholder="Ej.: TRN-0036871"
                required
                className="input"
              />
            </div>
            <div>
              <label className="label text-emerald-900">2. Adjunta el PDF del traslado</label>
              <input
                name="archivo"
                type="file"
                accept="application/pdf,image/*"
                className="w-full text-base file:mr-3 file:rounded-lg file:border-0 file:bg-brand file:text-white file:px-4 file:py-2 file:font-semibold"
              />
            </div>
            <button className="btn-primary-lg">Cargar traslado ✓</button>
          </form>
        )}
        {!dev && g.estado === "aprobado" && !esLogistica && (
          <span className="text-base text-emerald-700 self-center font-medium">✅ Aprobado. Logística realizará el traslado.</span>
        )}

        {!dev && g.estado === "traslado_cargado" && (
          <>
            <form action={revisarTrasladoEnSheet}>
              <Hidden />
              <button className="btn-primary">Revisar si ya se despachó</button>
            </form>
            {esLogistica && (
              <form action={confirmarDespachoManual}>
                <Hidden />
                <button className="btn-ghost">Ya se despachó (marcar a mano)</button>
              </form>
            )}
          </>
        )}

        {!dev && g.estado === "en_transito" && (
          <>
            <form action={revisarTrasladoEnSheet}>
              <Hidden />
              <button className="btn-primary">Revisar si ya llegó</button>
            </form>
            {esLogistica && (
              <form action={confirmarEntregaManual}>
                <Hidden />
                <button className="btn-ghost">Ya llegó (marcar a mano)</button>
              </form>
            )}
          </>
        )}

        {!dev && g.estado === "recibido" && esPlaneacion && (
          <form action={liberar}>
            <Hidden />
            <button className="btn-primary-lg">Liberar producto (queda disponible)</button>
          </form>
        )}
        {!dev && g.estado === "recibido" && !esPlaneacion && (
          <span className="text-base text-indigo-700 self-center font-medium">📦 Ya llegó. Planeación lo liberará.</span>
        )}

        {/* --- DEVOLVER: flujo existente --- */}
        {dev && esLogistica && g.estado === "asignado" && (
          <form action={marcarDespachado}>
            <Hidden />
            <button className="btn-primary">Marcar recogido</button>
          </form>
        )}
        {dev && ["logistica", "planeacion", "admin"].includes(rol) && g.estado === "en_transito" && (
          <form action={confirmarRecepcion}>
            <Hidden />
            <button className="btn-primary">Confirmar recepción en planta</button>
          </form>
        )}
        {dev && ["logistica", "planeacion", "admin"].includes(rol) && g.estado === "recibido" && (
          <form action={liberar}>
            <Hidden />
            <button className="btn-primary">Cerrar devolución</button>
          </form>
        )}

        {/* Cierre */}
        {g.estado === "liberado" && (
          <span className="text-base text-green-700 self-center font-semibold">
            {dev ? "✓ Devolución recibida en planta" : "✓ Producto disponible en la bodega"}
          </span>
        )}

        {esPlaneacion && (
          <form action={eliminarPedido} className="ml-auto">
            <Hidden />
            <button
              className="btn border-2 border-red-200 text-red-600 hover:bg-red-50"
              onClick={(e) => {
                if (!confirm(`¿Eliminar este pedido de ${g.bodega} (${g.periodo.slice(0, 7)})? No se puede deshacer.`))
                  e.preventDefault();
              }}
            >
              Eliminar
            </button>
          </form>
        )}
      </div>

      {abierto && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
          onClick={() => setAbierto(false)}
        >
          <div
            className="bg-white w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[92vh] sm:max-h-[85vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Encabezado fijo */}
            <div className="flex-none px-5 py-4 bg-brand text-white flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold">
                  {dev ? "Devolución" : "Pedido"} · {g.bodega}
                </h3>
                <p className="text-sm text-white/80">
                  {g.ciudad} · {g.periodo.slice(0, 7)} · {est.label}
                  {g.trn ? ` · TRN ${g.trn}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAbierto(false)}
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
                <p className="text-xl font-bold text-gray-800">{g.lineas.length}</p>
              </div>
              <div className="py-3">
                <p className="text-xs text-gray-500">Unidades</p>
                <p className="text-xl font-bold text-gray-800">{num(g.totalCantidad)}</p>
              </div>
              <div className="py-3">
                <p className="text-xs text-gray-500">Kilos</p>
                <p className="text-xl font-bold text-brand">{nf1.format(g.totalKilos)}</p>
              </div>
            </div>

            {/* Lista (única parte con scroll) */}
            <div className="flex-1 overflow-y-auto printable">
              <table className="w-full text-base">
                <thead className="sticky top-0 bg-white shadow-sm">
                  <tr className="text-left text-gray-500 text-sm">
                    <th className="py-3 px-4 font-semibold">Producto</th>
                    <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">Cantidad</th>
                    <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">Kilos</th>
                  </tr>
                </thead>
                <tbody>
                  {g.lineas.map((l, i) => (
                    <tr key={l.articulo} className={i % 2 ? "bg-gray-50/60" : ""}>
                      <td className="py-3 px-4">
                        <div className="font-medium text-gray-800 leading-snug">{l.descripcion}</div>
                        <div className="text-xs text-gray-400 font-mono">{l.articulo}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-semibold whitespace-nowrap">{num(l.cantidad)}</td>
                      <td className="py-3 px-4 text-right text-gray-600 whitespace-nowrap">
                        {l.kg > 0 ? nf1.format(l.kg) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Botones fijos abajo */}
            <div className="flex-none px-4 py-3 border-t bg-white flex flex-col sm:flex-row sm:justify-end gap-2 no-print">
              <button type="button" onClick={() => setAbierto(false)} className="btn-ghost w-full sm:w-auto">
                Cerrar
              </button>
              <button
                type="button"
                onClick={() =>
                  imprimirResumenEnvio({
                    bodega: g.bodega,
                    periodo: g.periodo,
                    trn: g.trn,
                    lineas: g.lineas.map((l) => ({
                      articulo: l.articulo,
                      descripcion: l.descripcion,
                      cantidad: l.cantidad,
                      kg: l.kg,
                    })),
                  })
                }
                className="btn-primary w-full sm:w-auto"
              >
                Descargar PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
