import { requireProfile } from "@/lib/auth";
import DashboardTabs from "@/components/DashboardTabs";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await requireProfile();
  return (
    <div>
      <div className="mb-2">
        <h1 className="text-2xl font-bold text-gray-800">Tableros · RETAIL</h1>
        <p className="text-gray-500 text-sm">
          Abastecimiento de bodegas externas para la unidad de negocio RETAIL. Todas las cifras y consumos se
          calculan solo con ventas/despachos RETAIL.
        </p>
      </div>
      <DashboardTabs />
      {children}
    </div>
  );
}
