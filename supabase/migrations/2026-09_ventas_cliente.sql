-- =============================================================================
--  MIGRACIÓN — Detalle de ventas por CLIENTE (para el detalle del producto).
--  Guarda, por bodega externa, mes, artículo y cliente, la cantidad despachada.
--  Lo llena la sincronización de ventas. Ejecuta en el SQL Editor. Idempotente.
--  Después de correrla, vuelve a sincronizar ventas para que se llene.
-- =============================================================================

create table if not exists ventas_detalle_cliente (
  id          bigserial primary key,
  periodo     date not null,
  codigo      text not null,          -- código de bodega del sistema
  articulo    text not null,
  cliente     text not null default '(sin cliente)',
  cantidad    numeric default 0,
  galones     numeric default 0,
  unique (periodo, codigo, articulo, cliente)
);
create index if not exists idx_vdc_cod_art on ventas_detalle_cliente(codigo, articulo);
create index if not exists idx_vdc_periodo on ventas_detalle_cliente(periodo);

alter table ventas_detalle_cliente enable row level security;
drop policy if exists p_vdc_read on ventas_detalle_cliente;
create policy p_vdc_read on ventas_detalle_cliente for select using (auth.role() = 'authenticated');
drop policy if exists p_vdc_write on ventas_detalle_cliente;
create policy p_vdc_write on ventas_detalle_cliente for all
  using (auth_rol() in ('planeacion','logistica','admin')) with check (auth_rol() in ('planeacion','logistica','admin'));

-- =============================================================================
--  FIN
-- =============================================================================
