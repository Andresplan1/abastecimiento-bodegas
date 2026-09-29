"use server";

import { createClient } from "@/lib/supabase/server";
import type { SerieStats, DetalleClientes } from "@/lib/detalle-types";

// --- utilidades de estadística (mismas fórmulas del modelo EOQ) ---------------
function avg(a: number[]): number {
  return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
}
function stdevSample(a: number[]): number {
  if (a.length < 2) return 0;
  const m = avg(a);
  const v = a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1);
  return Math.sqrt(v);
}
const last = (arr: number[], n: number) => arr.slice(Math.max(0, arr.length - n));

async function codigoDeBodega(supabase: ReturnType<typeof createClient>, bodegaId: number) {
  const { data } = await supabase.from("bodegas").select("codigo").eq("id", bodegaId).single();
  return (data as any)?.codigo as string | undefined;
}

// Últimos 12 meses (periodos) presentes en ventas_detalle, en orden ascendente.
async function ultimosMeses(supabase: ReturnType<typeof createClient>): Promise<string[]> {
  const { data } = await supabase
    .from("ventas_detalle")
    .select("periodo")
    .order("periodo", { ascending: false })
    .limit(4000);
  const set = Array.from(new Set((data ?? []).map((r: any) => String(r.periodo))));
  set.sort(); // ascendente
  return set.slice(-12);
}

// Serie de consumo (12 meses) + estadísticas para un artículo en una bodega.
export async function serieYStats(bodegaId: number, articulo: string): Promise<SerieStats> {
  const supabase = createClient();
  const codigo = await codigoDeBodega(supabase, bodegaId);
  const meses = await ultimosMeses(supabase);
  if (!codigo || meses.length === 0)
    return { meses: [], valores: [], promedio: 0, promedioMovil: 0, ponderado: 0, cv: 0, desvest: 0 };

  const { data } = await supabase
    .from("ventas_detalle")
    .select("periodo, cantidad")
    .eq("codigo", codigo)
    .eq("articulo", articulo)
    .in("periodo", meses);

  const mapv = new Map<string, number>();
  (data ?? []).forEach((r: any) => mapv.set(String(r.periodo), Number(r.cantidad) || 0));
  const valores = meses.map((m) => mapv.get(m) ?? 0);

  const n = valores.length;
  const promedio = avg(last(valores, 10));
  const promedioMovil = avg(last(valores, 7));
  const m10 = valores[n - 1] ?? 0;
  const m9 = valores[n - 2] ?? 0;
  const m8 = valores[n - 3] ?? 0;
  const ponderado = m10 * 0.5 + m9 * 0.3 + m8 * 0.2;
  const desvest = stdevSample(last(valores, 5));
  const cv = promedio > 0 ? desvest / promedio : 0;

  return { meses, valores, promedio, promedioMovil, ponderado, cv, desvest };
}

// Movimiento del artículo por cliente (12 meses), para la ventana de detalle.
export async function detalleClientes(bodegaId: number, articulo: string): Promise<DetalleClientes> {
  const supabase = createClient();
  const codigo = await codigoDeBodega(supabase, bodegaId);
  const meses = await ultimosMeses(supabase);
  if (!codigo || meses.length === 0) return { meses: [], filas: [] };

  const { data } = await supabase
    .from("ventas_detalle_cliente")
    .select("periodo, cliente, cantidad")
    .eq("codigo", codigo)
    .eq("articulo", articulo)
    .in("periodo", meses);

  const idx = new Map(meses.map((m, i) => [m, i]));
  const porCliente = new Map<string, number[]>();
  (data ?? []).forEach((r: any) => {
    const cli = r.cliente || "(sin cliente)";
    if (!porCliente.has(cli)) porCliente.set(cli, new Array(meses.length).fill(0));
    const i = idx.get(String(r.periodo));
    if (i != null) porCliente.get(cli)![i] += Number(r.cantidad) || 0;
  });

  const filas = Array.from(porCliente.entries())
    .map(([cliente, valores]) => ({ cliente, valores, total: valores.reduce((a, b) => a + b, 0) }))
    .filter((f) => f.total > 0)
    .sort((a, b) => b.total - a.total);

  return { meses, filas };
}
