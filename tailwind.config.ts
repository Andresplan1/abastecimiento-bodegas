import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#3B2860",
          dark: "#2A1C48",
          light: "#4E3A7A",
        },
        rojo: {
          DEFAULT: "#D40024",
          dark: "#A80020",
          light: "#E11B3C",
        },
      },
    },
  },
  plugins: [],
};
export default config;
