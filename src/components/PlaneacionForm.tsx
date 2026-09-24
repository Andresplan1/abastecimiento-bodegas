"use client";

import { useState } from "react";
import { num, nf1 } from "@/lib/format";
import { guardarBorrador, enviarAAprobacion } from "@/app/(app)/planeacion/actions";

interface Fila {
  articulo: string;
  descripcion: string | null;
  abc: string | null;
  prom_mensual: number | null;
  inventario_actual: number | null;
  sugerido_abastecer: number | null;
  asignada_actual: number | null;
}

export default function PlaneacionForm({
  filas,
  periodo,
  bodegaId,
}: {
  filas: Fila[];
  periodo: string;
  bodegaId: number;
}) {
  const [q, setQ] = useState("");
  const [enviando, setEnviando] = useState(false);
  const f = filas.filter(
    (r) =>
      r.articulo.toLowerCase().includes(q.toLowerCase()) ||
      (r.descripcion ?? "").toLowerCase().includes(q.toLowerCase())
  );

  return (
    <form>
      <input type="hidden" name="periodo" value={periodo} />
      <input type="hidden" name="bodega_id" value={bodegaId} />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <input
          className="input max-w-sm"
          placeholder="Buscar producto…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="flex gap-2">
          <button
            formAction={guardarBorrador}
            className="btn-ghost"
            onClick={() => setEnviando(false)}
          >
            Guardar borrador
          </button>
          <button
            formAction={enviarAAprobacion}
            className="btn-primary"
            onClick={() => setEnviando(true)}
          >
            Enviar a aprobación
          </button>
        </div>
      </div>

      <div className="overflow-auto max-h-[560px] border border-gray-100 rounded-lg">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 border-b sticky top-0 bg-gray-50 z-10">
            <tr>
              <th className="py-2 px-3">Producto</th>
              <th className="py-2 px-3 text-center">ABC</th>
              <th className="py-2 px-3 text-right">Prom/mes</th>
              <th className="py-2 px-3 text-right">Inv. actual</th>
              <th className="py-2 px-3 text-right">Sugerido</th>
              <th className="py-2 px-3 text-right">A enviar</th>
            </tr>
          </thead>
          <tbody>
            {f.map((r) => (
              <tr key={r.articulo} className="border-b border-gray-50 hover:bg-gray-50">
                <td className="py-1.5 px-3">
                  <span className="font-mono text-xs text-gray-500">{r.articulo}</span>
                  <br />
                  <span className="text-gray-800">{r.descripcion}</span>
                </td>
                <td className="py-1.5 px-3 text-center">{r.abc ?? "—"}</td>
                <td className="py-1.5 px-3 text-right">{nf1.format(Number(r.prom_mensual ?? 0))}</td>
                <td className="py-1.5 px-3 text-right">{num(r.inventario_actual)}</td>
                <td className="py-1.5 px-3 text-right text-brand font-medium">{num(r.sugerido_abastecer)}</td>
                <td className="py-1.5 px-3 text-right">
                  <input type="hidden" name={`sug::${r.articulo}`} value={Number(r.sugerido_abastecer ?? 0)} />
                  <input
                    name={`art::${r.articulo}`}
                    type="number"
                    step="any"
                    min="0"
                    defaultValue={
                      r.asignada_actual != null ? r.asignada_actual : Number(r.sugerido_abastecer ?? 0)
                    }
                    className="input !py-1 !px-2 w-24 text-right"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-400 mt-2">
        Escribe la cantidad a enviar por producto y usa “Enviar a logística” para notificar por correo. Solo se
        guardan las líneas con cantidad mayor a 0.
      </p>
    </form>
  );
}
