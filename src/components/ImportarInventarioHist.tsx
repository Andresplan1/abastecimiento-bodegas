"use client";

import { useState } from "react";

type Fila = { archivo: string; fecha?: string; fuente?: string; filas?: number; error?: string };

export default function ImportarInventarioHist() {
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [total, setTotal] = useState(0);
  const [hechos, setHechos] = useState(0);
  const [log, setLog] = useState<Fila[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function iniciar() {
    setRunning(true);
    setDone(false);
    setError(null);
    setLog([]);
    setHechos(0);
    let skip = 0;
    try {
      for (;;) {
        const r = await fetch(`/api/import-inventario-historico?skip=${skip}&take=8`, { cache: "no-store" });
        const j = await r.json();
        if (!r.ok || j.ok === false) throw new Error(j.error || "Error en la importación");
        setTotal(j.total);
        setLog((prev) => [...(j.detalle || []), ...prev].slice(0, 400));
        setHechos((h) => h + (j.procesados || 0));
        if (j.siguiente_skip == null) break;
        skip = j.siguiente_skip;
      }
      setDone(true);
    } catch (e: any) {
      setError(e?.message ?? "Error");
    } finally {
      setRunning(false);
    }
  }

  const pct = total > 0 ? Math.min(100, Math.round((hechos / total) * 100)) : 0;

  return (
    <div className="space-y-4">
      <button className="btn-primary-lg" onClick={iniciar} disabled={running}>
        {running ? `Importando… ${hechos}/${total}` : done ? "Volver a importar" : "Importar histórico de inventario"}
      </button>

      {(running || done) && (
        <div>
          <div className="h-3 w-full rounded-full bg-gray-200 overflow-hidden">
            <div className="h-full bg-brand transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-sm text-gray-600 mt-1">
            {hechos} de {total} archivos {done ? "· ¡Listo!" : "procesándose…"}
          </p>
        </div>
      )}

      {error && <p className="text-rojo font-semibold">{error}</p>}

      {log.length > 0 && (
        <div className="max-h-96 overflow-auto border-2 border-gray-200 rounded-xl text-sm">
          <table className="w-full">
            <thead className="sticky top-0 bg-gray-50 text-gray-500 text-left">
              <tr>
                <th className="px-3 py-2">Archivo</th>
                <th className="px-3 py-2">Fecha asignada</th>
                <th className="px-3 py-2 text-right">Filas</th>
              </tr>
            </thead>
            <tbody>
              {log.map((f, i) => (
                <tr key={i} className="border-t border-gray-100">
                  <td className="px-3 py-1.5">{f.archivo}</td>
                  <td className="px-3 py-1.5">
                    {f.error ? (
                      <span className="text-rojo">{f.error}</span>
                    ) : (
                      <>
                        {f.fecha}
                        {f.fuente === "modificado" && (
                          <span className="ml-1 text-xs text-amber-600">(por fecha de archivo)</span>
                        )}
                      </>
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-right">{f.filas ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
