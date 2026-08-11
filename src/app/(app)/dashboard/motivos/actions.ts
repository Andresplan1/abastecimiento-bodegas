"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

async function ctx() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");
  const { data: perfil } = await supabase.from("profiles").select("rol").eq("id", user.id).single();
  return { supabase, user, rol: perfil?.rol as string };
}

export async function registrarMotivo(formData: FormData) {
  const { supabase, user, rol } = await ctx();
  if (!["planeacion", "logistica", "admin"].includes(rol)) throw new Error("No autorizado");

  const bodegaRaw = formData.get("bodega_id") as string;
  const kilosRaw = formData.get("kilos") as string;
  const { error } = await supabase.from("motivos_no_despacho").insert({
    fecha: (formData.get("fecha") as string) || new Date().toISOString().slice(0, 10),
    bodega_id: bodegaRaw ? Number(bodegaRaw) : null,
    ciudad_entrega: (formData.get("ciudad_entrega") as string) || null,
    cliente: (formData.get("cliente") as string) || null,
    motivo: String(formData.get("motivo")),
    detalle: (formData.get("detalle") as string) || null,
    kilos: kilosRaw ? Number(kilosRaw) : null,
    registrado_por: user.id,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/motivos");
}

export async function eliminarMotivo(formData: FormData) {
  const { supabase, rol } = await ctx();
  if (!["planeacion", "admin"].includes(rol)) throw new Error("No autorizado");
  const id = Number(formData.get("id"));
  const { error } = await supabase.from("motivos_no_despacho").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/motivos");
}
