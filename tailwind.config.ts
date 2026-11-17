import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        // Marca (conservada): índigo de Prolub.
        brand: {
          DEFAULT: "#3B2860",
          dark: "#2A1C48",
          light: "#4E3A7A",
          tint: "#EEEAF4", // fondo suave para estados activos / ayudas
        },
        // Rojo señal (conservado): SOLO para atención / acción.
        rojo: {
          DEFAULT: "#D40024",
          dark: "#A80020",
          light: "#E11B3C",
          tint: "#FCE7EB",
        },
        // Estados operativos (formaliza los colores de "días de inventario").
        ok: { DEFAULT: "#15803D", tint: "#E7F3EC" },
        warn: { DEFAULT: "#B45309", tint: "#FBF0E2" },
        // Superficies y líneas.
        lienzo: "#F4F5F8",
        linea: "#E6E8EC",
        tinta: "#111827",
      },
      boxShadow: {
        // Dos niveles, usados con jerarquía (no la misma sombra en todo).
        card: "0 1px 2px rgba(17,24,39,0.04)",
        raised: "0 6px 20px -8px rgba(42,28,72,0.22)",
      },
    },
  },
  plugins: [],
};
export default config;
