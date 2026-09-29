export interface SerieStats {
  meses: string[];
  valores: number[];
  promedio: number;
  promedioMovil: number;
  ponderado: number;
  cv: number;
  desvest: number;
}

export interface DetalleClientes {
  meses: string[];
  filas: { cliente: string; valores: number[]; total: number }[];
}
