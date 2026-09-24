"use client";

import { useState } from "react";
import { ESTADOS } from "@/lib/types";
import type { EstadoAsignacion, Rol } from "@/lib/types";
import { num, nf1 } from "@/lib/format";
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
        <button type="button" onClick={() => setAbierto(true)} className="btn-ghost text-xs">
          Ver detalle del pedido
        </button>

        {/* --- ABASTECER: pasos del flujo --- */}
        {!dev && g.estado === "pendiente_aprobacion" && (
          <span className="text-xs text-amber-700 self-center">⏳ Esperando aprobación del jefe de bodega (por correo).</span>
        )}

        {!dev && g.estado === "aprobado" && esLogistica && (
          <form action={cargarTraslado} className="w-full mt-1 bg-emerald-50 border border-emerald-100 rounded-lg p-3 space-y-2">
            <Hidden />
            <p className="text-xs font-semibold text-emerald-800">Realiza el traslado y súbelo aquí:</p>
            <input
              name="trn"
              placeholder="Número TRN (ej. TRN-0036871)"
              required
              className="w-full text-sm border border-gray-300 rounded-md px-3 py-2"
            />
            <input
              name="archivo"
              type="file"
              accept="application/pdf,image/*"
              className="w-full text-xs"
            />
            <button className="btn-primary text-xs">Cargar traslado</button>
          </form>
        )}
        {!dev && g.estado === "aprobado" && !esLogistica && (
          <span className="text-xs text-emerald-700 self-center">✅ Aprobado. Logística realizará el traslado.</span>
        )}

        {!dev && g.estado === "traslado_cargado" && (
          <>
            <form action={revisarTrasladoEnSheet}>
              <Hidden />
              <button className="btn-primary text-xs">Revisar despacho en el Sheet</button>
            </form>
            {esLogistica && (
              <form action={confirmarDespachoManual}>
                <Hidden />
                <button className="btn-ghost text-xs">Marcar despachado (manual)</button>
              </form>
            )}
          </>
        )}

        {!dev && g.estado === "en_transito" && (
          <>
            <form action={revisarTrasladoEnSheet}>
              <Hidden />
              <button className="btn-primary text-xs">Revisar entrega en el Sheet</button>
            </form>
            {esLogistica && (
              <form action={confirmarEntregaManual}>
                <Hidden />
                <button className="btn-ghost text-xs">Confirmar entrega (manual)</button>
              </form>
            )}
          </>
        )}

        {!dev && g.estado === "recibido" && esPlaneacion && (
          <form action={liberar}>
            <Hidden />
            <button className="btn-primary text-xs">Liberar producto</button>
          </form>
        )}
        {!dev && g.estado === "recibido" && !esPlaneacion && (
          <span className="text-xs text-indigo-700 self-center">📦 Entregado. Planeación liberará el producto.</span>
        )}

        {/* --- DEVOLVER: flujo existente --- */}
        {dev && esLogistica && g.estado === "asignado" && (
          <form action={marcarDespachado}>
            <Hidden />
            <button className="btn-primary text-xs">Marcar recogido</button>
          </form>
        )}
        {dev && ["logistica", "planeacion", "admin"].includes(rol) && g.estado === "en_transito" && (
          <form action={confirmarRecepcion}>
            <Hidden />
            <button className="btn-primary text-xs">Confirmar recepción en planta</button>
          </form>
        )}
        {dev && ["logistica", "planeacion", "admin"].includes(rol) && g.estado === "recibido" && (
          <form action={liberar}>
            <Hidden />
            <button className="btn-primary text-xs">Cerrar devolución</button>
          </form>
        )}

        {/* Cierre */}
        {g.estado === "liberado" && (
          <span className="text-xs text-green-600 self-center">
            {dev ? "✓ Devolución recibida en planta" : "✓ Producto disponible en bodega"}
          </span>
        )}

        {esPlaneacion && (
          <form action={eliminarPedido} className="ml-auto">
            <Hidden />
            <button
              className="btn text-xs border border-red-200 text-red-600 hover:bg-red-50"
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
        <div className="fixed inset-0 z-50 bg-black/40 flex items-start md:items-center justify-center p-4 overflow-auto no-print">
          <div className="bg-white rounded-xl w-full max-w-2xl my-8 shadow-xl">
            <div className="printable">
              <div className="p-5 border-b">
                <h3 className="text-lg font-bold text-gray-800">
                  {dev ? "Devolución" : "Pedido"} · {g.bodega}
                </h3>
                <p className="text-sm text-gray-500">
                  {g.ciudad} · Periodo {g.periodo.slice(0, 7)} · {est.label}
                  {g.trn ? ` · TRN ${g.trn}` : ""}
                </p>
              </div>
              <div className="p-5">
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
                    {g.lineas.map((l) => (
                      <tr key={l.articulo} className="border-b border-gray-100">
                        <td className="py-1.5 font-mono text-xs">{l.articulo}</td>
                        <td className="py-1.5">{l.descripcion}</td>
                        <td className="py-1.5 text-right">{num(l.cantidad)}</td>
                        <td className="py-1.5 text-right">{l.kg > 0 ? nf1.format(l.kg) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="font-semibold">
                    <tr className="border-t-2">
                      <td className="py-2" colSpan={2}>
                        Total ({g.lineas.length} SKU)
                      </td>
                      <td className="py-2 text-right">{num(g.totalCantidad)}</td>
                      <td className="py-2 text-right text-brand">{nf1.format(g.totalKilos)} kg</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
            <div className="p-4 border-t flex justify-end gap-2 no-print">
              <button type="button" onClick={() => setAbierto(false)} className="btn-ghost">
                Cerrar
              </button>
              <button type="button" onClick={() => window.print()} className="btn-primary">
                Imprimir / PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
