import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { SectionCard, Ayuda } from "@/components/ui";
import { agregarCiudades, eliminarCiudad } from "./actions";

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
