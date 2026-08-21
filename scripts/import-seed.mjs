// =============================================================================
//  Carga inicial de datos en Supabase desde los CSV de supabase/seed/.
//  Uso:
//    1) Ejecuta primero supabase/schema.sql y supabase/functions.sql en Supabase.
//    2) Copia .env.example a .env.local y completa las variables de Supabase.
//    3) node scripts/import-seed.mjs
// =============================================================================
import { createClient } from "@supabase/supabase-js";
import { parse } from "csv-parse/sync";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local");
  process.exit(1);
}
const sb = createClient(URL, KEY, { auth: { persistSession: false } });

const SEED = join(dirname(fileURLToPath(import.meta.url)), "..", "supabase", "seed");
const readCsv = (f) => parse(readFileSync(join(SEED, f)), { columns: true, skip_empty_lines: true });

function n(v) {
  if (v === "" || v === null || v === undefined) return null;
  const x = Number(v);
  return Number.isNaN(x) ? null : x;
}

async function insertBatched(tabla, filas, size = 500, opts = {}) {
  for (let i = 0; i < filas.length; i += size) {
    const lote = filas.slice(i, i + size);
    const q = opts.onConflict
      ? sb.from(tabla).upsert(lote, { onConflict: opts.onConflict })
      : sb.from(tabla).insert(lote);
    const { error } = await q;
    if (error) {
      console.error(`Error insertando en ${tabla} (lote ${i}):`, error.message);
      process.exit(1);
    }
    process.stdout.write(`\r  ${tabla}: ${Math.min(i + size, filas.length)}/${filas.length}`);
  }
  console.log("");
}

