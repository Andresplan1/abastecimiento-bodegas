-- =============================================================================
--  MIGRACIÓN — Sugerido de abastecimiento = llevar la satélite a 15 días.
--  Redefine rpc_planeacion_tabla: el "sugerido" ahora se calcula para cubrir
--  15 días de consumo. Si no hay consumo, el sugerido queda en 0.
--  Ejecuta en el SQL Editor. Idempotente (create or replace).
-- =============================================================================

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
    -- Sugerido = lo que falta para cubrir 15 días de consumo.
    -- Si no hay consumo, (consumo/30*15) = 0 y el resultado queda en 0.
    greatest(0, ceil((coalesce(zd.consumo_mes,0) / 30.0) * 15) - coalesce(isat.cant,0))::numeric as sugerido
  from base b
  left join productos pr on pr.articulo = b.articulo
  left join inv_sat isat on isat.articulo = b.articulo
  left join inventario_principal ip on ip.articulo = b.articulo
  left join zona_dem zd on zd.articulo = b.articulo
  order by coalesce(zd.consumo_mes,0) desc, b.articulo;
$$;

-- =============================================================================
--  FIN
-- =============================================================================
