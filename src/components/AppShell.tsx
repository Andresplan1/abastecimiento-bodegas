"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { Profile, Rol } from "@/lib/types";
import { ROLES } from "@/lib/types";
import { signOut, setPreviewRol } from "@/app/(app)/actions";
import Icono from "./Icono";

interface Item {
  href: string;
  label: string;
  icon: string;
  roles: Rol[];
}
interface Grupo {
  titulo: string;
  items: Item[];
}

const ALL: Rol[] = ["admin", "planeacion", "logistica", "vendedor", "jefe_bodega"];

// Menú agrupado por cómo trabaja la empresa (se oculta el grupo vacío por rol).
const GRUPOS: Grupo[] = [
  {
    titulo: "Operación",
    items: [
      { href: "/dashboard", label: "Inicio", icon: "home", roles: ALL },
      { href: "/inventario", label: "Inventario", icon: "box", roles: ALL },
      { href: "/abastecimiento", label: "Seguimiento de pedidos", icon: "truck", roles: ALL },
      { href: "/solicitudes", label: "Solicitar productos", icon: "inbox", roles: ["vendedor", "admin"] },
      { href: "/logistica/cruce", label: "Revisión de despachos", icon: "search", roles: ["admin", "logistica"] },
      { href: "/logistica/ciudades", label: "Ciudades de entrega", icon: "pin", roles: ["admin", "logistica"] },
    ],
  },
  {
    titulo: "Planeación",
    items: [
      { href: "/planeacion", label: "Planeación (qué enviar)", icon: "route", roles: ["admin", "planeacion"] },
      { href: "/logistica/motivos", label: "Motivos de despacho", icon: "clipboard", roles: ["admin", "logistica", "planeacion"] },
    ],
  },
  {
    titulo: "Administración",
    items: [
      { href: "/admin/clientes-exclusivos", label: "Clientes exclusivos", icon: "star", roles: ["admin", "logistica", "planeacion"] },
      { href: "/admin/catalogo", label: "Catálogo por bodega", icon: "book", roles: ["admin", "logistica", "planeacion"] },
      { href: "/admin/bodegas", label: "Bodegas y jefes", icon: "warehouse", roles: ["admin"] },
      { href: "/admin/usuarios", label: "Usuarios", icon: "users", roles: ["admin"] },
      { href: "/admin/importar-inventario", label: "Importar inventario", icon: "download", roles: ["admin"] },
    ],
  },
];

const PERFIL: Item = { href: "/perfil", label: "Mi perfil", icon: "settings", roles: ALL };

export default function AppShell({
  profile,
  realRol,
  previewRol,
  children,
}: {
  profile: Profile;
  realRol?: Rol;
  previewRol?: Rol | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [deskCollapsed, setDeskCollapsed] = useState(false);
  const rolLabel = ROLES.find((r) => r.value === profile.rol)?.label ?? profile.rol;
  const esAdminReal = realRol === "admin";
  const previewLabel = previewRol ? ROLES.find((r) => r.value === previewRol)?.label ?? previewRol : null;

  const gruposVis = GRUPOS.map((g) => ({
    ...g,
    items: g.items.filter((i) => i.roles.includes(profile.rol)),
  })).filter((g) => g.items.length > 0);

  function toggle() {
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches) {
      setDeskCollapsed((v) => !v);
    } else {
      setMobileOpen((v) => !v);
    }
  }

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  const linkClass = (href: string) =>
    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-[0.95rem] transition-colors ${
      isActive(href)
        ? "bg-white/15 text-white font-semibold shadow-[inset_3px_0_0_0_#E11B3C]"
        : "text-white/75 hover:bg-white/10 hover:text-white"
    }`;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Barra superior */}
      <header className="h-14 bg-brand text-white flex items-center gap-3 px-3 sticky top-0 z-50 border-b border-black/10">
        <button
          onClick={toggle}
          aria-label="Mostrar u ocultar menú"
          className="p-2 hover:bg-white/10 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
        >
          <Icono name="menu" className="w-6 h-6" />
        </button>
        <Image src="/logo-o.png" alt="Prolub" width={40} height={40} className="h-9 w-9 object-contain" priority />
        <div className="leading-tight">
          <p className="font-bold text-base tracking-[-0.01em]">Abastecimiento</p>
          <p className="text-xs text-white/65">Bodegas externas · Prolub</p>
        </div>

        {/* Ver como… (solo administrador real) */}
        {esAdminReal && (
          <form action={setPreviewRol} className="ml-auto flex items-center gap-2">
            <span className="hidden sm:inline text-sm text-white/70">Ver como</span>
            <select
              name="rol"
              defaultValue={previewRol ?? ""}
              onChange={(e) => e.currentTarget.form?.requestSubmit()}
              aria-label="Ver la aplicación como otro rol"
              className="rounded-lg bg-white/10 text-white text-sm font-medium px-2.5 py-1.5 border border-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 [&>option]:text-gray-900"
            >
              <option value="">Administrador (tú)</option>
              {ROLES.filter((r) => r.value !== "admin").map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </form>
        )}
      </header>

      {/* Aviso de modo prueba: el admin está viendo la app como otro rol. */}
      {esAdminReal && previewRol && (
        <div className="bg-rojo/10 border-b border-rojo/25 text-rojo-dark px-4 py-2 flex items-center justify-center gap-3 text-sm">
          <Icono name="search" className="w-4 h-4" />
          <span>
            Modo prueba: estás viendo la app como <b>{previewLabel}</b>. Los datos siguen siendo los tuyos (admin).
          </span>
          <form action={setPreviewRol}>
            <input type="hidden" name="rol" value="" />
            <button className="font-semibold underline underline-offset-2 hover:no-underline">Volver a administrador</button>
          </form>
        </div>
      )}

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
          <nav className="px-3 pb-3 flex-1 overflow-y-auto">
            {gruposVis.map((g) => (
              <div key={g.titulo}>
                <p className="nav-group">{g.titulo}</p>
                <div className="space-y-0.5">
                  {g.items.map((i) => (
                    <Link key={i.href} href={i.href} onClick={() => setMobileOpen(false)} className={linkClass(i.href)}>
                      <Icono name={i.icon} className="w-5 h-5 flex-none" />
                      <span className="truncate">{i.label}</span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
            <div className="mt-5 pt-3 border-t border-white/10">
              <Link href={PERFIL.href} onClick={() => setMobileOpen(false)} className={linkClass(PERFIL.href)}>
                <Icono name={PERFIL.icon} className="w-5 h-5 flex-none" />
                <span className="truncate">{PERFIL.label}</span>
              </Link>
            </div>
          </nav>

          <div className="flex-none p-4 border-t border-white/10 bg-brand-dark">
            <div className="flex items-center gap-3">
              <span className="grid place-items-center w-9 h-9 rounded-full bg-white/15 text-white font-semibold flex-none">
                {(profile.nombre ?? "·").slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="text-[0.95rem] font-semibold truncate">{profile.nombre}</p>
                <p className="text-sm text-white/60 truncate">{rolLabel}</p>
              </div>
            </div>
            <form action={signOut} className="mt-3">
              <button className="w-full inline-flex items-center justify-center gap-2 text-base font-semibold bg-white/10 hover:bg-white/20 rounded-lg px-3 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50">
                <Icono name="logout" className="w-5 h-5" />
                Cerrar sesión
              </button>
            </form>
          </div>
        </aside>

        {/* Contenido */}
        <main className="flex-1 p-4 md:p-8 max-w-full overflow-x-hidden">
          <div className="mx-auto max-w-[1180px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
