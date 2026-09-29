// Normaliza un nombre de ciudad para poder compararlo de forma robusta:
// quita espacios sobrantes, pasa a MAYÚSCULAS y elimina los acentos.
// Así "Bogotá", "bogota " y "BOGOTA" se tratan como la misma ciudad.
export function normCiudad(s: string | null | undefined): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // quita acentos
    .toUpperCase()
    .replace(/\s+/g, " ") // colapsa espacios
    .trim();
}
