"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { Profile, Rol } from "@/lib/types";
import { ROLES } from "@/lib/types";
import { signOut } from "@/app/(app)/actions";

interface Item {
  href: string;
  label: string;
  roles: Rol[];
}

const ALL: Rol[] = ["admin", "planeacion", "logistica", "vendedor", "jefe_bodega"];
const ITEMS: Item[] = [
  { href: "/dashboard", label: "Tableros", roles: ALL },
  { href: "/inventario", label: "Inventario y días", roles: ALL },
  { href: "/planeacion", label: "Planeación", roles: ["admin", "planeacion"] },
  { href: "/abastecimiento", label: "Abastecimiento", roles: ALL },
  { href: "/logistica/cruce", label: "Cruce de pedidos", roles: ["admin", "logistica"] },
  { href: "/admin/usuarios", label: "Usuarios", roles: ["admin"] },
  { href: "/admin/bodegas", label: "Bodegas y jefes", roles: ["admin"] },
  { href: "/perfil", label: "Mi perfil", roles: ALL },
];

export default function AppShell({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [deskCollapsed, setDeskCollapsed] = useState(false);
  const items = ITEMS.filter((i) => i.roles.includes(profile.rol));
  const rolLabel = ROLES.find((r) => r.value === profile.rol)?.label ?? profile.rol;

  function toggle() {
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches) {
      setDeskCollapsed((v) => !v);
    } else {
      setMobileOpen((v) => !v);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Barra superior */}
      <header className="h-14 bg-brand text-white flex items-center gap-3 px-3 sticky top-0 z-50 shadow-sm">
        <button
          onClick={toggle}
          aria-label="Mostrar/ocultar menú"
          className="p-2 hover:bg-white/10 rounded-lg"
        >
          <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <Image src="/logo-o.png" alt="Prolub" width={36} height={36} className="h-9 w-9 object-contain" priority />
        <div className="leading-tight">
          <p className="font-semibold text-sm">Abastecimiento</p>
          <p className="text-[11px] text-white/70">Bodegas Externas · Prolub</p>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Fondo oscuro en móvil */}
        {mobileOpen && (
          <div
            className="fixed inset-0 top-14 bg-black/40 z-30 md:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        {/* Menú lateral */}
        <aside
          className={`bg-brand-dark text-white w-64 flex-shrink-0 flex-col
            fixed md:static z-40 top-14 md:top-0 bottom-0 md:bottom-auto
            transition-transform duration-200
            ${mobileOpen ? "translate-x-0 flex" : "-translate-x-full"} md:translate-x-0
            ${deskCollapsed ? "md:hidden" : "md:flex"}`}
        >
          <nav className="p-3 space-y-1 flex-1 overflow-y-auto">
            {items.map((i) => {
              const active = pathname === i.href || pathname.startsWith(i.href + "/");
              return (
                <Link
                  key={i.href}
                  href={i.href}
                  onClick={() => setMobileOpen(false)}
                  className={`block rounded-lg px-3 py-2 text-sm ${
                    active ? "bg-white/20 font-medium" : "hover:bg-white/10 text-white/90"
                  }`}
                >
                  {i.label}
                </Link>
              );
            })}
          </nav>
          <div className="p-4 border-t border-white/10">
            <p className="text-sm font-medium truncate">{profile.nombre}</p>
            <p className="text-xs text-white/70 mb-3">{rolLabel}</p>
            <form action={signOut}>
              <button className="w-full text-left text-sm bg-white/10 hover:bg-white/20 rounded-lg px-3 py-2">
                Cerrar sesión
              </button>
            </form>
          </div>
        </aside>

        {/* Contenido */}
        <main className="flex-1 p-4 md:p-8 max-w-full overflow-x-hidden">{children}</main>
      </div>
    </div>
  );
}
