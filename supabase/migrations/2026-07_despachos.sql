-- =============================================================================
--  MIGRACIÓN — Número de despachos (envíos) para el Resumen Gerencial.
--  Un "despacho" = un cliente que recibió producto de una bodega en una fecha.
--  Ejecuta DESPUÉS de 2026-07_retail.sql. Idempotente.
--  Luego corre `npm run import-seed` para cargar los despachos.
-- =============================================================================

create table if not exists despachos_mensuales (
  id             bigserial primary key,
  periodo        date not null,
  bodega_id      bigint references bodegas(id) on delete cascade,
  unidad_negocio text,
  num_despachos  numeric default 0
);
create index if not exists idx_dm_periodo on despachos_mensuales(periodo);
create index if not exists idx_dm_bodega on despachos_mensuales(bodega_id);

alter table despachos_mensuales enable row level security;
drop policy if exists p_dm_read on despachos_mensuales;
create policy p_dm_read on despachos_mensuales for select using (auth.role() = 'authenticated');
drop policy if exists p_dm_write on despachos_mensuales;
create policy p_dm_write on despachos_mensuales for all
  using (auth_rol() in ('planeacion','admin')) with check (auth_rol() in ('planeacion','admin'));

-- Reparto de despachos (número) externa vs Ibagué, con filtros de bodega y rango de fechas (RETAIL).
create or replace function rpc_despachos_split(
  p_bodega bigint default null, p_desde date default null, p_hasta date default null
) returns table (despachos_externa numeric, despachos_ibague numeric)
language sql stable as $$
  select
    coalesce(sum(d.num_despachos) filter (where b.es_externa and (p_bodega is null or d.bodega_id = p_bodega)),0)::numeric,
    coalesce(sum(d.num_despachos) filter (where b.codigo = 'planta_ibague'),0)::numeric
  from despachos_mensuales d join bodegas b on b.id = d.bodega_id
  where d.unidad_negocio = 'RETAIL'
    and (p_desde is null or d.periodo >= p_desde)
    and (p_hasta is null or d.periodo <= p_hasta);
$$;

-- Despachos por bodega (para la tabla de estado por bodega externa).
create or replace function rpc_despachos_por_bodega(
  p_desde date default null, p_hasta date default null
) returns table (bodega_id bigint, num_despachos numeric)
language sql stable as $$
  select d.bodega_id, coalesce(sum(d.num_despachos),0)::numeric
  from despachos_mensuales d
  where d.unidad_negocio = 'RETAIL'
    and (p_desde is null or d.periodo >= p_desde)
    and (p_hasta is null or d.periodo <= p_hasta)
  group by d.bodega_id;
$$;

-- Serie mensual de ventas con rango (agregamos p_hasta). RETAIL.
drop function if exists rpc_ventas_mensuales(bigint, text, date);
create or replace function rpc_ventas_mensuales(
  p_bodega bigint default null, p_articulo text default null,
  p_desde date default null, p_hasta date default null
) returns table (periodo date, cantidad numeric, galones numeric, venta_neta numeric)
language sql stable as $$
  select periodo, sum(cantidad)::numeric, sum(galones)::numeric, sum(venta_neta)::numeric
  from ventas_mensuales
  where unidad_negocio = 'RETAIL'
    and (p_bodega is null or bodega_id = p_bodega)
    and (p_articulo is null or articulo = p_articulo)
    and (p_desde is null or periodo >= p_desde)
    and (p_hasta is null or periodo <= p_hasta)
  group by periodo order by periodo;
$$;

-- Resumen por bodega con rango de fechas (galones RETAIL).
drop function if exists rpc_resumen_bodegas(date);
create or replace function rpc_resumen_bodegas(
  p_desde date default null, p_hasta date default null
) returns table (bodega_id bigint, nombre text, es_externa boolean, galones numeric, venta_neta numeric)
language sql stable as $$
  select b.id, b.nombre, b.es_externa,
         coalesce(sum(v.galones),0)::numeric, coalesce(sum(v.venta_neta),0)::numeric
  from bodegas b
  left join ventas_mensuales v
    on v.bodega_id = b.id and v.unidad_negocio = 'RETAIL'
       and (p_desde is null or v.periodo >= p_desde)
       and (p_hasta is null or v.periodo <= p_hasta)
  group by b.id, b.nombre, b.es_externa
  order by coalesce(sum(v.galones),0) desc;
$$;

-- Split de galones con rango (para % salidas kg con filtros a futuro).
drop function if exists rpc_split_global(date);
create or replace function rpc_split_global(p_desde date default null, p_hasta date default null)
returns table (gal_externa numeric, gal_ibague numeric, venta_externa numeric, venta_ibague numeric)
language sql stable as $$
  select
    coalesce(sum(v.galones)  filter (where b.es_externa),0)::numeric,
    coalesce(sum(v.galones)  filter (where not b.es_externa),0)::numeric,
    coalesce(sum(v.venta_neta) filter (where b.es_externa),0)::numeric,
    coalesce(sum(v.venta_neta) filter (where not b.es_externa),0)::numeric
  from ventas_mensuales v join bodegas b on b.id = v.bodega_id
  where v.unidad_negocio = 'RETAIL'
    and (p_desde is null or v.periodo >= p_desde)
    and (p_hasta is null or v.periodo <= p_hasta);
$$;

-- Serie mensual de despachos: externa vs Ibagué por mes (histórico, RETAIL).
create or replace function rpc_despachos_mensual_split(
  p_bodega bigint default null, p_desde date default null, p_hasta date default null
) returns table (periodo date, desp_externa numeric, desp_ibague numeric)
language sql stable as $$
  select d.periodo,
    coalesce(sum(d.num_despachos) filter (where b.es_externa and (p_bodega is null or d.bodega_id = p_bodega)),0)::numeric,
    coalesce(sum(d.num_despachos) filter (where b.codigo = 'planta_ibague'),0)::numeric
  from despachos_mensuales d join bodegas b on b.id = d.bodega_id
  where d.unidad_negocio = 'RETAIL'
    and (p_desde is null or d.periodo >= p_desde)
    and (p_hasta is null or d.periodo <= p_hasta)
  group by d.periodo order by d.periodo;
$$;

-- Valor del inventario almacenado en bodegas externas (para decisión de almacenamiento).
create or replace function rpc_valor_inventario_externas()
returns table (bodega_id bigint, nombre text, valor numeric, unidades numeric)
language sql stable as $$
  select i.bodega_id, b.nombre, coalesce(sum(i.costo_total),0)::numeric, coalesce(sum(i.cantidad_inventario),0)::numeric
  from inventario i join bodegas b on b.id = i.bodega_id and b.es_externa
  where i.fecha_snapshot = (select max(fecha_snapshot) from inventario)
  group by i.bodega_id, b.nombre order by 3 desc;
$$;

-- =============================================================================
--  FIN
-- =============================================================================
