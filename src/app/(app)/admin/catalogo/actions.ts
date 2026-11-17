"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

async function assertRol() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");
  const { data } = await supabase.from("profiles").select("rol").eq("id", user.id).single();
  if (!["admin", "logistica", "planeacion"].includes(data?.rol ?? "")) throw new Error("No autorizado");
}

export async function agregarSku(formData: FormData) {
  await assertRol();
  const bodega_id = Number(formData.get("bodega_id"));
  if (!bodega_id) throw new Error("Selecciona una bodega");
  const texto = ((formData.get("articulos") as string) || "").trim();
  if (!texto) throw new Error("Escribe al menos un artículo (SKU)");
  const skus = Array.from(
    new Set(
      texto
        .split(/[\n,;]+/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
    )
  );
  const filas = skus.map((articulo) => ({ bodega_id, articulo, activo: true }));
  const admin = createAdminClient();
  const { error } = await admin
    .from("bodega_catalogo")
    .upsert(filas, { onConflict: "bodega_id,articulo", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  revalidatePath("/admin/catalogo");
}

export async function eliminarSku(formData: FormData) {
  await assertRol();
  const id = Number(formData.get("id"));
  const admin = createAdminClient();
  const { error } = await admin.from("bodega_catalogo").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/catalogo");
}
