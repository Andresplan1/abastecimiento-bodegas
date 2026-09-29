"use client";

import { agregarContacto, actualizarContacto, eliminarContacto } from "@/app/(app)/admin/bodegas/actions";

interface Contacto {
  id: number;
  nombre: string | null;
  email: string;
  cargo: string | null;
  ambito: string;
  bodega_id: number | null;
  activo: boolean;
}
interface BodegaMin {
  id: number;
  nombre: string;
}

const AMBITO_LABEL: Record<string, string> = {
  todas: "Todas las bodegas",
  equitel: "Solo bodegas Equitel",
  olt: "Solo bodegas OL&T",
  bodega: "Una bodega específica",
};

function SelectAmbito({ value }: { value?: string }) {
  return (
    <select name="ambito" defaultValue={value ?? "todas"} className="input">
      <option value="todas">Todas las bodegas</option>
      <option value="equitel">Solo bodegas Equitel</option>
      <option value="olt">Solo bodegas OL&amp;T</option>
      <option value="bodega">Una bodega específica</option>
    </select>
  );
}

function SelectBodega({ bodegas, value }: { bodegas: BodegaMin[]; value?: number | null }) {
  return (
    <select name="bodega_id" defaultValue={value ?? ""} className="input">
      <option value="">— (solo si elegiste “una bodega”) —</option>
      {bodegas.map((b) => (
        <option key={b.id} value={b.id}>
          {b.nombre}
        </option>
      ))}
    </select>
  );
}

export default function ContactosInfoManager({
  contactos,
  bodegas,
}: {
  contactos: Contacto[];
  bodegas: BodegaMin[];
}) {
  return (
    <div className="space-y-5">
      {/* Agregar nuevo */}
      <form action={agregarContacto} className="rounded-2xl border-2 border-brand/20 bg-brand/5 p-4 space-y-3">
        <p className="font-bold text-brand text-lg">➕ Agregar una persona</p>
        <div className="grid md:grid-cols-2 gap-3">
          <div>
            <label className="label">Nombre</label>
            <input name="nombre" className="input" placeholder="Ej.: Juan Pérez" />
          </div>
          <div>
            <label className="label">Correo</label>
            <input name="email" type="email" required className="input" placeholder="correo@ejemplo.com" />
          </div>
          <div>
            <label className="label">Cargo / rol</label>
            <input name="cargo" className="input" placeholder="Ej.: Líder de logística" />
          </div>
          <div>
            <label className="label">¿De qué envíos recibe copia?</label>
            <SelectAmbito />
          </div>
          <div className="md:col-span-2">
            <label className="label">Si eligió “una bodega específica”, ¿cuál?</label>
            <SelectBodega bodegas={bodegas} />
          </div>
        </div>
        <div>
          <button className="btn-primary">Agregar contacto</button>
        </div>
      </form>

      {/* Lista existente */}
      {contactos.length === 0 ? (
        <p className="text-gray-500 text-base">Todavía no hay contactos. Agrega el primero arriba.</p>
      ) : (
        <div className="space-y-3">
          {contactos.map((c) => (
            <form key={c.id} action={actualizarContacto} className="card p-4">
              <input type="hidden" name="id" value={c.id} />
              <div className="grid md:grid-cols-2 gap-3">
                <div>
                  <label className="label">Nombre</label>
                  <input name="nombre" defaultValue={c.nombre ?? ""} className="input" />
                </div>
                <div>
                  <label className="label">Correo</label>
                  <input name="email" type="email" defaultValue={c.email} required className="input" />
                </div>
                <div>
                  <label className="label">Cargo / rol</label>
                  <input name="cargo" defaultValue={c.cargo ?? ""} className="input" />
                </div>
                <div>
                  <label className="label">¿De qué envíos recibe copia?</label>
                  <SelectAmbito value={c.ambito} />
                </div>
                <div className="md:col-span-2">
                  <label className="label">Bodega específica (si aplica)</label>
                  <SelectBodega bodegas={bodegas} value={c.bodega_id} />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 mt-3">
                <label className="flex items-center gap-2 text-base font-medium">
                  <input type="checkbox" name="activo" defaultChecked={c.activo} className="w-5 h-5" />
                  Activo (recibe correos)
                </label>
                <div className="ml-auto flex gap-2">
                  <button className="btn-primary">Guardar</button>
                </div>
              </div>
              {/* Eliminar (formulario aparte para no chocar con el de guardar) */}
              <div className="mt-2 text-right">
                <button
                  formAction={eliminarContacto}
                  className="btn border-2 border-red-200 text-red-600 hover:bg-red-50"
                  onClick={(e) => {
                    if (!confirm(`¿Eliminar a "${c.nombre || c.email}" de la lista de informados?`)) e.preventDefault();
                  }}
                >
                  Eliminar
                </button>
              </div>
              <p className="text-sm text-gray-400 mt-1">
                Ámbito actual: <b>{AMBITO_LABEL[c.ambito] ?? c.ambito}</b>
              </p>
            </form>
          ))}
        </div>
      )}
    </div>
  );
}
