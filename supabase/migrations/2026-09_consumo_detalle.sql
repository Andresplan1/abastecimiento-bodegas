-- =============================================================================
--  MIGRACIÓN — Unificar el consumo de Planeación con la data viva (ventas_detalle).
--  Antes el "consumo_mes_zona" salía de la tabla vieja ventas_mensuales (cargada
--  una vez por CSV, no se sincroniza) y quedaba en 0. Ahora sale de ventas_detalle
--  (lo que se sincroniza a diario desde Drive), igual que el ABC y el Modelo EOQ,
--  para que todo concuerde. Promedio mensual sobre los últimos 10 meses (como el EOQ).
--  Ejecuta en el SQL Editor. Idempotente (create or replace).
-- =============================================================================

create or replace function rpc_planeacion_tabla(p_bodega bigint, p_meses int default 12)
returns table (articulo text, descripcion text, inv_satelite numeric, inv_principal_disp numeric,
               consumo_mes_zona numeric, galones_por_unidad numeric, sugerido numeric)
language sql stable as $$
  with win as (
    -- Últimos 10 meses con datos (misma ventana que el EOQ y el ABC).
    select periodo from ventas_detalle group by periodo order by periodo desc limit 10
  ),
  nwin as (select greatest(count(*), 1)::numeric as n from win),
  cod as (select codigo from bodegas where id = p_bodega),
  -- Consumo = ventas despachadas desde ESTA bodega (ventas_detalle), promedio mensual.
  consumo as (
    select vd.articulo, sum(vd.cantidad) / (select n from nwin) as consumo_mes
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
    -- Sugerido = lo que falta para 15 días de consumo (0 si no hay consumo).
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
