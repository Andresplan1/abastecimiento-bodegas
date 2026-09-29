import { requireRole } from "@/lib/auth";
import PlaneacionTabs from "@/components/PlaneacionTabs";

export default async function PlaneacionLayout({ children }: { children: React.ReactNode }) {
  await requireRole(["admin", "planeacion"]);
  return (
    <div>
      <PlaneacionTabs />
      {children}
    </div>
  );
}
