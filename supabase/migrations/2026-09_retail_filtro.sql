-- =============================================================================
--  MIGRACIÓN — Filtro "Solo RETAIL" en el consumo de Planeación.
--  Agrega ventas_detalle.cantidad_retail (parte RETAIL de la cantidad) y un
--  parámetro p_solo_retail a rpc_planeacion_tabla. Requiere re-sincronizar
--  ventas para llenar cantidad_retail. Ejecuta en el SQL Editor. Idempotente.
-- =============================================================================

alter table ventas_detalle add column if not exists cantidad_retail numeric default 0;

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
    select articulo, sum(cantidad_inventario) as cant from inventario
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

-- =============================================================================
--  FIN
-- =============================================================================
