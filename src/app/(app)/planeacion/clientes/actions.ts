"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export async function actualizarCliente(formData: FormData) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const id = Number(formData.get("id"));
  const exclusivo_ibague = formData.get("exclusivo_ibague") === "on";
  const minRaw = formData.get("min_kilos") as string;
  const min_kilos = minRaw === "" || minRaw == null ? null : Number(minRaw);
  const notas = (formData.get("notas") as string) || null;

  const { error } = await supabase
    .from("clientes")
    .update({
      exclusivo_ibague,
      min_kilos,
      notas,
      actualizado_por: user.id,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) throw new Error(error.message);
  revalidatePath("/planeacion/clientes");
}
