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
  if (!["admin", "logistica", "planeacion"].includes(data?.rol ?? "")) {
    throw new Error("No autorizado");
  }
}

export async function agregarCliente(formData: FormData) {
  await assertRol();
  const nombre = ((formData.get("nombre") as string) || "").trim();
  const nit = ((formData.get("nit") as string) || "").trim() || null;
  if (!nombre) throw new Error("Escribe el nombre del cliente");
  const admin = createAdminClient();
  const { error } = await admin.from("clientes_exclusivos").upsert({ nombre, nit, activo: true }, { onConflict: "nit" });
  if (error) throw new Error(error.message);
  revalidatePath("/admin/clientes-exclusivos");
}

export async function toggleCliente(formData: FormData) {
  await assertRol();
  const id = Number(formData.get("id"));
  const activo = formData.get("activo") === "true";
  const admin = createAdminClient();
  const { error } = await admin.from("clientes_exclusivos").update({ activo: !activo }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/clientes-exclusivos");
}

export async function eliminarCliente(formData: FormData) {
  await assertRol();
  const id = Number(formData.get("id"));
  const admin = createAdminClient();
  const { error } = await admin.from("clientes_exclusivos").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/clientes-exclusivos");
}
