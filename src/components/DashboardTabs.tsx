"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/dashboard", label: "🏛️ Resumen gerencial" },
  { href: "/dashboard/zonas", label: "🗺️ Zonas de despacho" },
  { href: "/dashboard/salidas", label: "📊 % Salidas (kg)" },
];

export default function DashboardTabs() {
  const pathname = usePathname();
  return (
    <div className="border-b border-gray-200 mb-6 overflow-x-auto">
      <nav className="flex gap-1 min-w-max">
        {TABS.map((t) => {
          const active = pathname === t.href;
          return (
            <Link
              key={t.href}
              href={t.href}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap ${
                active ? "border-brand text-brand" : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
