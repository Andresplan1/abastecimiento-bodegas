import { createClient } from "@/lib/supabase/server";
import { SectionCard, Kpi } from "@/components/ui";
import ClientesTabla, { type Cli } from "@/components/ClientesTabla";
import Link from "next/link";
import { num } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ClientesPage({ searchParams }: { searchParams: { ver?: string } }) {
  const supabase = createClient();
  const verTodos = searchParams.ver === "todos";

  let query = supabase
    .from("clientes")
    .select("id, cliente, nit, gal_ibague, gal_total, pct_ibague, exclusivo_ibague, ciudades_entrega, min_kilos, notas")
    .order("gal_total", { ascending: false })
    .limit(1000);
  if (!verTodos) query = query.eq("exclusivo_ibague", true);

  const { data, error } = await query;
  const clientes = (data ?? []) as Cli[];

  // Conteo de exclusivos (para KPI) — consulta ligera
  const { count: totalExcl } = await supabase
    .from("clientes")
    .select("id", { count: "exact", head: true })
    .eq("exclusivo_ibague", true);
  const conMin = clientes.filter((c) => c.min_kilos != null).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <p className="text-sm text-gray-500 max-w-2xl">
          Clientes que sí o sí se despachan desde la bodega principal (no pueden abastecerse desde satélites).
          Edita la marca y la cantidad mínima en kilos por cliente.
        </p>
        <div className="flex gap-2">
          <Link
            href="/planeacion/clientes"
            className={`text-xs px-3 py-1.5 rounded-lg border ${
              !verTodos ? "bg-brand text-white border-brand" : "border-gray-300 text-gray-600"
            }`}
          >
            Solo exclusivos
          </Link>
          <Link
            href="/planeacion/clientes?ver=todos"
            className={`text-xs px-3 py-1.5 rounded-lg border ${
              verTodos ? "bg-brand text-white border-brand" : "border-gray-300 text-gray-600"
            }`}
          >
            Ver todos
          </Link>
        </div>
      </div>

      {error ? (
        <SectionCard titulo="Pendiente de migración">
          <p className="text-sm text-gray-600">
            Falta ejecutar <code>2026-07_planeacion.sql</code> y cargar los clientes en Supabase.
          </p>
        </SectionCard>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <Kpi titulo="Clientes exclusivos de Ibagué" valor={num(totalExcl ?? 0)} />
            <Kpi titulo={verTodos ? "Clientes mostrados" : "Exclusivos mostrados"} valor={num(clientes.length)} />
            <Kpi titulo="Con mínimo en kilos definido" valor={num(conMin)} color="text-green-600" />
          </div>

          <SectionCard titulo={verTodos ? "Todos los clientes" : "Clientes exclusivos de Ibagué"}>
            <ClientesTabla clientes={clientes} />
          </SectionCard>
        </>
      )}
    </div>
  );
}
