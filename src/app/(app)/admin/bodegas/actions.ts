"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

async function assertAdmin() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");
  const { data } = await supabase.from("profiles").select("rol").eq("id", user.id).single();
  if (data?.rol !== "admin") throw new Error("Solo el administrador puede gestionar bodegas");
}

export async function actualizarJefeBodega(formData: FormData) {
  await assertAdmin();
  const id = Number(formData.get("id"));
  const jefe_nombre = ((formData.get("jefe_nombre") as string) || "").trim() || null;
  const jefe_email = ((formData.get("jefe_email") as string) || "").trim() || null;

  const admin = createAdminClient();
  const { error } = await admin.from("bodegas").update({ jefe_nombre, jefe_email }).eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/admin/bodegas");
}
