"use client";

import { useRouter, useSearchParams } from "next/navigation";
import type { Bodega } from "@/lib/types";

export default function BodegaSelector({
  bodegas,
  basePath,
  label = "Bodega satélite",
}: {
  bodegas: Bodega[];
  basePath: string;
  label?: string;
}) {
  const router = useRouter();
  const sp = useSearchParams();
  const bodega = sp.get("bodega") ?? String(bodegas[0]?.id ?? "");

  return (
    <div>
      <label className="label">{label}</label>
      <select
        className="input min-w-[200px]"
        value={bodega}
        onChange={(e) => router.push(`${basePath}?bodega=${e.target.value}`)}
      >
        {bodegas.map((b) => (
          <option key={b.id} value={b.id}>
            {b.nombre}
          </option>
        ))}
      </select>
    </div>
  );
}
