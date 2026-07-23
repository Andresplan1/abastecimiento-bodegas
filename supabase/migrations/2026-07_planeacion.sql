-- =============================================================================
--  MIGRACIÓN — Módulos de Planeación (tabla unificada, split origen,
--  traslados con kilos, clientes exclusivos Ibagué).
--  Ejecuta este archivo COMPLETO en el SQL Editor de Supabase, DESPUÉS de
--  schema.sql y functions.sql. Es idempotente (se puede correr varias veces).
-- =============================================================================

-- 1. Columnas nuevas en productos: conversión a kilos
alter table productos add column if not exists galones_por_unidad numeric;   -- galones por cada unidad del SKU
alter table productos add column if not exists kg_por_galon numeric;         -- override de densidad por SKU (kg/galón); si es null se usa el global (3.3)

-- 2. Inventario disponible en la bodega principal A11-001 (solo producto terminado)
create table if not exists inventario_principal (
  articulo             text primary key references productos(articulo) on delete cascade,
  cantidad_disponible  numeric default 0,
  cantidad_inventario  numeric default 0,
  galones              numeric default 0,
  costo_total          numeric default 0,
  actualizado_por      uuid,
  updated_at           timestamptz default now()
);

-- 3. Clientes (base para "exclusivos de Ibagué" con mínimo en kilos editable)
create table if not exists clientes (
  id                        bigserial primary key,
  cliente                   text not null,
  nit                       text,
  gal_externa               numeric default 0,
  gal_ibague                numeric default 0,
  gal_total                 numeric default 0,
  pct_ibague                numeric,
  exclusivo_ibague          boolean default false,   -- editable
  ciudades_entrega          text,
  entrega_en_ciudad_externa boolean default false,
  min_kilos                 numeric,                  -- cantidad mínima en kilos a despachar (editable)
  notas                     text,                     -- editable
  actualizado_por           uuid,
  updated_at                timestamptz default now(),
  unique (cliente, nit)
);
create index if not exists idx_clientes_excl on clientes(exclusivo_ibague);

-- 4. RLS
alter table inventario_principal enable row level security;
alter table clientes             enable row level security;

drop policy if exists p_invprin_read on inventario_principal;
create policy p_invprin_read on inventario_principal for select using (auth.role() = 'authenticated');
drop policy if exists p_invprin_write on inventario_principal;
create policy p_invprin_write on inventario_principal for all
  using (auth_rol() in ('planeacion','admin')) with check (auth_rol() in ('planeacion','admin'));

drop policy if exists p_clientes_read on clientes;
create policy p_clientes_read on clientes for select using (auth.role() = 'authenticated');
drop policy if exists p_clientes_write on clientes;
create policy p_clientes_write on clientes for all
  using (auth_rol() in ('planeacion','admin')) with check (auth_rol() in ('planeacion','admin'));

-- 5. RPC — Tabla unificada de planeación por bodega satélite.
--    consumo_mes_zona = demanda de TODAS las ciudades que atiende la satélite
--    (satélite + Ibagué a esas ciudades), promedio de los últimos p_meses meses.
create or replace function rpc_planeacion_tabla(p_bodega bigint, p_meses int default 12)
returns table (
  articulo text,
  descripcion text,
  inv_satelite numeric,
  inv_principal_disp numeric,
  consumo_mes_zona numeric,
  galones_por_unidad numeric,
  sugerido numeric
)
language sql stable as $$
  with desde as (select (date_trunc('month', current_date) - make_interval(months => p_meses))::date d),
  ciudades as (
    select distinct ciudad_entrega
    from ventas_mensuales, desde
    where bodega_id = p_bodega and periodo >= desde.d and coalesce(ciudad_entrega,'') <> ''
  ),
  zona_dem as (
    select v.articulo,
           sum(v.cantidad) / nullif(count(distinct v.periodo),0) as consumo_mes
    from ventas_mensuales v
    join ciudades c on c.ciudad_entrega = v.ciudad_entrega
    cross join desde
    where v.periodo >= desde.d
    group by v.articulo
  ),
  inv_sat as (
    select articulo, sum(cantidad_inventario) as cant
    from inventario
    where bodega_id = p_bodega
      and fecha_snapshot = (select max(fecha_snapshot) from inventario)
    group by articulo
  ),
  base as (
    select articulo from zona_dem
    union select articulo from inv_sat
    union select articulo from proyeccion where bodega_id = p_bodega
  )
  select
    b.articulo,
    pr.descripcion,
    coalesce(isat.cant, 0)::numeric              as inv_satelite,
    coalesce(ip.cantidad_disponible, 0)::numeric as inv_principal_disp,
    coalesce(zd.consumo_mes, 0)::numeric         as consumo_mes_zona,
    coalesce(pr.galones_por_unidad, 0)::numeric  as galones_por_unidad,
    coalesce(py.sugerido_abastecer, 0)::numeric  as sugerido
  from base b
  left join productos pr on pr.articulo = b.articulo
  left join inv_sat isat on isat.articulo = b.articulo
  left join inventario_principal ip on ip.articulo = b.articulo
  left join zona_dem zd on zd.articulo = b.articulo
  left join proyeccion py on py.articulo = b.articulo and py.bodega_id = p_bodega
  order by coalesce(zd.consumo_mes,0) desc, b.articulo;
$$;

-- 6. RPC — Split por SKU: cuánto salió a la zona de la satélite desde la
--    propia satélite vs desde Planta Ibagué (unidades y galones).
create or replace function rpc_planeacion_split(p_bodega bigint, p_meses int default 12)
returns table (
  articulo text,
  descripcion text,
  und_satelite numeric,
  und_ibague numeric,
  gal_satelite numeric,
  gal_ibague numeric,
  gal_total numeric,
  pct_satelite numeric
)
language sql stable as $$
  with desde as (select (date_trunc('month', current_date) - make_interval(months => p_meses))::date d),
  ciudades as (
    select distinct ciudad_entrega
    from ventas_mensuales, desde
    where bodega_id = p_bodega and periodo >= desde.d and coalesce(ciudad_entrega,'') <> ''
  )
  select
    v.articulo,
    max(pr.descripcion) as descripcion,
    coalesce(sum(v.cantidad) filter (where v.bodega_id = p_bodega),0)::numeric        as und_satelite,
    coalesce(sum(v.cantidad) filter (where b.codigo = 'planta_ibague'),0)::numeric    as und_ibague,
    coalesce(sum(v.galones)  filter (where v.bodega_id = p_bodega),0)::numeric         as gal_satelite,
    coalesce(sum(v.galones)  filter (where b.codigo = 'planta_ibague'),0)::numeric     as gal_ibague,
    coalesce(sum(v.galones),0)::numeric                                                as gal_total,
    round(coalesce(sum(v.galones) filter (where v.bodega_id = p_bodega),0)
          / nullif(sum(v.galones),0) * 100, 1)                                         as pct_satelite
  from ventas_mensuales v
  join ciudades c on c.ciudad_entrega = v.ciudad_entrega
  join bodegas b on b.id = v.bodega_id
  left join productos pr on pr.articulo = v.articulo
  cross join desde
  where v.periodo >= desde.d
  group by v.articulo
  having coalesce(sum(v.galones),0) > 0
  order by gal_total desc;
$$;

-- =============================================================================
--  FIN DE LA MIGRACIÓN
-- =============================================================================
