// Paleta de colores por clasificación ABC-Tendencia.
// En un módulo neutral (sin "use client") para poder usarla tanto en
// componentes de servidor (dashboard) como de cliente (charts).
export const ABC_COLORS: Record<string, string> = {
  "A+": "#15803d",
  "A-": "#22c55e",
  "B+": "#4d7c0f",
  "B-": "#84cc16",
  "C+": "#a16207",
  "C-": "#eab308",
  "D+": "#c2410c",
  "D-": "#f97316",
  "E+": "#7f1d1d",
  "E-": "#ef4444",
};

export const ABC_ORDEN = ["A+", "A-", "B+", "B-", "C+", "C-", "D+", "D-", "E+", "E-"];
