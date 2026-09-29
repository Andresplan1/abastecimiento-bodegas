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

const AMBITOS = ["todas", "equitel", "olt", "bodega"];

function slug(s: string) {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

// Crea una bodega externa nueva.
export async function crearBodega(formData: FormData) {
  await assertAdmin();
  const nombre = ((formData.get("nombre") as string) || "").trim();
  if (!nombre) throw new Error("Escribe el nombre de la bodega");
  const ciudad = ((formData.get("ciudad") as string) || "").trim() || null;
  const operador = String(formData.get("operador") || "Equitel/Consignación");
  const jefe_nombre = ((formData.get("jefe_nombre") as string) || "").trim() || null;
  const jefe_email = ((formData.get("jefe_email") as string) || "").trim() || null;

  const admin = createAdminClient();
  const base = slug(nombre) || `bodega_${Date.now()}`;
  const fila = {
    nombre,
    ciudad,
    operador,
    tipo_origen: "Bodega Externa",
    es_externa: true,
    activo: true,
    jefe_nombre,
    jefe_email,
  };

  let { error } = await admin.from("bodegas").insert({ ...fila, codigo: base });
  if (error && /duplicate|unique/i.test(error.message)) {
    // Si el código ya existe, agrega un sufijo y reintenta.
    const alt = `${base}_${Math.random().toString(36).slice(2, 6)}`;
    ({ error } = await admin.from("bodegas").insert({ ...fila, codigo: alt }));
  }
  if (error) throw new Error(error.message);
  revalidatePath("/admin/bodegas");
}

export async function agregarContacto(formData: FormData) {
  await assertAdmin();
  const email = ((formData.get("email") as string) || "").trim();
  if (!email) throw new Error("Escribe el correo del contacto");
  const nombre = ((formData.get("nombre") as string) || "").trim() || null;
  const cargo = ((formData.get("cargo") as string) || "").trim() || null;
  const ambito = AMBITOS.includes(String(formData.get("ambito"))) ? String(formData.get("ambito")) : "todas";
  const bodegaRaw = formData.get("bodega_id") as string;
  const bodega_id = ambito === "bodega" && bodegaRaw ? Number(bodegaRaw) : null;

  const admin = createAdminClient();
  const { error } = await admin.from("contactos_info").insert({ email, nombre, cargo, ambito, bodega_id, activo: true });
  if (error) throw new Error(error.message);
  revalidatePath("/admin/bodegas");
}

export async function actualizarContacto(formData: FormData) {
  await assertAdmin();
  const id = Number(formData.get("id"));
  const email = ((formData.get("email") as string) || "").trim();
  if (!email) throw new Error("Escribe el correo del contacto");
  const nombre = ((formData.get("nombre") as string) || "").trim() || null;
  const cargo = ((formData.get("cargo") as string) || "").trim() || null;
  const ambito = AMBITOS.includes(String(formData.get("ambito"))) ? String(formData.get("ambito")) : "todas";
  const bodegaRaw = formData.get("bodega_id") as string;
  const bodega_id = ambito === "bodega" && bodegaRaw ? Number(bodegaRaw) : null;
  const activo = formData.get("activo") === "on";

  const admin = createAdminClient();
  const { error } = await admin
    .from("contactos_info")
    .update({ email, nombre, cargo, ambito, bodega_id, activo })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/bodegas");
}

export async function eliminarContacto(formData: FormData) {
  await assertAdmin();
  const id = Number(formData.get("id"));
  const admin = createAdminClient();
  const { error } = await admin.from("contactos_info").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/bodegas");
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
