// Normaliza un nombre de ciudad para poder compararlo de forma robusta y para
// UNIFICAR automáticamente ciudades que vienen mal escritas en los reportes:
//   · quita acentos, mayúsculas, espacios y signos de puntuación
//   · une todas las variantes de Bogotá (BOGOTA D.C., BOGOTA D.C CAM 2, ...)
//   · quita el departamento cuando viene pegado (p.ej. "CALDAS - ANTIOQUIA" -> "CALDAS")
//   · corrige errores de tipeo conocidos (MANIZALEZ -> MANIZALES, etc.)
// Así "Bogotá", "BOGOTA D.C." y "bogota" se tratan como la misma ciudad, y las
// ventas cruzan con las ciudades asignadas a cada bodega aunque estén mal escritas.

// Departamentos que a veces vienen pegados al final del nombre de la ciudad.
const DEPARTAMENTOS = new Set([
  "ANTIOQUIA", "ANTIOAQUIA", "CUNDINAMARCA", "BOYACA", "CASANARE", "VALLE",
  "VALLE DEL CAUCA", "MAGDALENA", "GUAJIRA", "LA GUAJIRA", "SANTANDER",
  "NORTE DE SANTANDER", "META", "HUILA", "TOLIMA", "CALDAS", "RISARALDA",
  "QUINDIO", "NARINO", "CAUCA", "CORDOBA", "SUCRE", "BOLIVAR", "ATLANTICO",
  "CESAR", "ARAUCA", "CAQUETA", "PUTUMAYO", "CHOCO", "GUAVIARE", "VICHADA",
  "VAUPES", "AMAZONAS", "GUAINIA", "SAN ANDRES",
]);

// Correcciones de grafía conocidas (después de quitar acentos/departamento).
const CORRECCIONES: Record<string, string> = {
  "MANIZALEZ": "MANIZALES",
  "VILLAVICIENCIO": "VILLAVICENCIO",
  "FLORENCA": "FLORENCIA",
  "PALIMIRA": "PALMIRA",
  "GANCHACIPA": "GACHANCIPA",   // typo de Gachancipá
  "CAMPO ALEGRE": "CAMPOALEGRE",
  "PLANTA IBAGUE": "IBAGUE",
  "COELLA": "COELLO",           // el municipio es Coello (Tolima)
  "BUIGA": "BUGA",
  "MADIRD": "MADRID",
  "BOGOA": "BOGOTA",
};

function base(s: string | null | undefined): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")   // quita acentos (y la ñ -> n)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")        // signos de puntuación -> espacio
    .replace(/\s+/g, " ")
    .trim();
}

// Quita del final un departamento pegado (1 a 3 palabras), dejando la ciudad.
function quitarDepartamento(s: string): string {
  const t = s.split(" ");
  for (let n = 3; n >= 1; n--) {
    if (t.length > n) {
      const cola = t.slice(t.length - n).join(" ");
      if (DEPARTAMENTOS.has(cola)) return t.slice(0, t.length - n).join(" ").trim();
    }
  }
  return s;
}

export function normCiudad(s: string | null | undefined): string {
  let v = base(s);
  if (!v) return "";
  // Todas las variantes de Bogotá se unifican.
  if (v.startsWith("BOGOTA")) return "BOGOTA";
  // Quita el departamento pegado al final (si lo hay).
  v = quitarDepartamento(v);
  // Corrige errores de tipeo conocidos.
  if (CORRECCIONES[v]) v = CORRECCIONES[v];
  return v;
}
