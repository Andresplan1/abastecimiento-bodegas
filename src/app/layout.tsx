import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Abastecimiento Bodegas Externas · Prolub",
  description: "Análisis de despachos, inventario y abastecimiento de bodegas externas",
  icons: { icon: "/logo-o.png" },
};

// Asegura que en celular/tablet se use el ancho real del dispositivo (responsivo).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
