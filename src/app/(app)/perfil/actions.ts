"use server";

import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

// La persona cambia su propia contraseña.
export async function cambiarMiPassword(formData: FormData) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const p1 = String(formData.get("password") || "");
  const p2 = String(formData.get("password2") || "");

  if (p1.length < 6) redirect("/perfil?err=corta");
  if (p1 !== p2) redirect("/perfil?err=nocoincide");

  const { error } = await supabase.auth.updateUser({ password: p1 });
  if (error) redirect("/perfil?err=" + encodeURIComponent(error.message));

  redirect("/perfil?ok=1");
}
