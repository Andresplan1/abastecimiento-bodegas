import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Bodega } from "@/lib/types";
import { SectionCard, Ayuda } from "@/components/ui";
import { num, money } from "@/lib/format";
import Link from "next/link";

export const dynamic = "force-dynamic";

function isoMenosDias(iso: string, dias: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() - dias);
  return d.toISOString().slice(0, 10);
}

export default async function HistoricoInventarioPage({
  searchParams,
}: {
  searchParams: { bodega?: string; q?: string; desde?: string; hasta?: string };
}) {
  const profile = await requireProfile();
  const supabase = createClient();
  // El rol comercial (vendedor) no ve costos, solo cantidades.
  const esComercial = profile.rol === "vendedor";

  const { data: bodegasData } = await supabase.from("bodegas").select("*").order("nombre");
  const bodegas = (bodegasData ?? []) as Bodega[];
  const bodegaId = Number(searchParams.bodega) || bodegas[0]?.id;

  // Última foto disponible para esta bodega (para los valores por defecto del rango).
  const { data: fd } = await supabase
    .from("inventario")
    .select("fecha_snapshot")
    .eq("bodega_id", bodegaId)
    .order("fecha_snapshot", { ascending: false })
    .limit(1);
  const maxFecha = fd?.[0]?.fecha_snapshot ?? new Date().toISOString().slice(0, 10);

  const q = (searchParams.q || "").trim();
  const qSafe = q.replace(/[,()*]/g, " ").trim(); // evita romper el filtro .or()
  const hasta = searchParams.hasta || maxFecha;
  const desde = searchParams.desde || isoMenosDias(hasta, 30);

  // Productos que coinciden con la búsqueda (por código o descripción).
  const MAX_PROD = 30;
  let articulos: string[] = [];
  const descByArt = new Map<string, string>();
  if (qSafe) {
    const { data: prod } = await supabase
      .from("productos")
      .select("articulo, descripcion")
      .or(`articulo.ilike.%${qSafe}%,descripcion.ilike.%${qSafe}%`)
      .order("articulo")
      .limit(MAX_PROD + 1);
    (prod ?? []).forEach((p: any) => {
      articulos.push(p.articulo);
      descByArt.set(p.articulo, p.descripcion ?? "");
    });
  }
  const truncadoProd = articulos.length > MAX_PROD;
  if (truncadoProd) articulos = articulos.slice(0, MAX_PROD);

  // Histórico diario de esos productos en el rango de fechas.
  let rows: any[] = [];
  if (qSafe && articulos.length > 0) {
    const { data } = await supabase
      .from("inventario")
      .select("fecha_snapshot, articulo, cantidad_inventario, cantidad_disponible, galones, costo_total")
      .eq("bodega_id", bodegaId)
      .in("articulo", articulos)
      .gte("fecha_snapshot", desde)
      .lte("fecha_snapshot", hasta)
      .order("articulo")
      .order("fecha_snapshot", { ascending: false })
      .limit(5000);
    rows = data ?? [];
  }

  // Agrupar por producto (manteniendo el orden de artículos).
  const porProd = new Map<string, any[]>();
  for (const r of rows) {
    if (!porProd.has(r.articulo)) porProd.set(r.articulo, []);
    porProd.get(r.articulo)!.push(r);
  }

  const bodegaSel = bodegas.find((b) => b.id === bodegaId);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-3">
          <Link href={`/inventario?bodega=${bodegaId}`} className="text-sm text-gray-500 hover:underline">
            ← Volver a inventario
          </Link>
        </div>
        <h1 className="text-3xl font-bold text-gray-800 mt-1">Histórico de inventario</h1>
        <p className="text-gray-500 text-lg mt-1">
          Cómo ha cambiado el inventario de un producto día a día, en el rango de fechas que elijas.
        </p>
      </div>

      <Ayuda titulo="Cómo usarlo">
        <p>
          Elige la bodega, escribe el <b>código o nombre del producto</b> y el <b>rango de fechas</b>, y pulsa <b>Ver</b>.
          Verás una fila por cada día con foto de inventario. El histórico diario existe para las bodegas externas.
        </p>
      </Ayuda>

      {/* Filtros manuales */}
      <form className="flex flex-wrap items-end gap-2">
        <div>
          <label className="label">Bodega</label>
          <select name="bodega" className="input" defaultValue={bodegaId}>
            {bodegas.map((b) => (
              <option key={b.id} value={b.id}>{b.nombre}</option>
            ))}
          </select>
        </div>
        <div className="grow min-w-[220px]">
          <label className="label">Producto (código o nombre)</label>
          <input name="q" className="input w-full" defaultValue={q} placeholder="Ej: 7GCI1540 o aceite…" />
        </div>
        <div>
          <label className="label">Desde</label>
          <input type="date" name="desde" className="input" defaultValue={desde} />
        </div>
        <div>
          <label className="label">Hasta</label>
          <input type="date" name="hasta" className="input" defaultValue={hasta} />
        </div>
        <button className="btn-primary" type="submit">Ver</button>
      </form>

      {!qSafe ? (
        <SectionCard titulo="Histórico por producto">
          <p className="text-sm text-gray-500">Escribe un producto (código o nombre) y elige el rango de fechas para ver su histórico diario.</p>
        </SectionCard>
      ) : articulos.length === 0 ? (
        <SectionCard titulo="Histórico por producto">
          <p className="text-sm text-gray-500">No hay productos que coincidan con “{q}”.</p>
        </SectionCard>
      ) : rows.length === 0 ? (
        <SectionCard titulo="Histórico por producto">
          <p className="text-sm text-gray-500">
            No hay fotos de inventario para ese producto en {bodegaSel?.nombre} entre {desde} y {hasta}.
          </p>
        </SectionCard>
      ) : (
        <div className="space-y-5">
          {truncadoProd && (
            <p className="text-xs text-amber-600">
              La búsqueda coincide con muchos productos; se muestran los primeros {MAX_PROD}. Afina el texto para ver uno específico.
            </p>
          )}
          {articulos
            .filter((a) => porProd.has(a))
            .map((a) => {
              const serie = porProd.get(a)!;
              return (
                <SectionCard key={a} titulo={`${a} · ${descByArt.get(a) || ""}`}>
                  <div className="overflow-auto max-h-[480px] border border-gray-100 rounded-lg">
                    <table className="w-full text-sm">
                      <thead className="text-left text-gray-500 border-b sticky top-0 bg-gray-50 z-10">
                        <tr>
                          <th className="py-2 px-3">Fecha</th>
                          <th className="py-2 px-3 text-right">Disponible</th>
                          <th className="py-2 px-3 text-right">Inventario total</th>
                          <th className="py-2 px-3 text-right">Galones</th>
                          {!esComercial && <th className="py-2 px-3 text-right">Valor</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {serie.map((r: any, i: number) => (
                          <tr key={i} className="border-b border-gray-50 hover:bg-gray-50">
                            <td className="py-1.5 px-3 whitespace-nowrap">{r.fecha_snapshot}</td>
                            <td className="py-1.5 px-3 text-right">{num(r.cantidad_disponible)}</td>
                            <td className="py-1.5 px-3 text-right">{num(r.cantidad_inventario)}</td>
                            <td className="py-1.5 px-3 text-right">{num(r.galones)}</td>
                            {!esComercial && <td className="py-1.5 px-3 text-right">{money(r.costo_total)}</td>}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-xs text-gray-400 mt-2">{serie.length} día(s) con foto en el rango.</p>
                </SectionCard>
              );
            })}
        </div>
      )}
    </div>
  );
}
