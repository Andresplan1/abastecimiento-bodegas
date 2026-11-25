"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/planeacion", label: "Abastecimiento" },
  { href: "/planeacion/solicitudes", label: "Solicitudes" },
  { href: "/planeacion/devolver", label: "Devolver (baja rotación)" },
  { href: "/planeacion/clientes", label: "Clientes exclusivos Ibagué" },
  { href: "/planeacion/eoq", label: "Modelo EOQ" },
];

export default function PlaneacionTabs({ pendientes = 0 }: { pendientes?: number }) {
  const pathname = usePathname();
  return (
    <div className="border-b border-gray-200 mb-6 overflow-x-auto">
      <nav className="flex gap-1 min-w-max">
        {TABS.map((t) => {
          const active = pathname === t.href;
          const esSolic = t.href === "/planeacion/solicitudes";
          return (
            <Link
              key={t.href}
              href={t.href}
              className={`px-4 py-3 text-base font-semibold border-b-2 whitespace-nowrap inline-flex items-center gap-2 ${
                active
                  ? "border-brand text-brand"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {t.label}
              {esSolic && pendientes > 0 && (
                <span className="inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1 rounded-full bg-rojo text-white text-xs font-bold tnum">
                  {pendientes}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
