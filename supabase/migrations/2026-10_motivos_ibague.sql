-- =============================================================================
--  MIGRACIÓN — Motivos de despacho desde Ibagué (en vez de la bodega externa).
--  Crea los 3 insumos editables y la tabla de detalle por remisión.
--  Ejecuta en el SQL Editor. Idempotente.
-- =============================================================================

-- 1) Clientes exclusivos (reciben cargues consolidados desde Ibagué).
create table if not exists clientes_exclusivos (
  id         bigserial primary key,
  nit        text,
  nombre     text not null,
  activo     boolean default true,
  created_at timestamptz default now(),
  unique (nit)
);
alter table clientes_exclusivos enable row level security;
drop policy if exists p_cx_read on clientes_exclusivos;
create policy p_cx_read on clientes_exclusivos for select using (auth.role() = 'authenticated');
drop policy if exists p_cx_write on clientes_exclusivos;
create policy p_cx_write on clientes_exclusivos for all
  using (auth_rol() in ('planeacion','logistica','admin')) with check (auth_rol() in ('planeacion','logistica','admin'));

-- 2) Catálogo por bodega: qué SKUs maneja normalmente cada bodega externa.
create table if not exists bodega_catalogo (
  id         bigserial primary key,
  bodega_id  bigint references bodegas(id) on delete cascade,
  articulo   text not null,
  activo     boolean default true,
  created_at timestamptz default now(),
  unique (bodega_id, articulo)
);
create index if not exists idx_bcat_bodega on bodega_catalogo(bodega_id);
create index if not exists idx_bcat_articulo on bodega_catalogo(articulo);
alter table bodega_catalogo enable row level security;
drop policy if exists p_bcat_read on bodega_catalogo;
create policy p_bcat_read on bodega_catalogo for select using (auth.role() = 'authenticated');
drop policy if exists p_bcat_write on bodega_catalogo;
create policy p_bcat_write on bodega_catalogo for all
  using (auth_rol() in ('planeacion','logistica','admin')) with check (auth_rol() in ('planeacion','logistica','admin'));

-- 3) Detalle por remisión/línea (lo llena el sync de ventas). Guarda la bodega
--    que realmente despachó cada línea, para poder revisar los motivos.
create table if not exists despacho_lineas (
  id             bigserial primary key,
  periodo        date not null,          -- mes (YYYY-MM-01)
  fecha          date,                   -- fecha de la factura (para cruzar inventario)
  pv             text not null,          -- remisión base (sin sufijo -R#)
  remision       text,                   -- remisión cruda
  cliente        text,
  nit            text,
  ciudad         text,
  ciudad_norm    text,
  bodega_nombre  text,                   -- bodega que despachó la línea
  es_ibague      boolean default false,  -- true si despachó desde Ibagué/planta
  articulo       text not null,
  descripcion    text,
  cantidad       numeric default 0,
  unidad_negocio text,
  es_retail      boolean default false
);
create index if not exists idx_dl_pv on despacho_lineas(pv);
create index if not exists idx_dl_periodo on despacho_lineas(periodo);
create index if not exists idx_dl_fecha on despacho_lineas(fecha);
create index if not exists idx_dl_ciudad on despacho_lineas(ciudad_norm);
create index if not exists idx_dl_articulo on despacho_lineas(articulo);
create index if not exists idx_dl_ibague on despacho_lineas(es_ibague);
alter table despacho_lineas enable row level security;
drop policy if exists p_dl_read on despacho_lineas;
create policy p_dl_read on despacho_lineas for select using (auth.role() = 'authenticated');
drop policy if exists p_dl_write on despacho_lineas;
create policy p_dl_write on despacho_lineas for all
  using (auth_rol() in ('planeacion','logistica','admin')) with check (auth_rol() in ('planeacion','logistica','admin'));

-- =============================================================================
--  FIN — (los seeds y el clasificador van en migraciones siguientes)
-- =============================================================================
