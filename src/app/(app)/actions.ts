"use server";

import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getRealProfile, PREVIEW_COOKIE } from "@/lib/auth";
import type { Rol } from "@/lib/types";

export async function signOut() {
  const supabase = createClient();
  await supabase.auth.signOut();
  // Al cerrar sesión se descarta cualquier "ver como".
  cookies().delete(PREVIEW_COOKIE);
  redirect("/login");
}

// Activa/limpia el modo "ver como" rol. Solo un ADMIN real puede usarlo.
const ROLES_PREVIEW: Rol[] = ["planeacion", "logistica", "vendedor", "jefe_bodega"];

export async function setPreviewRol(formData: FormData) {
  const real = await getRealProfile();
  if (real?.rol !== "admin") return; // seguridad: solo admin real
  const rol = String(formData.get("rol") || "");
  const c = cookies();
  if (rol && ROLES_PREVIEW.includes(rol as Rol)) {
    c.set(PREVIEW_COOKIE, rol, { path: "/", httpOnly: true, sameSite: "lax" });
  } else {
    c.delete(PREVIEW_COOKIE); // volver a administrador
  }
  revalidatePath("/", "layout");
  redirect("/dashboard");
}
