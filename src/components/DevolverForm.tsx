"use client";

import { useState } from "react";
import { num, money, nf1 } from "@/lib/format";
import { solicitarDevolucion } from "@/app/(app)/planeacion/devolver/actions";

export interface FilaDev {
  articulo: string;
  descripcion: string | null;
  cantidad_inventario: number;
  galones: number;
  valor: number;
  dias_inventario: number | null;
  ultima_venta: string | null;
}

export default function DevolverForm({
  filas,
  periodo,
  bodegaId,
}: {
  filas: FilaDev[];
  periodo: string;
  bodegaId: number;
}) {
  const [q, setQ] = useState("");
  const [cant, setCant] = useState<Record<string, number>>(() => {
    const o: Record<string, number> = {};
    filas.forEach((f) => (o[f.articulo] = Math.round(f.cantidad_inventario)));
    return o;
  });

  const matches = (r: FilaDev) =>
    r.articulo.toLowerCase().includes(q.toLowerCase()) ||
    (r.descripcion ?? "").toLowerCase().includes(q.toLowerCase());

  const totalSel = filas.filter((f) => (cant[f.articulo] ?? 0) > 0).length;

  return (
    <form>
      <input type="hidden" name="periodo" value={periodo} />
      <input type="hidden" name="bodega_id" value={bodegaId} />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <input className="input max-w-sm" placeholder="Buscar SKU o producto…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="flex items-center gap-3">
          <span className="text-sm text-gray-500">{totalSel} productos a devolver</span>
          <button formAction={solicitarDevolucion} className="btn-primary">
            Solicitar devolución
          </button>
        </div>
      </div>

      <div className="overflow-auto max-h-[560px] border border-gray-100 rounded-lg">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 border-b sticky top-0 bg-gray-50 z-10">
            <tr>
              <th className="py-2 px-3">Producto</th>
              <th className="py-2 px-3 text-right">Inventario</th>
              <th className="py-2 px-3 text-right">Días inv.</th>
              <th className="py-2 px-3 text-right">Valor</th>
              <th className="py-2 px-3">Última venta</th>
              <th className="py-2 px-3 text-right">A devolver</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((r) => (
              <tr key={r.articulo} className={`border-b border-gray-50 hover:bg-gray-50 ${matches(r) ? "" : "hidden"}`}>
                <td className="py-1.5 px-3">
                  <span className="font-mono text-xs text-gray-500">{r.articulo}</span>
                  <br />
                  <span className="text-gray-800">{r.descripcion}</span>
                </td>
                <td className="py-1.5 px-3 text-right">{num(r.cantidad_inventario)}</td>
                <td className="py-1.5 px-3 text-right">
                  {r.dias_inventario === null ? (
                    <span className="text-red-500" title="Sin consumo en 12 meses">∞</span>
                  ) : (
                    nf1.format(r.dias_inventario)
                  )}
                </td>
                <td className="py-1.5 px-3 text-right">{money(r.valor)}</td>
                <td className="py-1.5 px-3 text-gray-500">{r.ultima_venta ? String(r.ultima_venta).slice(0, 7) : "Sin registro"}</td>
                <td className="py-1.5 px-3 text-right">
                  <input
                    name={`dev::${r.articulo}`}
                    type="number"
                    step="any"
                    min="0"
                    value={cant[r.articulo] ?? 0}
                    onChange={(e) => setCant((p) => ({ ...p, [r.articulo]: Number(e.target.value) }))}
                    className="input !py-1 !px-2 w-24 text-right"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-400 mt-2">
        Estos productos no han tenido rotación en 8 meses. Define cuánto devolver a la planta principal y usa
        “Solicitar devolución” para iniciar el proceso (se notifica a logística). El seguimiento aparece en la
        pestaña Abastecimiento con la etiqueta “Devolución”. Días ∞ = sin consumo registrado.
      </p>
    </form>
  );
}
