"use client";

import { useState } from "react";
import { ESTADOS } from "@/lib/types";
import type { EstadoAsignacion, Rol } from "@/lib/types";
import { num, nf1 } from "@/lib/format";
import {
  marcarDespachado,
  confirmarRecepcion,
  liberar,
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

  const puedeDespachar = ["logistica", "admin"].includes(rol);
  const puedeRecibir = dev ? ["logistica", "planeacion", "admin"].includes(rol) : ["jefe_bodega", "admin"].includes(rol);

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

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => setAbierto(true)} className="btn-ghost text-xs">
          Ver detalle del pedido
        </button>
        {puedeDespachar && g.estado === "asignado" && (
          <form action={marcarDespachado}>
            <Hidden />
            <button className="btn-primary text-xs">{dev ? "Marcar recogido" : "Marcar despachado"}</button>
          </form>
        )}
        {puedeRecibir && g.estado === "en_transito" && (
          <form action={confirmarRecepcion}>
            <Hidden />
            <button className="btn-primary text-xs">{dev ? "Confirmar recepción en planta" : "Confirmar recepción"}</button>
          </form>
        )}
        {puedeRecibir && g.estado === "recibido" && (
          <form action={liberar}>
            <Hidden />
            <button className="btn-primary text-xs">{dev ? "Cerrar devolución" : "Liberar producto"}</button>
          </form>
        )}
        {g.estado === "liberado" && (
          <span className="text-xs text-green-600 self-center">
            {dev ? "✓ Devolución recibida en planta" : "✓ Producto disponible en bodega"}
          </span>
        )}
        {(rol === "admin" || rol === "planeacion") && (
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
