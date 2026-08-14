"use client";

import { useRef } from "react";
import type { Bodega } from "@/lib/types";
import { registrarMotivo } from "@/app/(app)/dashboard/motivos/actions";

export const MOTIVOS = [
  "Revisar inventario area Comercial",
  "No habia producto disponible en la Bodega",
  "Otros",
];

export default function MotivoForm({ bodegas }: { bodegas: Bodega[] }) {
  const ref = useRef<HTMLFormElement>(null);
  const hoy = new Date().toISOString().slice(0, 10);

  async function action(formData: FormData) {
    await registrarMotivo(formData);
    ref.current?.reset();
  }

  return (
    <form ref={ref} action={action} className="grid md:grid-cols-3 gap-3">
      <div>
        <label className="label">Fecha</label>
        <input type="date" name="fecha" defaultValue={hoy} className="input" required />
      </div>
      <div>
        <label className="label">Bodega externa</label>
        <select name="bodega_id" className="input" defaultValue="">
          <option value="">— Selecciona —</option>
          {bodegas.map((b) => (
            <option key={b.id} value={b.id}>
              {b.nombre}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Ciudad / zona requerida</label>
        <input name="ciudad_entrega" className="input" placeholder="Ej: Palmira" />
      </div>
      <div>
        <label className="label">Motivo</label>
        <select name="motivo" className="input" defaultValue={MOTIVOS[0]} required>
          {MOTIVOS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Cliente (opcional)</label>
        <input name="cliente" className="input" />
      </div>
      <div>
        <label className="label">Kilos afectados (opcional)</label>
        <input name="kilos" type="number" step="any" min="0" className="input" />
      </div>
      <div className="md:col-span-3">
        <label className="label">Detalle (opcional)</label>
        <input name="detalle" className="input" placeholder="Descripción del caso…" />
      </div>
      <div className="md:col-span-3 text-right">
        <button className="btn-primary">Registrar motivo</button>
      </div>
    </form>
  );
}
