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
