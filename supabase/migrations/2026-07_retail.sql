-- =============================================================================
--  MIGRACIÓN — Enfoque en unidad de negocio RETAIL + tableros nuevos + Devolver.
--  Ejecuta este archivo COMPLETO en el SQL Editor de Supabase, DESPUÉS de
--  schema.sql, functions.sql y 2026-07_planeacion.sql. Es idempotente.
--
--  IMPORTANTE: después de correr esto, ejecuta `npm run import-seed` para
--  recargar las ventas con la columna unidad_negocio.
-- =============================================================================

-- 1. Columna de unidad de negocio en ventas
alter table ventas_mensuales add column if not exists unidad_negocio text;
create index if not exists idx_vm_unidad on ventas_mensuales(unidad_negocio);

-- Constante de negocio: todo el tablero se centra en RETAIL.
-- (Si algún día quieres cambiar de unidad, reemplaza 'RETAIL' en las funciones.)

-- =============================================================================
-- 2. Funciones de tableros y planeación — ahora filtradas a RETAIL
-- =============================================================================

create or replace function rpc_ventas_mensuales(
  p_bodega bigint default null,
  p_articulo text default null,
  p_desde date default null
) returns table (periodo date, cantidad numeric, galones numeric, venta_neta numeric)
language sql stable as $$
  select periodo, sum(cantidad)::numeric, sum(galones)::numeric, sum(venta_neta)::numeric
  from ventas_mensuales
  where unidad_negocio = 'RETAIL'
    and (p_bodega is null or bodega_id = p_bodega)
    and (p_articulo is null or articulo = p_articulo)
    and (p_desde is null or periodo >= p_desde)
  group by periodo order by periodo;
$$;

create or replace function rpc_top_productos(
  p_bodega bigint default null, p_desde date default null, p_limite int default 15
) returns table (articulo text, descripcion text, cantidad numeric, galones numeric, venta_neta numeric)
language sql stable as $$
  select v.articulo, max(p.descripcion), sum(v.cantidad)::numeric, sum(v.galones)::numeric, sum(v.venta_neta)::numeric
  from ventas_mensuales v left join productos p on p.articulo = v.articulo
  where v.unidad_negocio = 'RETAIL'
    and (p_bodega is null or v.bodega_id = p_bodega)
    and (p_desde is null or v.periodo >= p_desde)
  group by v.articulo order by sum(v.galones) desc limit p_limite;
$$;

create or replace function rpc_split_global(p_desde date default null)
returns table (gal_externa numeric, gal_ibague numeric, venta_externa numeric, venta_ibague numeric)
language sql stable as $$
  select
    coalesce(sum(v.galones)  filter (where b.es_externa),0)::numeric,
    coalesce(sum(v.galones)  filter (where not b.es_externa),0)::numeric,
    coalesce(sum(v.venta_neta) filter (where b.es_externa),0)::numeric,
    coalesce(sum(v.venta_neta) filter (where not b.es_externa),0)::numeric
  from ventas_mensuales v join bodegas b on b.id = v.bodega_id
  where v.unidad_negocio = 'RETAIL' and (p_desde is null or v.periodo >= p_desde);
$$;

create or replace function rpc_resumen_bodegas(p_desde date default null)
returns table (bodega_id bigint, nombre text, es_externa boolean, galones numeric, venta_neta numeric)
language sql stable as $$
  select b.id, b.nombre, b.es_externa,
         coalesce(sum(v.galones),0)::numeric, coalesce(sum(v.venta_neta),0)::numeric
  from bodegas b
  left join ventas_mensuales v
    on v.bodega_id = b.id and v.unidad_negocio = 'RETAIL'
       and (p_desde is null or v.periodo >= p_desde)
  group by b.id, b.nombre, b.es_externa
  order by coalesce(sum(v.galones),0) desc;
$$;

create or replace function rpc_ciudades_bodega(p_bodega bigint, p_desde date default null)
returns table (ciudad_entrega text, gal_desde_bodega numeric, gal_desde_ibague numeric, gal_total numeric, pct_desde_bodega numeric)
language sql stable as $$
  with ciudades as (
    select distinct ciudad_entrega from ventas_mensuales
    where bodega_id = p_bodega and unidad_negocio = 'RETAIL'
      and (p_desde is null or periodo >= p_desde) and coalesce(ciudad_entrega,'') <> ''
  )
  select c.ciudad_entrega,
    coalesce(sum(v.galones) filter (where v.bodega_id = p_bodega),0)::numeric,
    coalesce(sum(v.galones) filter (where b.codigo = 'planta_ibague'),0)::numeric,
    coalesce(sum(v.galones),0)::numeric,
    round(coalesce(sum(v.galones) filter (where v.bodega_id = p_bodega),0) / nullif(sum(v.galones),0) * 100, 1)
  from ciudades c
  join ventas_mensuales v on v.ciudad_entrega = c.ciudad_entrega and v.unidad_negocio = 'RETAIL'
  join bodegas b on b.id = v.bodega_id
  where (p_desde is null or v.periodo >= p_desde)
  group by c.ciudad_entrega order by coalesce(sum(v.galones),0) desc;
