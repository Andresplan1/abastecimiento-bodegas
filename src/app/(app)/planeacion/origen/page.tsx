import { createClient } from "@/lib/supabase/server";
import type { Bodega } from "@/lib/types";
import { Kpi, SectionCard } from "@/components/ui";
import BodegaSelector from "@/components/BodegaSelector";
import { num, pct } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function OrigenPage({ searchParams }: { searchParams: { bodega?: string } }) {
  const supabase = createClient();
  const { data: bodegasData } = await supabase
    .from("bodegas")
    .select("*")
    .eq("es_externa", true)
    .order("nombre");
  const bodegas = (bodegasData ?? []) as Bodega[];
  const bodegaId = Number(searchParams.bodega) || bodegas[0]?.id;
  const bodegaSel = bodegas.find((b) => b.id === bodegaId);

  const { data, error } = await supabase.rpc("rpc_planeacion_split", { p_bodega: bodegaId, p_meses: 12 });
  const filas = (data ?? []) as any[];

  const galSat = filas.reduce((a, r) => a + Number(r.gal_satelite), 0);
  const galIba = filas.reduce((a, r) => a + Number(r.gal_ibague), 0);
  const galTot = filas.reduce((a, r) => a + Number(r.gal_total), 0);
  const undSat = filas.reduce((a, r) => a + Number(r.und_satelite), 0);
  const undIba = filas.reduce((a, r) => a + Number(r.und_ibague), 0);
  const pctSat = galTot > 0 ? (galSat / galTot) * 100 : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <p className="text-sm text-gray-500 max-w-2xl">
          Para las ciudades que atiende la bodega satélite: cuánto se despachó desde la propia satélite vs. desde
          Planta Ibagué, por SKU (unidades, galones y %). Últimos 12 meses.
        </p>
        <BodegaSelector bodegas={bodegas} basePath="/planeacion/origen" />
      </div>

      {error ? (
        <SectionCard titulo="Pendiente de migración">
          <p className="text-sm text-gray-600">
            Falta ejecutar <code>2026-07_planeacion.sql</code> en Supabase.
          </p>
        </SectionCard>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Kpi titulo="Galones totales a la zona" valor={num(galTot)} />
            <Kpi titulo="% desde la satélite" valor={pct(pctSat)} sub={`${num(galSat)} gal`} color="text-amber-600" />
            <Kpi titulo="% desde Planta Ibagué" valor={pct(100 - pctSat)} sub={`${num(galIba)} gal`} />
            <Kpi titulo="Unidades satélite / Ibagué" valor={`${num(undSat)} / ${num(undIba)}`} />
          </div>

          <SectionCard titulo={`Despachos por SKU a la zona de ${bodegaSel?.nombre ?? ""}`}>
            <div className="overflow-auto max-h-[600px]">
              <table className="w-full text-sm">
                <thead className="text-left text-gray-500 border-b sticky top-0 bg-white">
                  <tr>
                    <th className="py-2 px-2">Producto</th>
                    <th className="py-2 px-2 text-right">Und. satélite</th>
                    <th className="py-2 px-2 text-right">Und. Ibagué</th>
                    <th className="py-2 px-2 text-right">Gal. satélite</th>
                    <th className="py-2 px-2 text-right">Gal. Ibagué</th>
                    <th className="py-2 px-2 text-right">Gal. total</th>
                    <th className="py-2 px-2 text-right">% satélite</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map((r) => (
                    <tr key={r.articulo} className="border-b border-gray-50 hover:bg-gray-50">
                      <td className="py-1.5 px-2">
                        <span className="font-mono text-xs text-gray-500">{r.articulo}</span>
                        <br />
                        <span className="text-gray-800">{r.descripcion}</span>
                      </td>
                      <td className="py-1.5 px-2 text-right">{num(r.und_satelite)}</td>
                      <td className="py-1.5 px-2 text-right">{num(r.und_ibague)}</td>
                      <td className="py-1.5 px-2 text-right text-amber-700">{num(r.gal_satelite)}</td>
                      <td className="py-1.5 px-2 text-right">{num(r.gal_ibague)}</td>
                      <td className="py-1.5 px-2 text-right font-medium">{num(r.gal_total)}</td>
                      <td className="py-1.5 px-2 text-right font-medium">{pct(r.pct_satelite)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-100 font-semibold">
                  <tr>
                    <td className="py-2 px-2">Total</td>
                    <td className="py-2 px-2 text-right">{num(undSat)}</td>
                    <td className="py-2 px-2 text-right">{num(undIba)}</td>
                    <td className="py-2 px-2 text-right">{num(galSat)}</td>
                    <td className="py-2 px-2 text-right">{num(galIba)}</td>
                    <td className="py-2 px-2 text-right">{num(galTot)}</td>
                    <td className="py-2 px-2 text-right">{pct(pctSat)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </SectionCard>
        </>
      )}
    </div>
  );
}
