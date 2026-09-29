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
  icon: string;
  roles: Rol[];
}

const ALL: Rol[] = ["admin", "planeacion", "logistica", "vendedor", "jefe_bodega"];
const ITEMS: Item[] = [
  { href: "/dashboard", label: "Inicio", icon: "🏠", roles: ALL },
  { href: "/inventario", label: "Inventario", icon: "📦", roles: ALL },
  { href: "/planeacion", label: "Planeación (qué enviar)", icon: "🧭", roles: ["admin", "planeacion"] },
  { href: "/abastecimiento", label: "Seguimiento de pedidos", icon: "🚚", roles: ALL },
  { href: "/logistica/cruce", label: "Revisión de despachos", icon: "🔎", roles: ["admin", "logistica"] },
  { href: "/logistica/ciudades", label: "Ciudades de entrega", icon: "📍", roles: ["admin", "logistica"] },
  { href: "/admin/usuarios", label: "Usuarios", icon: "👤", roles: ["admin"] },
  { href: "/admin/bodegas", label: "Bodegas y jefes", icon: "🏬", roles: ["admin"] },
  { href: "/perfil", label: "Mi perfil", icon: "⚙️", roles: ALL },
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
        <Image src="/logo-o.png" alt="Prolub" width={40} height={40} className="h-10 w-10 object-contain" priority />
        <div className="leading-tight">
          <p className="font-bold text-base">Abastecimiento</p>
          <p className="text-xs text-white/70">Bodegas Externas · Prolub</p>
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
          className={`bg-brand-dark text-white w-72 flex-shrink-0 flex flex-col
            fixed md:sticky z-40 top-14 bottom-0 md:bottom-auto
            md:top-14 md:self-start md:h-[calc(100vh-3.5rem)]
            transition-transform duration-200
            ${mobileOpen ? "translate-x-0" : "-translate-x-full"} md:translate-x-0
            ${deskCollapsed ? "md:hidden" : "md:flex"}`}
        >
          <nav className="p-3 space-y-1.5 flex-1 overflow-y-auto">
            {items.map((i) => {
              const active = pathname === i.href || pathname.startsWith(i.href + "/");
              return (
                <Link
                  key={i.href}
                  href={i.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-3 text-base ${
                    active ? "bg-white/20 font-bold" : "hover:bg-white/10 text-white/90"
                  }`}
                >
                  <span className="text-xl leading-none">{i.icon}</span>
                  <span>{i.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="flex-none p-4 border-t border-white/10 bg-brand-dark">
            <p className="text-base font-semibold truncate">{profile.nombre}</p>
            <p className="text-sm text-white/70 mb-3">{rolLabel}</p>
            <form action={signOut}>
              <button className="w-full text-left text-base font-semibold bg-white/10 hover:bg-white/20 rounded-xl px-3 py-3">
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
