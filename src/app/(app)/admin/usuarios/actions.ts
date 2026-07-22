"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import type { Rol } from "@/lib/types";

async function assertAdmin() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");
  const { data } = await supabase.from("profiles").select("rol").eq("id", user.id).single();
  if (data?.rol !== "admin") throw new Error("Solo el administrador puede gestionar usuarios");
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
