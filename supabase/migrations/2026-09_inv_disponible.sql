-- =============================================================================
--  MIGRACIÓN — Usar la "Cantidad Inv Disponible" (no la "Cantidad Inventario").
--  La disponible excluye lo ya comprometido para venta. Se aplica en:
--    · rpc_planeacion_tabla  (inventario de la bodega satélite)
--    · v_dias_inventario      (pantalla de inventario y días)
--  Ejecuta en el SQL Editor. Idempotente.
-- =============================================================================

-- 1) Planeación: el inventario de la satélite = cantidad_disponible.
create or replace function rpc_planeacion_tabla(
  p_bodega bigint, p_meses int default 12, p_solo_retail boolean default false
)
returns table (articulo text, descripcion text, inv_satelite numeric, inv_principal_disp numeric,
               consumo_mes_zona numeric, galones_por_unidad numeric, sugerido numeric)
language sql stable as $$
  with win as (
    select periodo from ventas_detalle group by periodo order by periodo desc limit 10
  ),
  nwin as (select greatest(count(*), 1)::numeric as n from win),
  cod as (select codigo from bodegas where id = p_bodega),
  consumo as (
    select vd.articulo,
      sum(case when p_solo_retail then coalesce(vd.cantidad_retail,0) else vd.cantidad end)
        / (select n from nwin) as consumo_mes
    from ventas_detalle vd
    join win w on w.periodo = vd.periodo
    where vd.codigo = (select codigo from cod)
    group by vd.articulo
  ),
  inv_sat as (
    select articulo, sum(cantidad_disponible) as cant from inventario
    where bodega_id = p_bodega and fecha_snapshot = (select max(fecha_snapshot) from inventario)
    group by articulo
  ),
  base as (
    select articulo from consumo
    union select articulo from inv_sat
    union select articulo from proyeccion where bodega_id = p_bodega
  )
  select b.articulo, pr.descripcion,
    coalesce(isat.cant, 0)::numeric, coalesce(ip.cantidad_disponible, 0)::numeric,
    coalesce(cs.consumo_mes, 0)::numeric, coalesce(pr.galones_por_unidad, 0)::numeric,
    greatest(0, ceil((coalesce(cs.consumo_mes, 0) / 30.0) * 15) - coalesce(isat.cant, 0))::numeric as sugerido
  from base b
  left join productos pr on pr.articulo = b.articulo
  left join inv_sat isat on isat.articulo = b.articulo
  left join inventario_principal ip on ip.articulo = b.articulo
  left join consumo cs on cs.articulo = b.articulo
  order by coalesce(cs.consumo_mes, 0) desc, b.articulo;
$$;

-- 2) Pantalla de inventario: cantidad y días con la disponible.
create or replace view v_dias_inventario as
with prom as (
  select bodega_id, articulo,
         sum(cantidad) / nullif(count(distinct periodo),0) as prom_mensual_und,
         sum(galones)  / nullif(count(distinct periodo),0) as prom_mensual_gal
  from ventas_mensuales
  where periodo >= (current_date - interval '12 months')
  group by bodega_id, articulo
)
select
  i.bodega_id,
  b.nombre                     as bodega,
  b.es_externa,
  i.articulo,
  p.descripcion,
  i.cantidad_disponible        as cantidad_inventario,   -- disponible (usable)
  i.galones                    as galones_inventario,
  coalesce(pr.prom_mensual_und,0) as consumo_mensual_und,
  coalesce(pr.prom_mensual_gal,0) as consumo_mensual_gal,
  case when coalesce(pr.prom_mensual_und,0) > 0
       then round((i.cantidad_disponible / pr.prom_mensual_und) * 30, 1)
       else null end           as dias_inventario
from inventario i
join bodegas b   on b.id = i.bodega_id
left join productos p on p.articulo = i.articulo
left join prom pr on pr.bodega_id = i.bodega_id and pr.articulo = i.articulo
where i.fecha_snapshot = (select max(fecha_snapshot) from inventario);

-- =============================================================================
--  FIN
-- =============================================================================
