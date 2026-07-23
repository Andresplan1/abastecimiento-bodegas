import { requireRole } from "@/lib/auth";
import PlaneacionTabs from "@/components/PlaneacionTabs";

export default async function PlaneacionLayout({ children }: { children: React.ReactNode }) {
  await requireRole(["admin", "planeacion"]);
  return (
    <div>
      <div className="mb-2">
        <h1 className="text-2xl font-bold text-gray-800">Planeación</h1>
        <p className="text-gray-500 text-sm">
          Abastecimiento a bodegas satélite, análisis de origen y clientes exclusivos de Ibagué.
        </p>
      </div>
      <PlaneacionTabs />
      {children}
    </div>
  );
}
