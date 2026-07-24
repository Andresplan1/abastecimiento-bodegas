import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Abastecimiento Bodegas Externas · Prolub",
  description: "Análisis de despachos, inventario y abastecimiento de bodegas externas",
  icons: { icon: "/logo-o.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
