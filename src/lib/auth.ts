import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import type { Profile, Rol } from "@/lib/types";

export const PREVIEW_COOKIE = "preview_rol";
const VALID_ROLES: Rol[] = ["admin", "planeacion", "logistica", "vendedor", "jefe_bodega"];

// Perfil REAL del usuario autenticado (sin "ver como"), o null.
export async function getRealProfile(): Promise<Profile | null> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  return (data as Profile) ?? null;
}

// Rol de "ver como" guardado en cookie. Solo se considera un rol no-admin válido.
function previewRolCookie(): Rol | null {
  const v = cookies().get(PREVIEW_COOKIE)?.value as Rol | undefined;
  return v && VALID_ROLES.includes(v) && v !== "admin" ? v : null;
}

// Perfil EFECTIVO: si un ADMIN real está "viendo como" otro rol, devuelve ese rol.
// Para cualquier otro usuario, la cookie se ignora (no otorga privilegios).
export async function getProfile(): Promise<Profile | null> {
  const real = await getRealProfile();
  if (!real) return null;
  if (real.rol === "admin") {
    const pv = previewRolCookie();
    if (pv) return { ...real, rol: pv };
  }
  return real;
}

// Exige sesión; redirige a /login si no hay.
export async function requireProfile(): Promise<Profile> {
  const p = await getProfile();
  if (!p) redirect("/login");
  return p;
}

// Exige uno de los roles indicados (sobre el rol EFECTIVO); redirige a /dashboard si no cumple.
export async function requireRole(roles: Rol[]): Promise<Profile> {
  const p = await requireProfile();
  if (!roles.includes(p.rol)) redirect("/dashboard");
  return p;
}

// Para la barra superior: perfil efectivo + rol real + rol de "ver como" (si aplica).
export async function getSessionView(): Promise<
  { profile: Profile; realRol: Rol; previewRol: Rol | null } | null
> {
  const real = await getRealProfile();
  if (!real) return null;
  const pv = real.rol === "admin" ? previewRolCookie() : null;
  const profile = pv ? { ...real, rol: pv } : real;
  return { profile, realRol: real.rol, previewRol: pv };
}
