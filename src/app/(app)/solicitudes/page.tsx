import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SectionCard, Ayuda } from "@/components/ui";
import { num } from "@/lib/format";
import { crearSolicitud, cancelarSolicitud } from "./actions";

export const dynamic = "force-dynamic";

const ESTADO: Record<string, { label: string; clase: string }> = {
  pendiente: { label: "Pendiente", clase: "bg-amber-100 text-amber-800" },
  incluida: { label: "Incluida en el envío", clase: "bg-green-100 text-green-700" },
  rechazada: { label: "Rechazada", clase: "bg-red-100 text-red-700" },
};

export default async function SolicitudesPage() {
  await requireRole(["vendedor", "admin", "planeacion", "logistica"]);
  const supabase = createClient();

  const [bodegasRes, prodRes, misRes] = await Promise.all([
    supabase.from("bodegas").select("id, nombre").eq("es_externa", true).order("nombre"),
    supabase.from("productos").select("articulo, descripcion").order("articulo").limit(6000),
    supabase
      .from("solicitudes_comercial")
      .select("id, bodega_id, articulo, cantidad, motivo, periodo, estado, creado_at")
      .order("creado_at", { ascending: false })
      .limit(100),
  ]);
  const bodegas = (bodegasRes.data ?? []) as { id: number; nombre: string }[];
  const productos = (prodRes.data ?? []) as { articulo: string; descripcion: string | null }[];
  const mias = (misRes.data ?? []) as any[];
  const nombreBodega = new Map(bodegas.map((b) => [b.id, b.nombre]));
  const descProd = new Map(productos.map((p) => [p.articulo, p.descripcion ?? ""]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Solicitar productos</h1>
        <p className="page-desc">
          Pide productos puntuales para una bodega por una negociación específica. Planeación recibe la solicitud y
          la incluye en el próximo abastecimiento de esa bodega.
        </p>
      </div>

      <Ayuda titulo="Cómo pedir">
        <p>
          Elige la <b>bodega</b> a la que debe llegar, el <b>producto</b> y la <b>cantidad</b>, y explica brevemente el
          motivo (la negociación o el cliente). Puedes crear varias solicitudes, una por producto.
        </p>
      </Ayuda>

      {bodegasRes.error ? (
        <SectionCard titulo="Pendiente de migración">
          <p className="text-sm text-gray-600">
            Ejecuta la migración <code>2026-11_solicitudes_comercial.sql</code> en Supabase para habilitar esta pantalla.
          </p>
        </SectionCard>
      ) : (
        <SectionCard titulo="Nueva solicitud">
          <form action={crearSolicitud} className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="label">Bodega (a dónde debe llegar)</label>
              <select name="bodega_id" className="input" required defaultValue="">
                <option value="" disabled>
                  Elige una bodega…
                </option>
                {bodegas.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Producto (código o nombre)</label>
              <input
                name="articulo"
                className="input w-full"
                list="lista-productos"
                placeholder="Escribe y elige de la lista…"
                required
              />
              <datalist id="lista-productos">
                {productos.map((p) => (
                  <option key={p.articulo} value={p.articulo}>
                    {p.articulo} — {p.descripcion}
                  </option>
                ))}
              </datalist>
            </div>
            <div>
              <label className="label">Cantidad (unidades)</label>
              <input name="cantidad" type="number" step="any" min="0" className="input" required />
            </div>
            <div>
              <label className="label">Mes deseado (opcional)</label>
              <input name="periodo" type="month" className="input" />
            </div>
            <div className="md:col-span-2">
              <label className="label">Motivo / negociación</label>
              <textarea name="motivo" rows={2} className="input w-full" placeholder="Ej: cliente nuevo, negociación puntual, pedido especial…" />
            </div>
            <div className="md:col-span-2">
              <button className="btn-primary" type="submit">
                Enviar solicitud a planeación
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      <SectionCard titulo="Mis solicitudes">
        {mias.length === 0 ? (
          <p className="text-sm text-gray-500">Aún no has creado solicitudes.</p>
        ) : (
          <div className="overflow-auto border border-gray-100 rounded-lg">
            <table className="w-full text-sm">
              <thead className="text-left text-gray-500 border-b sticky top-0 bg-gray-50">
                <tr>
                  <th className="px-3 py-2">Fecha</th>
                  <th className="px-3 py-2">Bodega</th>
                  <th className="px-3 py-2">Producto</th>
                  <th className="px-3 py-2 text-right">Cantidad</th>
                  <th className="px-3 py-2">Motivo</th>
                  <th className="px-3 py-2">Estado</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {mias.map((s) => {
                  const e = ESTADO[s.estado] ?? ESTADO.pendiente;
                  return (
                    <tr key={s.id} className="border-t border-gray-100">
                      <td className="px-3 py-1.5 whitespace-nowrap">{String(s.creado_at).slice(0, 10)}</td>
                      <td className="px-3 py-1.5">{nombreBodega.get(s.bodega_id) ?? s.bodega_id}</td>
                      <td className="px-3 py-1.5">
                        <span className="codigo">{s.articulo}</span>
                        <br />
                        <span className="text-gray-700">{descProd.get(s.articulo)}</span>
                      </td>
                      <td className="px-3 py-1.5 text-right tnum">{num(s.cantidad)}</td>
                      <td className="px-3 py-1.5 max-w-[22ch] truncate" title={s.motivo ?? ""}>
                        {s.motivo}
                      </td>
                      <td className="px-3 py-1.5">
                        <span className={`badge ${e.clase}`}>{e.label}</span>
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        {s.estado === "pendiente" && (
                          <form action={cancelarSolicitud}>
                            <input type="hidden" name="id" value={s.id} />
                            <button className="text-sm text-gray-500 underline hover:text-rojo">Cancelar</button>
                          </form>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
