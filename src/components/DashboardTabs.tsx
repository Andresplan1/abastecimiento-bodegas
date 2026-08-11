"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

function IconResumen({ className = "" }: { className?: string }) {
  return (
    <svg className={className} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="9" rx="1" />
      <rect x="14" y="3" width="7" height="5" rx="1" />
      <rect x="14" y="12" width="7" height="9" rx="1" />
      <rect x="3" y="16" width="7" height="5" rx="1" />
    </svg>
  );
}
function IconZonas({ className = "" }: { className?: string }) {
  return (
    <svg className={className} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 10c0 6-9 12-9 12s-9-6-9-12a9 9 0 0118 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}
function IconSalidas({ className = "" }: { className?: string }) {
  return (
    <svg className={className} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 3v18h18" />
      <rect x="7" y="12" width="3" height="6" rx="0.5" />
      <rect x="12" y="8" width="3" height="10" rx="0.5" />
      <rect x="17" y="5" width="3" height="13" rx="0.5" />
    </svg>
  );
}
function IconMotivos({ className = "" }: { className?: string }) {
  return (
    <svg className={className} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

const TABS = [
  { href: "/dashboard", label: "Resumen gerencial", Icon: IconResumen },
  { href: "/dashboard/zonas", label: "Zonas de despacho", Icon: IconZonas },
  { href: "/dashboard/salidas", label: "% Salidas (kg)", Icon: IconSalidas },
  { href: "/dashboard/motivos", label: "Motivos de no despacho", Icon: IconMotivos },
];

export default function DashboardTabs() {
  const pathname = usePathname();
  return (
    <div className="flex gap-2 mb-6 overflow-x-auto pb-1">
      {TABS.map(({ href, label, Icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap border transition ${
              active
                ? "bg-brand text-white border-brand shadow-sm"
                : "bg-white text-gray-600 border-gray-200 hover:border-brand/40 hover:text-brand"
            }`}
          >
            <span
              className={`grid place-items-center h-7 w-7 rounded-lg ${
                active ? "bg-white/20 text-white" : "bg-brand/10 text-brand"
              }`}
            >
              <Icon />
            </span>
            {label}
          </Link>
        );
      })}
    </div>
  );
}
