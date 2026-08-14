"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export async function guardarResolucion(formData: FormData) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");
  const { data: perfil } = await supabase.from("profiles").select("rol").eq("id", user.id).single();
  if (!["logistica", "admin"].includes(perfil?.rol ?? "")) throw new Error("Solo logística puede resolver");

  const base_pv = String(formData.get("base_pv"));
  const { error } = await supabase.from("cruce_resolucion").upsert(
    {
      base_pv,
      destino: (formData.get("destino") as string) || null,
      soporte_url: (formData.get("soporte_url") as string) || null,
      estado: (formData.get("estado") as string) || "pendiente",
      nota: (formData.get("nota") as string) || null,
      resuelto_por: user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "base_pv" }
  );
  if (error) throw new Error(error.message);
  revalidatePath("/logistica/cruce");
}
