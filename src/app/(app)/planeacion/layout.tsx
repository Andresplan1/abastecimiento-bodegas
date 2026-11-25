import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import PlaneacionTabs from "@/components/PlaneacionTabs";

export const dynamic = "force-dynamic";

export default async function PlaneacionLayout({ children }: { children: React.ReactNode }) {
  await requireRole(["admin", "planeacion"]);
  const supabase = createClient();
  const { count } = await supabase
    .from("solicitudes_comercial")
    .select("id", { count: "exact", head: true })
    .eq("estado", "pendiente");
  return (
    <div>
      <PlaneacionTabs pendientes={count ?? 0} />
      {children}
    </div>
  );
}