$$;

create or replace function rpc_planeacion_tabla(p_bodega bigint, p_meses int default 12)
returns table (articulo text, descripcion text, inv_satelite numeric, inv_principal_disp numeric,
               consumo_mes_zona numeric, galones_por_unidad numeric, sugerido numeric)
language sql stable as $$
  with desde as (select (date_trunc('month', current_date) - make_interval(months => p_meses))::date d),
  ciudades as (
    select distinct ciudad_entrega from ventas_mensuales, desde
    where bodega_id = p_bodega and unidad_negocio = 'RETAIL' and periodo >= desde.d and coalesce(ciudad_entrega,'') <> ''
  ),
  zona_dem as (
    select v.articulo, sum(v.cantidad) / nullif(count(distinct v.periodo),0) as consumo_mes
    from ventas_mensuales v join ciudades c on c.ciudad_entrega = v.ciudad_entrega cross join desde
    where v.unidad_negocio = 'RETAIL' and v.periodo >= desde.d
    group by v.articulo
  ),
  inv_sat as (
    select articulo, sum(cantidad_inventario) as cant from inventario
    where bodega_id = p_bodega and fecha_snapshot = (select max(fecha_snapshot) from inventario)
    group by articulo
  ),
  base as (
    select articulo from zona_dem
    union select articulo from inv_sat
    union select articulo from proyeccion where bodega_id = p_bodega
  )
  select b.articulo, pr.descripcion,
    coalesce(isat.cant,0)::numeric, coalesce(ip.cantidad_disponible,0)::numeric,
    coalesce(zd.consumo_mes,0)::numeric, coalesce(pr.galones_por_unidad,0)::numeric,
    coalesce(py.sugerido_abastecer,0)::numeric
  from base b
  left join productos pr on pr.articulo = b.articulo
  left join inv_sat isat on isat.articulo = b.articulo
  left join inventario_principal ip on ip.articulo = b.articulo
  left join zona_dem zd on zd.articulo = b.articulo
  left join proyeccion py on py.articulo = b.articulo and py.bodega_id = p_bodega
  order by coalesce(zd.consumo_mes,0) desc, b.articulo;
$$;

create or replace function rpc_planeacion_split(p_bodega bigint, p_meses int default 12)
returns table (articulo text, descripcion text, und_satelite numeric, und_ibague numeric,
               gal_satelite numeric, gal_ibague numeric, gal_total numeric, pct_satelite numeric)
language sql stable as $$
  with desde as (select (date_trunc('month', current_date) - make_interval(months => p_meses))::date d),
  ciudades as (
    select distinct ciudad_entrega from ventas_mensuales, desde
    where bodega_id = p_bodega and unidad_negocio = 'RETAIL' and periodo >= desde.d and coalesce(ciudad_entrega,'') <> ''
  )
  select v.articulo, max(pr.descripcion),
    coalesce(sum(v.cantidad) filter (where v.bodega_id = p_bodega),0)::numeric,
    coalesce(sum(v.cantidad) filter (where b.codigo = 'planta_ibague'),0)::numeric,
    coalesce(sum(v.galones)  filter (where v.bodega_id = p_bodega),0)::numeric,
    coalesce(sum(v.galones)  filter (where b.codigo = 'planta_ibague'),0)::numeric,
    coalesce(sum(v.galones),0)::numeric,
    round(coalesce(sum(v.galones) filter (where v.bodega_id = p_bodega),0) / nullif(sum(v.galones),0) * 100, 1)
  from ventas_mensuales v
  join ciudades c on c.ciudad_entrega = v.ciudad_entrega
  join bodegas b on b.id = v.bodega_id
  left join productos pr on pr.articulo = v.articulo
  cross join desde
  where v.unidad_negocio = 'RETAIL' and v.periodo >= desde.d
  group by v.articulo having coalesce(sum(v.galones),0) > 0 order by coalesce(sum(v.galones),0) desc;
$$;

-- =============================================================================
-- 3. Vista de días de inventario — consumo RETAIL (últimos 12 meses)
-- =============================================================================
create or replace view v_dias_inventario as
with prom as (
  select bodega_id, articulo,
         sum(cantidad) / nullif(count(distinct periodo),0) as prom_mensual_und,
         sum(galones)  / nullif(count(distinct periodo),0) as prom_mensual_gal
  from ventas_mensuales
  where unidad_negocio = 'RETAIL' and periodo >= (current_date - interval '12 months')
  group by bodega_id, articulo
)
select i.bodega_id, b.nombre as bodega, b.es_externa, i.articulo, p.descripcion,
  i.cantidad_inventario, i.galones as galones_inventario,
  coalesce(pr.prom_mensual_und,0) as consumo_mensual_und,
  coalesce(pr.prom_mensual_gal,0) as consumo_mensual_gal,
  case when coalesce(pr.prom_mensual_und,0) > 0
       then round((i.cantidad_inventario / pr.prom_mensual_und) * 30, 1) else null end as dias_inventario
