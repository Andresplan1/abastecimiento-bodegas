"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

// Actualiza (o crea) la cantidad de inventario de un producto en una bodega
// para la fecha de snapshot más reciente. Permitido a planeación/admin (RLS).
export async function guardarInventario(formData: FormData) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const bodega_id = Number(formData.get("bodega_id"));
  const articulo = String(formData.get("articulo"));
  const cantidad = Number(formData.get("cantidad") || 0);
  const fecha = String(formData.get("fecha"));

  const { error } = await supabase
    .from("inventario")
    .upsert(
      {
        fecha_snapshot: fecha,
        bodega_id,
        articulo,
        cantidad_inventario: cantidad,
        cantidad_disponible: cantidad,
        actualizado_por: user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "fecha_snapshot,bodega_id,articulo" }
    );

  if (error) throw new Error(error.message);
  revalidatePath("/inventario");
}
