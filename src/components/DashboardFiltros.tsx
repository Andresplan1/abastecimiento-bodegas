"use client";

import { useRouter, useSearchParams } from "next/navigation";
import type { Bodega } from "@/lib/types";

export default function DashboardFiltros({
  bodegas,
  anios,
}: {
  bodegas: Bodega[];
  anios: number[];
}) {
  const router = useRouter();
  const sp = useSearchParams();
  const bodega = sp.get("bodega") ?? "";
  const anio = sp.get("anio") ?? "";

  function set(key: string, value: string) {
    const params = new URLSearchParams(sp.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    router.push(`/dashboard?${params.toString()}`);
  }

  return (
    <div className="flex flex-wrap gap-3">
      <div>
        <label className="label">Bodega externa</label>
        <select className="input min-w-[200px]" value={bodega} onChange={(e) => set("bodega", e.target.value)}>
          {bodegas.map((b) => (
            <option key={b.id} value={b.id}>
              {b.nombre}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Desde el año</label>
        <select className="input" value={anio} onChange={(e) => set("anio", e.target.value)}>
          <option value="">Todo el histórico</option>
          {anios.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
