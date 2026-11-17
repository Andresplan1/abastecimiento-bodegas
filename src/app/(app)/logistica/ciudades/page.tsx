import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { SectionCard, Ayuda } from "@/components/ui";
import { agregarCiudades, eliminarCiudad, asignarCiudadesDeOrigen, ciudadesDetectadas } from "./actions";

export const dynamic = "force-dynamic";

export default async function CiudadesPage() {
  await requireRole(["logistica", "admin"]);
  const admin = createAdminClient();

  const [{ data: bodegasData }, { data: ciudadesData }] = await Promise.all([
    admin.from("bodegas").select("id, nombre").eq("es_externa", true).order("nombre"),
    admin.from("bodega_ciudades").select("id, bodega_id, ciudad").order("ciudad"),
  ]);
  const bodegas = (bodegasData ?? []) as { id: number; nombre: string }[];
  const ciudades = (ciudadesData ?? []) as { id: number; bodega_id: number; ciudad: string }[];

  // Ciudades detectadas en los despachos reales, agrupadas por bodega de origen.
  let detectadas: Awaited<ReturnType<typeof ciudadesDetectadas>> = [];
  try {
    detectadas = await ciudadesDetectadas();
  } catch {
    detectadas = [];
  }

  const porBodega = new Map<number, { id: number; ciudad: string }[]>();
  for (const c of ciudades) {
    if (!porBodega.has(c.bodega_id)) porBodega.set(c.bodega_id, []);
    porBodega.get(c.bodega_id)!.push({ id: c.id, ciudad: c.ciudad });
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Ciudades de entrega por bodega</h1>
        <p className="text-gray-600 mt-1">
          Algunas bodegas de despacho (por ejemplo <b>OL&amp;T Bogotá</b>) se abastecen para enviar producto a
          ciertas ciudades. Cuando una bodega tiene ciudades aquí, su <b>consumo del mes</b> y el <b>modelo EOQ</b> se
          calculan con las ventas entregadas a esas ciudades.
        </p>
      </div>

      <Ayuda titulo="¿Cómo agregar ciudades?">
        Escribe el nombre de la ciudad y presiona <b>Agregar</b>. Puedes escribir varias a la vez, separadas por
        comas o una por línea. Si una bodega no tiene ninguna ciudad, su consumo se calcula como siempre (por sus
        propias ventas).
      </Ayuda>

      <a href="/api/ciudades-export" className="btn-ghost inline-flex w-full sm:w-auto justify-center">
        ⬇️ Descargar Excel (una pestaña por bodega)
      </a>

      {detectadas.length > 0 && (
        <SectionCard titulo="Detectar ciudades desde los despachos reales">
          <div className="space-y-4">
            <p className="text-gray-600">
              Estas son las ciudades a las que <b>realmente se ha despachado</b> desde cada bodega, según el
              histórico de despachos. Revisa cada grupo y presiona <b>Asignar</b> para cargarlas a la bodega
              correcta (por ejemplo, lo despachado desde <i>Cali</i> va a OL&amp;T Cali o Equitel Cali). No se
              borra nada de lo que ya tengas: solo se agregan las que falten.
            </p>
            {detectadas.map((d) => (
              <div key={d.origen} className="rounded-2xl border-2 border-gray-200 p-4">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 mb-2">
                  <span className="text-lg font-bold text-gray-800">Despachos desde: {d.origen}</span>
                  <span className="text-gray-500">
                    ({d.ciudad_bodega || "—"}) · {d.ciudades.length} ciudad{d.ciudades.length === 1 ? "" : "es"}
                  </span>
                </div>
                <p className="text-gray-600 text-sm mb-3">
                  {d.ciudades.map((c) => c.ciudad).join(", ")}
                </p>
                <form action={asignarCiudadesDeOrigen} className="flex flex-col sm:flex-row gap-2 items-stretch">
                  <input type="hidden" name="origen" value={d.origen} />
                  <select name="bodega_id" className="input flex-1" required defaultValue="">
                    <option value="" disabled>
                      Asignar estas ciudades a…
                    </option>
                    {bodegas.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nombre}
                      </option>
                    ))}
                  </select>
                  <button className="btn-primary-lg sm:flex-none" type="submit">
                    Asignar
                  </button>
                </form>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {bodegas.map((b) => {
        const lista = porBodega.get(b.id) ?? [];
        return (
          <SectionCard key={b.id} titulo={b.nombre}>
            <div className="space-y-4">
              {lista.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {lista.map((c) => (
                    <span
                      key={c.id}
                      className="inline-flex items-center gap-2 bg-brand/10 text-brand-dark rounded-full pl-4 pr-2 py-1.5 text-base font-medium"
                    >
                      {c.ciudad}
                      <form action={eliminarCiudad}>
                        <input type="hidden" name="id" value={c.id} />
                        <button
                          type="submit"
                          aria-label={`Quitar ${c.ciudad}`}
                          title="Quitar"
                          className="w-6 h-6 rounded-full bg-white/70 hover:bg-rojo hover:text-white text-gray-500 leading-none font-bold"
                        >
                          ×
                        </button>
                      </form>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500">
                  Sin ciudades asignadas — el consumo se calcula por las ventas de esta bodega.
                </p>
              )}

              <form action={agregarCiudades} className="flex flex-col sm:flex-row gap-2 items-stretch">
                <input type="hidden" name="bodega_id" value={b.id} />
                <input
                  name="ciudades"
                  className="input flex-1"
                  placeholder="Ej.: Bogotá, Soacha, Chía…"
                  required
                />
                <button className="btn-primary-lg sm:flex-none" type="submit">
                  Agregar
                </button>
              </form>
            </div>
          </SectionCard>
        );
      })}

      {bodegas.length === 0 && (
        <SectionCard titulo="Sin bodegas externas">
          <p className="text-gray-600">No hay bodegas externas registradas todavía.</p>
        </SectionCard>
      )}
    </div>
  );
}
