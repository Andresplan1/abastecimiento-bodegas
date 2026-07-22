"use client";

import { useRouter } from "next/navigation";
import type { Bodega } from "@/lib/types";

export default function PeriodoBodegaSelector({
  bodegas,
  bodegaId,
  periodo,
  basePath,
}: {
  bodegas: Bodega[];
  bodegaId: number;
  periodo: string; // YYYY-MM-DD
  basePath: string;
}) {
  const router = useRouter();
  const mes = periodo.slice(0, 7);

  function go(nb: number, nm: string) {
    router.push(`${basePath}?bodega=${nb}&periodo=${nm}-01`);
  }

  return (
    <div className="flex flex-wrap gap-3">
      <div>
        <label className="label">Bodega externa</label>
        <select className="input min-w-[200px]" value={bodegaId} onChange={(e) => go(Number(e.target.value), mes)}>
          {bodegas.map((b) => (
            <option key={b.id} value={b.id}>
              {b.nombre}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Periodo</label>
        <input
          type="month"
          className="input"
          value={mes}
          onChange={(e) => e.target.value && go(bodegaId, e.target.value)}
        />
      </div>
    </div>
  );
}
