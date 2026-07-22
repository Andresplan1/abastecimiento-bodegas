import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#0e5a8a",
          dark: "#083a5a",
          light: "#1477b3",
        },
      },
    },
  },
  plugins: [],
};
export default config;
