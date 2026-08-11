-- =============================================================================
--  MIGRACIÓN — Devolver como proceso (flujo igual que abastecer) + días inv.
--  Ejecuta en el SQL Editor. Idempotente.
-- =============================================================================

-- 1. Tipo de movimiento en asignaciones: 'abastecer' (default) | 'devolver'
alter table asignaciones add column if not exists tipo text default 'abastecer';
update asignaciones set tipo = 'abastecer' where tipo is null;

-- Permitir abastecer y devolver del mismo periodo/bodega/artículo (unicidad incluye tipo).
alter table asignaciones drop constraint if exists asignaciones_periodo_bodega_id_articulo_key;
drop index if exists asignaciones_uni;
create unique index if not exists asignaciones_uni on asignaciones (periodo, bodega_id, articulo, tipo);

-- 2. rpc_devolver ahora incluye días de inventario (consumo RETAIL 12 meses).
drop function if exists rpc_devolver(int, bigint);
create or replace function rpc_devolver(p_meses int default 8, p_bodega bigint default null)
returns table (bodega_id bigint, bodega text, articulo text, descripcion text,
               cantidad_inventario numeric, galones numeric, valor numeric,
               dias_inventario numeric, ultima_venta date)
language sql stable as $$
  with desde as (select (date_trunc('month', current_date) - make_interval(months => p_meses))::date d),
  movidos as (
    select distinct bodega_id, articulo from ventas_mensuales, desde where periodo >= desde.d
  ),
  ult as (
    select bodega_id, articulo, max(periodo) as mp from ventas_mensuales group by bodega_id, articulo
  ),
  consumo as (
    select bodega_id, articulo, sum(cantidad)/nullif(count(distinct periodo),0) as prom_mes
    from ventas_mensuales
    where unidad_negocio = 'RETAIL' and periodo >= (current_date - interval '12 months')
    group by bodega_id, articulo
  )
  select i.bodega_id, b.nombre, i.articulo, p.descripcion,
    i.cantidad_inventario::numeric, i.galones::numeric, i.costo_total::numeric,
    case when coalesce(c.prom_mes,0) > 0
         then round((i.cantidad_inventario / c.prom_mes) * 30, 0) else null end,
    ult.mp
  from inventario i
  join bodegas b on b.id = i.bodega_id and b.es_externa
  left join productos p on p.articulo = i.articulo
  left join movidos m on m.bodega_id = i.bodega_id and m.articulo = i.articulo
  left join ult on ult.bodega_id = i.bodega_id and ult.articulo = i.articulo
  left join consumo c on c.bodega_id = i.bodega_id and c.articulo = i.articulo
  where i.fecha_snapshot = (select max(fecha_snapshot) from inventario)
    and i.cantidad_inventario > 0
    and m.articulo is null
    and (p_bodega is null or i.bodega_id = p_bodega)
  order by i.costo_total desc;
$$;

-- =============================================================================
--  FIN
-- =============================================================================
