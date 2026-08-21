-- =============================================================================
--  MIGRACIÓN — Modelo EOQ: ventas por SKU / bodega / mes (para el archivo EOQ).
--  Ejecuta en el SQL Editor. Idempotente. Luego corre `npm run import-seed`.
-- =============================================================================

-- Ventas (cantidades despachadas) agregadas por mes, bodega y referencia.
-- Alimenta el archivo descargable "Modelo EOQ" (una hoja por bodega externa).
create table if not exists ventas_detalle (
  id          bigserial primary key,
  periodo     date not null,          -- primer día del mes
  codigo      text not null,          -- código de bodega del sistema (bodegas.codigo)
  articulo    text not null,
  descripcion text,
  zona        text,
  cantidad    numeric default 0,      -- unidades despachadas (CANTIDAD PEDIDA)
  galones     numeric default 0,      -- galones despachados
  unique (periodo, codigo, articulo)
);
create index if not exists idx_vd_codigo on ventas_detalle(codigo);
create index if not exists idx_vd_periodo on ventas_detalle(periodo);
alter table ventas_detalle enable row level security;
drop policy if exists p_vd_read on ventas_detalle;
create policy p_vd_read on ventas_detalle for select using (auth.role() = 'authenticated');
drop policy if exists p_vd_write on ventas_detalle;
create policy p_vd_write on ventas_detalle for all
  using (auth_rol() in ('planeacion','logistica','admin')) with check (auth_rol() in ('planeacion','logistica','admin'));

-- =============================================================================
--  FIN
-- =============================================================================
