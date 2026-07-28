"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SyncInventarioBtn({
  endpoint = "/api/sync-inventario",
  label = "Sincronizar desde Drive",
}: {
  endpoint?: string;
  label?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function sync() {
    setLoading(true);
    setMsg(null);
    try {
      const res = await fetch(endpoint, { method: "POST" });
      const j = await res.json();
      if (j.ok) {
        setMsg(`✓ Actualizado (${j.filas} ítems) desde ${j.archivo}`);
        router.refresh();
      } else {
        setMsg(`✗ ${j.error}`);
      }
    } catch (e: any) {
      setMsg(`✗ ${e?.message ?? "Error"}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <button onClick={sync} disabled={loading} className="btn-ghost text-xs">
        {loading ? "Sincronizando…" : label}
      </button>
      {msg && <span className="text-xs text-gray-500">{msg}</span>}
    </div>
  );
}