async function main() {
  console.log("→ Cargando bodegas…");
  const bodegas = readCsv("bodegas.csv").map((r) => ({
    codigo: r.codigo,
    nombre: r.nombre,
    ciudad: r.ciudad,
    operador: r.operador,
    tipo_origen: r.tipo_origen,
    es_externa: r.es_externa === "True" || r.es_externa === "true",
  }));
  await insertBatched("bodegas", bodegas, 100, { onConflict: "codigo" });

  // Mapa codigo -> id
  const { data: bods } = await sb.from("bodegas").select("id, codigo");
  const bidByCode = Object.fromEntries(bods.map((b) => [b.codigo, b.id]));

  console.log("→ Cargando zonas…");
  const zonas = readCsv("zonas.csv").map((r) => ({ nombre: r.nombre }));
  await insertBatched("zonas", zonas, 200, { onConflict: "nombre" });

  console.log("→ Cargando productos…");
  const productos = readCsv("productos.csv").map((r) => ({
    articulo: r.articulo,
    descripcion: r.descripcion,
    linea: r.linea,
    grupo: r.grupo,
    familia: r.familia,
    unidad_negocio: r.unidad_negocio,
  }));
  await insertBatched("productos", productos, 500, { onConflict: "articulo" });

  console.log("→ Actualizando factores galones/unidad de productos…");
  const factores = readCsv("productos_factores.csv")
    .map((r) => ({ articulo: r.articulo, galones_por_unidad: n(r.galones_por_unidad) }))
    .filter((r) => r.galones_por_unidad != null);
  await insertBatched("productos", factores, 500, { onConflict: "articulo" });

  console.log("→ Cargando ventas mensuales…");
  const ventas = readCsv("ventas_mensuales.csv")
    .map((r) => ({
      periodo: r.periodo,
      bodega_id: bidByCode[r.bodega_codigo],
      articulo: r.articulo,
      ciudad_entrega: r.ciudad_entrega,
      zona: r.zona,
      departamento: r.departamento,
      unidad_negocio: r.unidad_negocio,
      cantidad: n(r.cantidad),
      galones: n(r.galones),
      venta_neta: n(r.venta_neta),
    }))
    .filter((r) => r.bodega_id);
  // Idempotente: se vacía la tabla antes de recargar (evita duplicados al re-importar).
  console.log("   (limpiando ventas_mensuales previas…)");
  await sb.from("ventas_mensuales").delete().gte("id", 0);
  await insertBatched("ventas_mensuales", ventas, 1000);

  console.log("→ Cargando inventario…");
  const inv = readCsv("inventario.csv")
    .map((r) => ({
      fecha_snapshot: r.fecha_snapshot,
      bodega_id: bidByCode[r.bodega_codigo],
      articulo: r.articulo,
      cantidad_inventario: n(r.cantidad_inventario),
      cantidad_disponible: n(r.cantidad_disponible),
      galones: n(r.galones),
      costo_total: n(r.costo_total),
    }))
    .filter((r) => r.bodega_id);
  await insertBatched("inventario", inv, 500, { onConflict: "fecha_snapshot,bodega_id,articulo" });

  console.log("→ Cargando proyección…");
  const proy = readCsv("proyeccion.csv")
    .map((r) => ({
      bodega_id: bidByCode[r.bodega_codigo],
      articulo: r.articulo,
      abc: r.abc,
      meses_con_demanda: n(r.meses_con_demanda),
      demanda_total_und: n(r.demanda_total_und),
      prom_mensual: n(r.prom_mensual),
      prom_ult_3m: n(r.prom_ult_3m),
      desvest: n(r.desvest),
      max_mensual: n(r.max_mensual),
      inventario_actual: n(r.inventario_actual),
      stock_seguridad: n(r.stock_seguridad),
      punto_reorden: n(r.punto_reorden),
      sugerido_abastecer: n(r.sugerido_abastecer),
    }))
    .filter((r) => r.bodega_id);
  await insertBatched("proyeccion", proy, 500, { onConflict: "bodega_id,articulo" });

  console.log("→ Cargando inventario principal (A11-001)…");
  const invPrin = readCsv("inventario_principal.csv").map((r) => ({
    articulo: r.articulo,
    cantidad_disponible: n(r.cantidad_disponible),
    cantidad_inventario: n(r.cantidad_inventario),
    galones: n(r.galones),
    costo_total: n(r.costo_total),
  }));
  await insertBatched("inventario_principal", invPrin, 500, { onConflict: "articulo" });

  console.log("→ Cargando clientes…");
  const clientes = readCsv("clientes.csv").map((r) => ({
    cliente: r.cliente,
    nit: r.nit,
    gal_externa: n(r.gal_externa),
    gal_ibague: n(r.gal_ibague),
    gal_total: n(r.gal_total),
    pct_ibague: n(r.pct_ibague),
    exclusivo_ibague: r.exclusivo_ibague === "1",
    ciudades_entrega: r.ciudades_entrega,
    entrega_en_ciudad_externa: r.entrega_en_ciudad_externa === "1",
  }));
  await insertBatched("clientes", clientes, 500, { onConflict: "cliente,nit" });

  console.log("→ Cargando despachos mensuales (número de envíos)…");
  const despachos = readCsv("despachos_mensuales.csv")
    .map((r) => ({
      periodo: r.periodo,
      bodega_id: bidByCode[r.bodega_codigo],
      unidad_negocio: r.unidad_negocio,
      num_despachos: n(r.num_despachos),
    }))
    .filter((r) => r.bodega_id);
  await sb.from("despachos_mensuales").delete().gte("id", 0);
  await insertBatched("despachos_mensuales", despachos, 1000);

  // Despachos reales (hoja Seguimiento de Entrega). Opcional: solo si existe el CSV.
  try {
    const dreales = readCsv("despachos_reales.csv").map((r) => ({
      periodo: r.periodo,
      origen: r.origen,
      tipo_origen: r.tipo_origen,
      ciudad_bodega: r.ciudad_bodega,
      canal: r.canal,
      ciudad_entrega: r.ciudad_entrega,
      num_despachos: n(r.num_despachos),
      kilos: n(r.kilos),
      tarifa: n(r.tarifa),
      unidades: n(r.unidades),
    }));
    console.log("→ Cargando despachos reales…");
    await sb.from("despachos_reales").delete().gte("id", 0);
    await insertBatched("despachos_reales", dreales, 1000);
  } catch (e) {
    console.log("   (despachos_reales.csv no encontrado, se omite)");
  }

  // PVs del reporte de ventas (para el cruce). Opcional.
  try {
    const vpv = readCsv("ventas_pv.csv").map((r) => ({
      base_pv: r.base_pv,
      pv: r.pv,
      fecha: r.fecha || null,
      cliente: r.cliente,
      nit: r.nit,
      bodega: r.bodega,
      zona: r.zona,
      ciudad: r.ciudad,
      unidad: r.unidad,
    }));
    console.log("→ Cargando PVs del reporte de ventas…");
    await sb.from("ventas_pv").delete().neq("base_pv", "");
    await insertBatched("ventas_pv", vpv, 1000, { onConflict: "base_pv" });
  } catch (e) {
    console.log("   (ventas_pv.csv no encontrado, se omite)");
  }

  // Ventas por SKU/bodega/mes (para el modelo EOQ). Opcional.
  try {
    const vd = readCsv("ventas_detalle.csv").map((r) => ({
      periodo: r.periodo,
      codigo: r.codigo,
      articulo: r.articulo,
      descripcion: r.descripcion,
      zona: r.zona,
      cantidad: n(r.cantidad),
      galones: n(r.galones),
    }));
    console.log("→ Cargando ventas por SKU/bodega/mes (EOQ)…");
    await sb.from("ventas_detalle").delete().gte("id", 0);
    await insertBatched("ventas_detalle", vd, 1000, { onConflict: "periodo,codigo,articulo" });
  } catch (e) {
    console.log("   (ventas_detalle.csv no encontrado, se omite)");
  }

  console.log("\n✅ Carga completada.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
