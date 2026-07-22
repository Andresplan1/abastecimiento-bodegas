import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Abastecimiento Bodegas Externas",
  description: "Análisis de despachos, inventario y abastecimiento de bodegas externas",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
