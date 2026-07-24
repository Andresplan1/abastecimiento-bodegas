"use client";

import { useRouter, useSearchParams } from "next/navigation";
import type { Bodega } from "@/lib/types";

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

export default function ResumenFiltros({ bodegas, anios }: { bodegas: Bodega[]; anios: number[] }) {
  const router = useRouter();
  const sp = useSearchParams();
  const bodega = sp.get("bodega") ?? "";
  const anio = sp.get("anio") ?? "";
  const mes = sp.get("mes") ?? "";

  function set(key: string, value: string) {
    const p = new URLSearchParams(sp.toString());
    if (value) p.set(key, value);
    else p.delete(key);
    router.push(`/dashboard?${p.toString()}`);
  }

  return (
    <div className="flex flex-wrap gap-3">
      <div>
        <label className="label">Bodega</label>
        <select className="input min-w-[190px]" value={bodega} onChange={(e) => set("bodega", e.target.value)}>
          <option value="">Todas las externas</option>
          {bodegas.map((b) => (
            <option key={b.id} value={b.id}>
              {b.nombre}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Año</label>
        <select className="input" value={anio} onChange={(e) => set("anio", e.target.value)}>
          <option value="">Todos</option>
          {anios.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Mes</label>
        <select className="input" value={mes} onChange={(e) => set("mes", e.target.value)}>
          <option value="">Todos</option>
          {MESES.map((m, i) => (
            <option key={m} value={i + 1}>
              {m}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
