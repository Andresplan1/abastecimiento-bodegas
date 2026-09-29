"use client";

import { useState } from "react";
import { num, nf1 } from "@/lib/format";
import { guardarInventario } from "@/app/(app)/inventario/actions";

interface Fila {
  bodega_id: number;
  articulo: string;
  descripcion: string | null;
  cantidad_inventario: number;
  consumo_mensual_und: number;
  dias_inventario: number | null;
}

function colorDias(d: number | null) {
  if (d === null) return "text-gray-400";
  if (d < 15) return "text-red-600 font-semibold";
  if (d < 30) return "text-amber-600 font-medium";
  return "text-green-600";
}

export default function InventarioTabla({
  filas,
  editable,
  fecha,
}: {
  filas: Fila[];
  editable: boolean;
  fecha: string;
}) {
  const [q, setQ] = useState("");
  const f = filas.filter(
    (r) =>
      r.articulo.toLowerCase().includes(q.toLowerCase()) ||
      (r.descripcion ?? "").toLowerCase().includes(q.toLowerCase())
  );

  return (
    <div>
      <input
        className="input mb-3 max-w-sm"
        placeholder="Buscar producto…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="overflow-auto max-h-[560px] border border-gray-100 rounded-lg">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 border-b sticky top-0 bg-gray-50 z-10">
            <tr>
              <th className="py-2 px-3">Producto</th>
              <th className="py-2 px-3 text-right">Disponible</th>
              <th className="py-2 px-3 text-right">Consumo/mes</th>
              <th className="py-2 px-3 text-right">Días inv.</th>
              {editable && <th className="py-2 px-3"></th>}
            </tr>
          </thead>
          <tbody>
            {f.map((r) => (
              <tr key={r.bodega_id + r.articulo} className="border-b border-gray-50 hover:bg-gray-50">
                <td className="py-1.5 px-3">
                  <span className="font-mono text-xs text-gray-500">{r.articulo}</span>
                  <br />
                  <span className="text-gray-800">{r.descripcion}</span>
                </td>
                <td className="py-1.5 px-3 text-right">{num(r.cantidad_inventario)}</td>
                <td className="py-1.5 px-3 text-right">{nf1.format(r.consumo_mensual_und)}</td>
                <td className={`py-1.5 px-3 text-right ${colorDias(r.dias_inventario)}`}>
                  {r.dias_inventario === null ? "—" : nf1.format(r.dias_inventario)}
                </td>
                {editable && (
                  <td className="py-1.5 px-3">
                    <form action={guardarInventario} className="flex items-center gap-1 justify-end">
                      <input type="hidden" name="bodega_id" value={r.bodega_id} />
                      <input type="hidden" name="articulo" value={r.articulo} />
                      <input type="hidden" name="fecha" value={fecha} />
                      <input
                        name="cantidad"
                        type="number"
                        step="any"
                        defaultValue={r.cantidad_inventario}
                        className="input !py-1 !px-2 w-24 text-right"
                      />
                      <button className="btn-primary !py-1 !px-2 text-xs">✓</button>
                    </form>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-400 mt-2">
        Cantidad = inventario <b>disponible</b> (excluye lo comprometido para venta). Días = (disponible / consumo mensual promedio) × 30.
        <span className="text-red-600"> Rojo &lt; 15</span>,
        <span className="text-amber-600"> ámbar &lt; 30</span>,
        <span className="text-green-600"> verde ≥ 30</span> días.
      </p>
    </div>
  );
}
