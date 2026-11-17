import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { SectionCard, Ayuda } from "@/components/ui";
import { agregarSku, eliminarSku } from "./actions";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function CatalogoPage({
  searchParams,
}: {
  searchParams: { bodega?: string; q?: string };
}) {
  await requireRole(["admin", "logistica", "planeacion"]);
  const admin = createAdminClient();

  const { data: bodData } = await admin
    .from("bodegas")
    .select("id, nombre")
    .eq("es_externa", true)
    .order("nombre");
  const bodegas = (bodData ?? []) as { id: number; nombre: string }[];
  const bodegaId = Number(searchParams.bodega) || bodegas[0]?.id;
  const q = (searchParams.q || "").trim();

  // total de SKUs de la bodega
  const { count: total } = await admin
    .from("bodega_catalogo")
    .select("id", { count: "exact", head: true })
    .eq("bodega_id", bodegaId);

  // lista (filtrada por búsqueda), limitada
  let query = admin
    .from("bodega_catalogo")
    .select("id, articulo, activo")
    .eq("bodega_id", bodegaId)
    .order("articulo")
    .limit(300);
  if (q) query = query.ilike("articulo", `%${q.toUpperCase()}%`);
  const { data: skuData } = await query;
  const skus = (skuData ?? []) as { id: number; articulo: string; activo: boolean }[];

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Catálogo por bodega</h1>
        <p className="text-gray-600 mt-1">
          Qué productos (SKU) maneja normalmente cada bodega externa. Se usa para saber si un pedido salió de Ibagué
          porque la externa <b>no manejaba</b> el producto (Motivo 1).
        </p>
      </div>

      <Ayuda titulo="De dónde salió esta lista">
        Se derivó del inventario histórico (lo que cada bodega ha tenido en stock). Aquí puedes agregar o quitar SKUs a
        mano cuando sea necesario.
      </Ayuda>

      {/* Selector de bodega */}
      <form className="flex flex-col sm:flex-row gap-2 items-stretch">
        <select name="bodega" className="input flex-1" defaultValue={bodegaId}>
          {bodegas.map((b) => (
            <option key={b.id} value={b.id}>{b.nombre}</option>
          ))}
        </select>
        <input name="q" className="input flex-1" placeholder="Buscar SKU…" defaultValue={q} />
        <button className="btn-ghost sm:flex-none" type="submit">Ver</button>
      </form>

      <SectionCard titulo="Agregar SKU a esta bodega">
        <form action={agregarSku} className="flex flex-col sm:flex-row gap-2 items-stretch">
          <input type="hidden" name="bodega_id" value={bodegaId} />
          <input name="articulos" className="input flex-1" placeholder="Ej.: A11-001, A11-002 (varios separados por coma)" required />
          <button className="btn-primary-lg sm:flex-none" type="submit">Agregar</button>
        </form>
      </SectionCard>

      <SectionCard titulo={`SKUs de la bodega · ${total ?? 0} en total${q ? ` · filtrando "${q}"` : ""}`}>
        {skus.length === 0 ? (
          <p className="text-gray-500">{q ? "Ningún SKU coincide con la búsqueda." : "Esta bodega no tiene SKUs en el catálogo."}</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {skus.map((s) => (
                <span key={s.id} className="inline-flex items-center gap-2 bg-brand/10 text-brand-dark rounded-full pl-3 pr-1.5 py-1 text-sm font-medium">
                  {s.articulo}
                  <form action={eliminarSku}>
                    <input type="hidden" name="id" value={s.id} />
                    <button type="submit" aria-label="Quitar" title="Quitar"
                      className="w-5 h-5 rounded-full bg-white/70 hover:bg-rojo hover:text-white text-gray-500 leading-none font-bold">×</button>
                  </form>
                </span>
              ))}
            </div>
            {(total ?? 0) > skus.length && !q && (
              <p className="text-xs text-gray-500 mt-3">Mostrando {skus.length} de {total}. Usa el buscador para encontrar un SKU específico.</p>
            )}
          </>
        )}
      </SectionCard>
    </div>
  );
}
