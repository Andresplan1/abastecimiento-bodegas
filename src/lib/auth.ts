import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import type { Profile, Rol } from "@/lib/types";

// Devuelve el perfil del usuario autenticado (o null).
export async function getProfile(): Promise<Profile | null> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  return (data as Profile) ?? null;
}

// Exige sesión; redirige a /login si no hay.
export async function requireProfile(): Promise<Profile> {
  const p = await getProfile();
  if (!p) redirect("/login");
  return p;
}

// Exige uno de los roles indicados; redirige a /dashboard si no cumple.
export async function requireRole(roles: Rol[]): Promise<Profile> {
  const p = await requireProfile();
  if (!roles.includes(p.rol)) redirect("/dashboard");
  return p;
}
