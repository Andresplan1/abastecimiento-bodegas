"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { normCiudad } from "@/lib/norm";

// Solo logística y administradores pueden gestionar las ciudades de entrega.
async function assertLogisticaOrAdmin() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");
  const { data } = await supabase.from("profiles").select("rol").eq("id", user.id).single();
  if (data?.rol !== "admin" && data?.rol !== "logistica") {
    throw new Error("Solo logística o el administrador pueden gestionar las ciudades");
  }
}

// Agrega una o varias ciudades a una bodega. Acepta una lista separada por
// comas o por saltos de línea, evita duplicados y normaliza el nombre.
export async function agregarCiudades(formData: FormData) {
  await assertLogisticaOrAdmin();
  const bodega_id = Number(formData.get("bodega_id"));
  if (!bodega_id) throw new Error("Selecciona una bodega");
  const texto = ((formData.get("ciudades") as string) || "").trim();
  if (!texto) throw new Error("Escribe al menos una ciudad");

  // Separar por líneas o comas, limpiar y quitar duplicados.
  const nombres = texto
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const vistos = new Set<string>();
  const filas = [];
  for (const ciudad of nombres) {
    const ciudad_norm = normCiudad(ciudad);
    if (!ciudad_norm || vistos.has(ciudad_norm)) continue;
    vistos.add(ciudad_norm);
    filas.push({ bodega_id, ciudad, ciudad_norm });
  }
  if (filas.length === 0) throw new Error("No hay ciudades válidas para agregar");

  const admin = createAdminClient();
  // upsert evita error por duplicado (unique bodega_id, ciudad_norm).
  const { error } = await admin
    .from("bodega_ciudades")
    .upsert(filas, { onConflict: "bodega_id,ciudad_norm", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  revalidatePath("/logistica/ciudades");
}

export async function eliminarCiudad(formData: FormData) {
  await assertLogisticaOrAdmin();
  const id = Number(formData.get("id"));
  const admin = createAdminClient();
  const { error } = await admin.from("bodega_ciudades").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/logistica/ciudades");
}

export interface OrigenDetectado {
  origen: string;
  ciudad_bodega: string;
  ciudades: { ciudad: string; ciudad_norm: string }[];
}

// Lee los despachos REALES y agrupa, por origen (bodega de despacho), las
// ciudades a las que se ha entregado. Sirve para asignar esas ciudades a la
// bodega correspondiente sin tener que escribirlas a mano.
export async function ciudadesDetectadas(): Promise<OrigenDetectado[]> {
  await assertLogisticaOrAdmin();
  const admin = createAdminClient();

  const porOrigen = new Map<string, { ciudad_bodega: string; ciudades: Map<string, string> }>();
  let desde = 0;
  for (;;) {
    const { data, error } = await admin
      .from("despachos_reales")
      .select("origen, ciudad_bodega, ciudad_entrega, tipo_origen")
      .eq("tipo_origen", "ext")
      .range(desde, desde + 999);
    if (error) throw new Error(error.message);
    const lote = (data ?? []) as any[];
    for (const r of lote) {
      const origen = String(r.origen ?? "").trim();
      const ciudad = String(r.ciudad_entrega ?? "").trim();
      if (!origen) continue;
      const cn = normCiudad(ciudad);
      if (!cn) continue;
      if (!porOrigen.has(origen)) porOrigen.set(origen, { ciudad_bodega: String(r.ciudad_bodega ?? "").trim(), ciudades: new Map() });
      porOrigen.get(origen)!.ciudades.set(cn, ciudad);
    }
    if (lote.length < 1000) break;
    desde += 1000;
  }

  return Array.from(porOrigen.entries())
    .map(([origen, v]) => ({
      origen,
      ciudad_bodega: v.ciudad_bodega,
      ciudades: Array.from(v.ciudades.entries())
        .map(([ciudad_norm, ciudad]) => ({ ciudad, ciudad_norm }))
        .sort((a, b) => a.ciudad_norm.localeCompare(b.ciudad_norm)),
    }))
    .sort((a, b) => a.origen.localeCompare(b.origen));
}

// Asigna a una bodega TODAS las ciudades detectadas para un origen dado
// (se vuelven a leer del servidor, no se confía en un payload del navegador).
export async function asignarCiudadesDeOrigen(formData: FormData) {
  await assertLogisticaOrAdmin();
  const bodega_id = Number(formData.get("bodega_id"));
  const origen = ((formData.get("origen") as string) || "").trim();
  if (!bodega_id) throw new Error("Selecciona la bodega a la que pertenecen esas ciudades");
  if (!origen) throw new Error("Falta el origen");

  const detectadas = await ciudadesDetectadas();
  const grupo = detectadas.find((d) => d.origen === origen);
  if (!grupo || grupo.ciudades.length === 0) throw new Error("No se encontraron ciudades para ese origen");

  const filas = grupo.ciudades.map((c) => ({ bodega_id, ciudad: c.ciudad, ciudad_norm: c.ciudad_norm }));
  const admin = createAdminClient();
  const { error } = await admin
    .from("bodega_ciudades")
    .upsert(filas, { onConflict: "bodega_id,ciudad_norm", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  revalidatePath("/logistica/ciudades");
}