from inventario i
join bodegas b on b.id = i.bodega_id
left join productos p on p.articulo = i.articulo
left join prom pr on pr.bodega_id = i.bodega_id and pr.articulo = i.articulo
where i.fecha_snapshot = (select max(fecha_snapshot) from inventario);

-- =============================================================================
-- 4. Funciones nuevas para los tableros del HTML
-- =============================================================================

-- 4.1 Tendencia mensual del % que sale de bodegas externas (RETAIL, en galones)
create or replace function rpc_trend_externa(p_desde date default null)
returns table (periodo date, gal_externa numeric, gal_total numeric, pct_externa numeric)
language sql stable as $$
  select v.periodo,
    coalesce(sum(v.galones) filter (where b.es_externa),0)::numeric,
    coalesce(sum(v.galones),0)::numeric,
    round(coalesce(sum(v.galones) filter (where b.es_externa),0) / nullif(sum(v.galones),0) * 100, 1)
  from ventas_mensuales v join bodegas b on b.id = v.bodega_id
  where v.unidad_negocio = 'RETAIL' and (p_desde is null or v.periodo >= p_desde)
  group by v.periodo order by v.periodo;
$$;

-- 4.2 Cobertura por ciudad: desde qué bodega se despacha cada ciudad (RETAIL)
create or replace function rpc_cobertura_ciudad(p_desde date default null)
returns table (ciudad_entrega text, departamento text, gal_ibague numeric, gal_externa numeric,
               gal_total numeric, pct_externa numeric, bodega_externa_principal text)
language sql stable as $$
  with base as (
    select v.ciudad_entrega, max(v.departamento) as departamento,
      coalesce(sum(v.galones) filter (where b.codigo='planta_ibague'),0) as gal_ibague,
      coalesce(sum(v.galones) filter (where b.es_externa),0) as gal_externa,
      coalesce(sum(v.galones),0) as gal_total
    from ventas_mensuales v join bodegas b on b.id=v.bodega_id
    where v.unidad_negocio='RETAIL' and (p_desde is null or v.periodo>=p_desde)
      and coalesce(v.ciudad_entrega,'')<>''
    group by v.ciudad_entrega
  ),
  prin as (
    select distinct on (v.ciudad_entrega) v.ciudad_entrega, b.nombre as bodega
    from ventas_mensuales v join bodegas b on b.id=v.bodega_id
    where v.unidad_negocio='RETAIL' and b.es_externa and (p_desde is null or v.periodo>=p_desde)
    group by v.ciudad_entrega, b.nombre
    order by v.ciudad_entrega, sum(v.galones) desc
  )
  select base.ciudad_entrega, base.departamento, base.gal_ibague::numeric, base.gal_externa::numeric,
    base.gal_total::numeric,
    round(base.gal_externa / nullif(base.gal_total,0) * 100, 1),
    prin.bodega
  from base left join prin on prin.ciudad_entrega = base.ciudad_entrega
  order by base.gal_total desc;
$$;

-- 4.3 DEVOLVER: productos en bodegas externas con inventario > 0 y SIN rotación
--     (ni ventas ni despachos) en los últimos p_meses meses. Valor a recuperar.
create or replace function rpc_devolver(p_meses int default 8, p_bodega bigint default null)
returns table (bodega_id bigint, bodega text, articulo text, descripcion text,
               cantidad_inventario numeric, galones numeric, valor numeric, ultima_venta date)
language sql stable as $$
  with desde as (select (date_trunc('month', current_date) - make_interval(months => p_meses))::date d),
  movidos as (
    select distinct bodega_id, articulo from ventas_mensuales, desde
    where periodo >= desde.d
  ),
  ult as (
    select bodega_id, articulo, max(periodo) as mp from ventas_mensuales group by bodega_id, articulo
  )
  select i.bodega_id, b.nombre, i.articulo, p.descripcion,
    i.cantidad_inventario::numeric, i.galones::numeric, i.costo_total::numeric, ult.mp
  from inventario i
  join bodegas b on b.id = i.bodega_id and b.es_externa
  left join productos p on p.articulo = i.articulo
  left join movidos m on m.bodega_id = i.bodega_id and m.articulo = i.articulo
  left join ult on ult.bodega_id = i.bodega_id and ult.articulo = i.articulo
  where i.fecha_snapshot = (select max(fecha_snapshot) from inventario)
    and i.cantidad_inventario > 0
    and m.articulo is null
    and (p_bodega is null or i.bodega_id = p_bodega)
  order by i.costo_total desc;
$$;

-- =============================================================================
--  FIN DE LA MIGRACIÓN
-- =============================================================================
