"use client";

import { useState } from "react";
import { num, pct } from "@/lib/format";
import { actualizarCliente } from "@/app/(app)/planeacion/clientes/actions";

export interface Cli {
  id: number;
  cliente: string;
  nit: string | null;
  gal_ibague: number;
  gal_total: number;
  pct_ibague: number | null;
  exclusivo_ibague: boolean;
  ciudades_entrega: string | null;
  min_kilos: number | null;
  notas: string | null;
}

export default function ClientesTabla({ clientes }: { clientes: Cli[] }) {
  const [q, setQ] = useState("");
  const f = clientes.filter(
    (c) =>
      c.cliente.toLowerCase().includes(q.toLowerCase()) ||
      (c.nit ?? "").includes(q) ||
      (c.ciudades_entrega ?? "").toLowerCase().includes(q.toLowerCase())
  );

  return (
    <div>
      <input
        className="input mb-3 max-w-sm"
        placeholder="Buscar cliente, NIT o ciudad…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="overflow-auto max-h-[620px] border border-gray-100 rounded-lg">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 border-b sticky top-0 bg-gray-50 z-10">
            <tr>
              <th className="py-2 px-3">Cliente</th>
              <th className="py-2 px-3 text-right">% Ibagué</th>
              <th className="py-2 px-3">Ciudades de entrega</th>
              <th className="py-2 px-3 text-center">Exclusivo Ibagué</th>
              <th className="py-2 px-3 text-right">Mín. kilos</th>
              <th className="py-2 px-3">Notas</th>
              <th className="py-2 px-3"></th>
            </tr>
          </thead>
          <tbody>
            {f.map((c) => (
              <tr key={c.id} className="border-b border-gray-50 align-top">
                <td className="py-2 px-3">
                  <form action={actualizarCliente} id={`cli-${c.id}`}>
                    <input type="hidden" name="id" value={c.id} />
                  </form>
                  <span className="font-medium text-gray-800">{c.cliente}</span>
                  <br />
                  <span className="text-xs text-gray-400">{c.nit}</span>
                </td>
                <td className="py-2 px-3 text-right">{c.pct_ibague != null ? pct(c.pct_ibague * 100) : "—"}</td>
                <td className="py-2 px-3 text-xs text-gray-600 max-w-[220px]">{c.ciudades_entrega}</td>
                <td className="py-2 px-3 text-center">
                  <input form={`cli-${c.id}`} type="checkbox" name="exclusivo_ibague" defaultChecked={c.exclusivo_ibague} />
                </td>
                <td className="py-2 px-3 text-right">
                  <input
                    form={`cli-${c.id}`}
                    name="min_kilos"
                    type="number"
                    step="any"
                    min="0"
                    defaultValue={c.min_kilos ?? ""}
                    className="input !py-1 !px-2 w-24 text-right"
                    placeholder="—"
                  />
                </td>
                <td className="py-2 px-3">
                  <input
                    form={`cli-${c.id}`}
                    name="notas"
                    defaultValue={c.notas ?? ""}
                    className="input !py-1 !px-2 min-w-[160px]"
                    placeholder="Motivo, condición…"
                  />
                </td>
                <td className="py-2 px-3">
                  <button form={`cli-${c.id}`} className="btn-primary !py-1 !px-2 text-xs">
                    Guardar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-400 mt-2">
        Marca “Exclusivo Ibagué” para los clientes que solo pueden despacharse desde la bodega principal, y define
        su cantidad mínima en kilos. La columna % Ibagué es histórica (referencia).
      </p>
    </div>
  );
}
