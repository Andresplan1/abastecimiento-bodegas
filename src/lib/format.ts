export const nf = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });
export const nf1 = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });
export const cf = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

export function num(v: number | null | undefined) {
  return nf.format(Number(v ?? 0));
}
export function money(v: number | null | undefined) {
  return cf.format(Number(v ?? 0));
}
export function pct(v: number | null | undefined) {
  return `${nf1.format(Number(v ?? 0))}%`;
}

// Factor global de conversión galones -> kilos (densidad típica de lubricante).
// Se puede afinar por SKU con productos.kg_por_galon (columna override en la BD).
export const KG_POR_GALON = 3.3;

// Kilos = cantidad (unidades) * galones por unidad * kg por galón.
export function kilos(cantidad: number, galonesPorUnidad: number, kgPorGalon = KG_POR_GALON) {
  return (Number(cantidad) || 0) * (Number(galonesPorUnidad) || 0) * kgPorGalon;
}

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
export function mesCorto(periodo: string) {
  // periodo = 'YYYY-MM-DD'
  const [y, m] = periodo.split("-");
  return `${MESES[Number(m) - 1]} ${y.slice(2)}`;
}
