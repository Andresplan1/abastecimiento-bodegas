"use client";

import { useState } from "react";

export default function EoqDescargarBtn() {
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function descargar() {
    setLoading(true);
    setMsg(null);
    try {
      const res = await fetch("/api/eoq", { method: "GET" });
      if (!res.ok) {
        let err = "No se pudo generar el archivo";
        try {
          const j = await res.json();
          err = j.error || err;
        } catch {}
        setMsg(`✗ ${err}`);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const hoy = new Date().toISOString().slice(0, 10);
      a.download = `Modelo_EOQ_${hoy}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMsg("✓ Descarga iniciada");
    } catch (e: any) {
      setMsg(`✗ ${e?.message ?? "Error"}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      <button onClick={descargar} disabled={loading} className="btn-primary text-sm">
        {loading ? "Generando…" : "Descargar Modelo EOQ (Excel)"}
      </button>
      {msg && <span className="text-xs text-gray-500">{msg}</span>}
    </div>
  );
}
