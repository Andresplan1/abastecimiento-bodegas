"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import type { Rol } from "@/lib/types";

async function assertAdmin(): Promise<string> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");
  const { data } = await supabase.from("profiles").select("rol").eq("id", user.id).single();
  if (data?.rol !== "admin") throw new Error("Solo el administrador puede gestionar usuarios");
  return user.id; // id del admin actual
}

export async function actualizarUsuario(formData: FormData) {
  await assertAdmin();
  const id = String(formData.get("id"));
  const rol = String(formData.get("rol")) as Rol;
  const zona = (formData.get("zona") as string) || null;
  const bodegaRaw = formData.get("bodega_id") as string;
  const bodega_id = bodegaRaw ? Number(bodegaRaw) : null;
  const activo = formData.get("activo") === "on";

  // bodegas que cubre el vendedor (checkbox múltiple)
  const bodegasCubre = formData.getAll("bodegas_cubre").map((v) => Number(v));

  const admin = createAdminClient();
  await admin.from("profiles").update({ rol, zona, bodega_id, activo }).eq("id", id);

  // Reemplaza el mapeo vendedor <-> bodegas
  await admin.from("vendedor_bodegas").delete().eq("profile_id", id);
  if (rol === "vendedor" && bodegasCubre.length) {
    await admin
      .from("vendedor_bodegas")
      .insert(bodegasCubre.map((b) => ({ profile_id: id, bodega_id: b })));
  }

  revalidatePath("/admin/usuarios");
}

// Restablece la contraseña de un usuario a una genérica (para recuperar acceso).
export async function restablecerPassword(formData: FormData) {
  await assertAdmin();
  const id = String(formData.get("id"));
  const password = String(formData.get("password") || "").trim();
  if (password.length < 6) throw new Error("La contraseña debe tener al menos 6 caracteres");

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(id, { password });
  if (error) throw new Error(error.message);

  revalidatePath("/admin/usuarios");
}

// Elimina por completo un usuario (cuenta + perfil). No se puede deshacer.
export async function eliminarUsuario(formData: FormData) {
  const adminId = await assertAdmin();
  const id = String(formData.get("id"));
  if (id === adminId) throw new Error("No puedes eliminar tu propio usuario");

  const admin = createAdminClient();
  // Borra la cuenta de acceso; el perfil y sus relaciones se eliminan en cascada.
  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) {
    // Respaldo: si no existe la cuenta de auth, elimina al menos el perfil.
    await admin.from("profiles").delete().eq("id", id);
    if (!/not found|no rows/i.test(error.message)) throw new Error(error.message);
  }

  revalidatePath("/admin/usuarios");
}
