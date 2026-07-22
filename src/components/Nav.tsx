"use client";

import Link from "next/link";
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

const ITEMS: Item[] = [
  { href: "/dashboard", label: "Tableros", roles: ["admin", "planeacion", "logistica", "vendedor", "jefe_bodega"] },
  { href: "/inventario", label: "Inventario y días", roles: ["admin", "planeacion", "logistica", "vendedor", "jefe_bodega"] },
  { href: "/planeacion", label: "Planeación", roles: ["admin", "planeacion"] },
  { href: "/abastecimiento", label: "Abastecimiento", roles: ["admin", "planeacion", "logistica", "jefe_bodega", "vendedor"] },
  { href: "/admin/usuarios", label: "Usuarios", roles: ["admin"] },
  { href: "/perfil", label: "Mi perfil", roles: ["admin", "planeacion", "logistica", "vendedor", "jefe_bodega"] },
];

export default function Nav({ profile }: { profile: Profile }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items = ITEMS.filter((i) => i.roles.includes(profile.rol));
  const rolLabel = ROLES.find((r) => r.value === profile.rol)?.label ?? profile.rol;

  return (
    <>
      {/* Barra superior (móvil) */}
      <header className="md:hidden flex items-center justify-between bg-brand text-white px-4 py-3 sticky top-0 z-30">
        <span className="font-semibold text-sm">Abastecimiento Bodegas</span>
        <button onClick={() => setOpen(!open)} aria-label="Menú" className="p-1">
          <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
      </header>

      {/* Sidebar */}
      <aside
        className={`${
          open ? "block" : "hidden"
        } md:block fixed md:static z-40 md:z-auto inset-x-0 md:inset-auto top-[52px] md:top-0 bg-brand-dark md:bg-brand text-white md:w-60 w-full md:min-h-screen flex-shrink-0`}
      >
        <div className="hidden md:block p-5 border-b border-white/10">
          <p className="font-bold">Abastecimiento</p>
          <p className="text-xs text-white/70">Bodegas Externas</p>
        </div>
        <nav className="p-3 space-y-1">
          {items.map((i) => {
            const active = pathname === i.href || pathname.startsWith(i.href + "/");
            return (
              <Link
                key={i.href}
                href={i.href}
                onClick={() => setOpen(false)}
                className={`block rounded-lg px-3 py-2 text-sm ${
                  active ? "bg-white/20 font-medium" : "hover:bg-white/10 text-white/90"
                }`}
              >
                {i.label}
              </Link>
            );
          })}
        </nav>
        <div className="p-4 mt-2 border-t border-white/10">
          <p className="text-sm font-medium truncate">{profile.nombre}</p>
          <p className="text-xs text-white/70 mb-3">{rolLabel}</p>
          <form action={signOut}>
            <button className="w-full text-left text-sm bg-white/10 hover:bg-white/20 rounded-lg px-3 py-2">
              Cerrar sesión
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
