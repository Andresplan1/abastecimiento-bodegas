import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SectionCard, Kpi } from "@/components/ui";
import Link from "next/link";
import { num } from "@/lib/format";
import { guardarResolucion } from "./actions";

export const dynamic = "force-dynamic";

export default async function CrucePage({ searchParams }: { searchParams: { estado?: string } }) {
  await requireRole(["logistica", "admin"]);
  const supabase = createClient();
  const estado = searchParams.estado || "pendiente";
  const pEstado = estado === "todos" ? null : estado;

  const [{ data, error }, pendRes] = await Promise.all([
    supabase.rpc("rpc_despachos_sin_cruce", { p_estado: pEstado }),
    supabase.rpc("rpc_despachos_sin_cruce", { p_estado: "pendiente" }),
  ]);
  const filas = (data ?? []) as any[];
  const totalPend = (pendRes.data ?? []).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Cruce de pedidos (PV) vs despachos</h1>
        <p className="text-gray-500 text-sm">
          Pedidos despachados cuyo PV <b>no aparece</b> en el reporte de ventas. Revisa cada caso, indica a dónde se
          despachó (ciudad/zona) y adjunta el soporte del pedido (enlace en Drive).
        </p>
      </div>

      {error ? (
        <SectionCard titulo="Pendiente de migración">
          <p className="text-sm text-gray-600">
            Ejecuta <code>2026-08_cruce.sql</code> en Supabase, carga el reporte de ventas (<code>npm run import-seed</code>)
            y sincroniza los despachos.
          </p>
        </SectionCard>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <Kpi titulo="Pedidos sin cruce (pendientes)" valor={num(totalPend ?? 0)} color="text-rojo" />
            <Kpi titulo={estado === "todos" ? "Mostrando todos" : `Mostrando: ${estado}`} valor={num(filas.length)} />
          </div>

          <div className="flex gap-2">
            {["pendiente", "revisado", "todos"].map((e) => (
              <Link
                key={e}
                href={`/logistica/cruce?estado=${e}`}
                className={`text-xs px-3 py-1.5 rounded-lg border capitalize ${
                  estado === e ? "bg-brand text-white border-brand" : "border-gray-300 text-gray-600"
                }`}
              >
                {e}
              </Link>
            ))}
          </div>

          <SectionCard titulo="Pedidos por revisar">
            {filas.length === 0 ? (
              <p className="text-sm text-gray-500">No hay pedidos sin cruce en este estado. 🎉</p>
            ) : (
              <div className="space-y-3">
                {filas.map((f) => (
                  <form
                    key={f.base_pv}
                    action={guardarResolucion}
                    className="border border-gray-200 rounded-lg p-4 grid md:grid-cols-6 gap-3 items-end"
                  >
                    <input type="hidden" name="base_pv" value={f.base_pv} />
                    <div className="md:col-span-2">
                      <p className="text-xs text-gray-400">Pedido (PV)</p>
                      <p className="font-mono text-sm font-semibold">{f.base_pv}</p>
                      <p className="text-xs text-gray-500">
                        {f.origen} · {String(f.fecha ?? "").slice(0, 10)} · {f.cliente}
                      </p>
                    </div>
                    <div>
                      <label className="label">Destino (ciudad/zona)</label>
                      <input name="destino" defaultValue={f.destino ?? f.ciudad_entrega ?? ""} className="input !py-1 !px-2" />
                    </div>
                    <div className="md:col-span-2">
                      <label className="label">Soporte (enlace)</label>
                      <input name="soporte_url" type="url" defaultValue={f.soporte_url ?? ""} placeholder="https://drive…" className="input !py-1 !px-2" />
                    </div>
                    <div>
                      <label className="label">Estado</label>
                      <select name="estado" defaultValue={f.estado ?? "pendiente"} className="input !py-1 !px-2">
                        <option value="pendiente">Pendiente</option>
                        <option value="revisado">Revisado</option>
                      </select>
                    </div>
                    <div className="md:col-span-5">
                      <input name="nota" defaultValue={f.nota ?? ""} placeholder="Nota (opcional)" className="input !py-1 !px-2" />
                    </div>
                    <div className="text-right">
                      <button className="btn-primary text-xs">Guardar</button>
                    </div>
                  </form>
                ))}
              </div>
            )}
          </SectionCard>
        </>
      )}
    </div>
  );
}
