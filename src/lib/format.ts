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

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
export function mesCorto(periodo: string) {
  // periodo = 'YYYY-MM-DD'
  const [y, m] = periodo.split("-");
  return `${MESES[Number(m) - 1]} ${y.slice(2)}`;
}
