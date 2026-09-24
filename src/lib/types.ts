export type Rol = "admin" | "planeacion" | "logistica" | "vendedor" | "jefe_bodega";

export type EstadoAsignacion =
  | "borrador"
  | "pendiente_aprobacion"
  | "aprobado"
  | "rechazado"
  | "asignado"
  | "traslado_cargado"
  | "en_transito"
  | "recibido"
  | "liberado"
  | "cancelado";

export interface Bodega {
  id: number;
  codigo: string;
  nombre: string;
  ciudad: string | null;
  operador: string | null;
  tipo_origen: string | null;
  es_externa: boolean;
  activo: boolean;
}

export interface Profile {
  id: string;
  email: string | null;
  nombre: string | null;
  rol: Rol;
  zona: string | null;
  bodega_id: number | null;
  activo: boolean;
}

export interface Producto {
  articulo: string;
  descripcion: string | null;
  linea: string | null;
  grupo: string | null;
  familia: string | null;
  unidad_negocio: string | null;
}

export interface Asignacion {
  id: number;
  periodo: string;
  bodega_id: number;
  articulo: string;
  cantidad_sugerida: number;
  cantidad_asignada: number;
  cantidad_recibida: number | null;
  estado: EstadoAsignacion;
  notas: string | null;
  creado_por: string | null;
  asignado_at: string | null;
  despachado_at: string | null;
  recibido_at: string | null;
  liberado_at: string | null;
}

export interface PedidoTraslado {
  id: number;
  periodo: string;
  bodega_id: number;
  tipo: string;
  token: string;
  operador: string | null;
  requiere_aprobacion: boolean;
  estado: string | null;
  jefe_email: string | null;
  aprobado_total: boolean | null;
  motivo_rechazo: string | null;
  resuelto_por: string | null;
  resuelto_at: string | null;
  trn: string | null;
  traslado_pdf_url: string | null;
  prueba_entrega_url: string | null;
  aprobado_at: string | null;
  traslado_cargado_at: string | null;
  despachado_at: string | null;
  entregado_at: string | null;
  liberado_at: string | null;
}

export const ROLES: { value: Rol; label: string; desc: string }[] = [
  { value: "admin", label: "Administrador", desc: "Gestiona usuarios y todo el sistema" },
  { value: "planeacion", label: "Planeación", desc: "Define las cantidades a enviar a cada bodega" },
  { value: "logistica", label: "Logística", desc: "Recibe cantidades y confirma el despacho" },
  { value: "vendedor", label: "Vendedor / Comercial", desc: "Recibe notificaciones de su zona/bodega" },
  { value: "jefe_bodega", label: "Jefe de bodega", desc: "Confirma la llegada del producto y lo libera" },
];

export const ESTADOS: Record<EstadoAsignacion, { label: string; color: string }> = {
  borrador: { label: "Borrador", color: "bg-gray-100 text-gray-700" },
  pendiente_aprobacion: { label: "Pendiente de aprobación", color: "bg-amber-100 text-amber-800" },
  aprobado: { label: "Aprobado · por trasladar", color: "bg-emerald-100 text-emerald-700" },
  rechazado: { label: "Rechazado · corregir", color: "bg-red-100 text-red-700" },
  asignado: { label: "Asignado a logística", color: "bg-blue-100 text-blue-700" },
  traslado_cargado: { label: "Traslado cargado", color: "bg-teal-100 text-teal-700" },
  en_transito: { label: "Despachado / En tránsito", color: "bg-amber-100 text-amber-800" },
  recibido: { label: "Entregado en bodega", color: "bg-indigo-100 text-indigo-700" },
  liberado: { label: "Liberado · disponible", color: "bg-green-100 text-green-700" },
  cancelado: { label: "Cancelado", color: "bg-red-100 text-red-700" },
};
