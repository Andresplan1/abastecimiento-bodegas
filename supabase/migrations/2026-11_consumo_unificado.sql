-- =============================================================================
--  MIGRACIÓN — UN SOLO cálculo de consumo para todo el aplicativo.
--  Antes: Inventario calculaba el consumo por bodega_id (12 meses, todos los
--  canales) y Planeación por zona (ciudades asignadas, RETAIL). No concordaban.
--  Ahora ambas ventanas usan la MISMA función: rpc_consumo_articulo().
--
--  Definición única de "consumo mensual" de una bodega para un producto:
--    · Si la bodega tiene ciudades asignadas (bodega_ciudades): promedio mensual
--      de las ventas (RETAIL) a esas ciudades = demanda de su ZONA.
--    · Si no tiene ciudades asignadas: promedio mensual de las ventas por su
--      código de bodega (comportamiento anterior, como respaldo).
--
--  Además: el "sugerido" de Planeación pasa de 15 a 30 días de cobertura.
--  Ejecuta en el SQL Editor. Idempotente (create or replace).
-- =============================================================================

-- 0) Elimina CUALQUIER versión previa de estas funciones (evita ambigüedad de
--    sobrecargas que rompe la llamada desde la app). Idempotente.
do $$
declare r record;
begin
  for r in
    select oid::regprocedure as sig from pg_proc
    where proname in ('rpc_planeacion_tabla', 'rpc_inventario_dias', 'rpc_consumo_articulo')
  loop
    execute 'drop function if exists ' || r.sig || ' cascade';
  end loop;
end $$;

-- 1) Consumo mensual por producto para una bodega (fuente única de verdad).
create or replace function rpc_consumo_articulo(
  p_bodega bigint, p_meses int default 12, p_solo_retail boolean default true
)
returns table (articulo text, consumo_mes numeric)
language sql stable as $$
  with win as (
    select periodo from ventas_ciudad group by periodo order by periodo desc limit greatest(p_meses, 1)
  ),
  winm as (
    select periodo from ventas_mensuales group by periodo order by periodo desc limit greatest(p_meses, 1)
  ),
  ciu as (
    select ciudad_norm from bodega_ciudades where bodega_id = p_bodega
  ),
  tiene_ciu as (select count(*) > 0 as hay from ciu),
  -- ZONA: ventas a las ciudades asignadas (RETAIL si p_solo_retail).
  zona as (
    select vc.articulo,
      sum(case when p_solo_retail then coalesce(vc.cantidad_retail, 0) else vc.cantidad end)
        / nullif(count(distinct vc.periodo), 0) as consumo_mes
    from ventas_ciudad vc
    join ciu c on c.ciudad_norm = vc.ciudad_norm
    join win w on w.periodo = vc.periodo
    group by vc.articulo
  ),
  -- RESPALDO: ventas por código de bodega (cuando no hay ciudades asignadas).
  fallback as (
    select vm.articulo,
      sum(case when p_solo_retail and coalesce(vm.unidad_negocio, '') <> 'RETAIL' then 0 else vm.cantidad end)
        / nullif(count(distinct vm.periodo), 0) as consumo_mes
    from ventas_mensuales vm
    join winm w on w.periodo = vm.periodo
    where vm.bodega_id = p_bodega
    group by vm.articulo
  )
  select articulo, consumo_mes from zona     where (select hay from tiene_ciu)
  union all
  select articulo, consumo_mes from fallback where not (select hay from tiene_ciu);
$$;

-- 2) Planeación: usa el consumo único. Sugerido = llevar la satélite a 30 días.
create or replace function rpc_planeacion_tabla(
  p_bodega bigint, p_meses int default 12, p_solo_retail boolean default true
)
returns table (articulo text, descripcion text, inv_satelite numeric, inv_principal_disp numeric,
               consumo_mes_zona numeric, galones_por_unidad numeric, sugerido numeric)
language sql stable as $$
  with consumo as (
    select articulo, consumo_mes from rpc_consumo_articulo(p_bodega, p_meses, p_solo_retail)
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
    -- Sugerido = lo que falta para cubrir 30 días de consumo (≈ 1 mes). Sin consumo, 0.
    greatest(0, ceil(coalesce(cs.consumo_mes, 0)) - coalesce(isat.cant, 0))::numeric as sugerido
  from base b
  left join productos pr on pr.articulo = b.articulo
  left join inv_sat isat on isat.articulo = b.articulo
  left join inventario_principal ip on ip.articulo = b.articulo
  left join consumo cs on cs.articulo = b.articulo
  order by coalesce(cs.consumo_mes, 0) desc, b.articulo;
$$;

-- 3) Inventario: días de cobertura con el MISMO consumo que Planeación.
create or replace function rpc_inventario_dias(
  p_bodega bigint, p_solo_retail boolean default true
)
returns table (bodega_id bigint, articulo text, descripcion text,
               cantidad_inventario numeric, galones_inventario numeric,
               consumo_mensual_und numeric, dias_inventario numeric)
language sql stable as $$
  with inv as (
    select articulo, sum(cantidad_disponible) as cant, sum(galones) as gal
    from inventario
    where bodega_id = p_bodega and fecha_snapshot = (select max(fecha_snapshot) from inventario)
    group by articulo
  ),
  consumo as (
    select articulo, consumo_mes from rpc_consumo_articulo(p_bodega, 12, p_solo_retail)
  )
  select p_bodega::bigint, iv.articulo, pr.descripcion,
    iv.cant::numeric, iv.gal::numeric,
    coalesce(cs.consumo_mes, 0)::numeric,
    case when coalesce(cs.consumo_mes, 0) > 0
      then round((iv.cant / cs.consumo_mes) * 30, 1)
      else null end
  from inv iv
  left join productos pr on pr.articulo = iv.articulo
  left join consumo cs on cs.articulo = iv.articulo
  order by iv.cant desc;
$$;

-- Recarga el esquema de PostgREST (para que la API vea las funciones nuevas ya).
notify pgrst, 'reload schema';

-- =============================================================================
--  FIN
-- =============================================================================
