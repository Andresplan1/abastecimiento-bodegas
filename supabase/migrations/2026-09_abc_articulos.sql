-- =============================================================================
--  MIGRACIÓN — ABC-Tendencia por producto y bodega (para la tabla de Planeación).
--  Misma lógica del tablero (rpc_inventario_abc) pero devuelta por artículo.
--  Ejecuta en el SQL Editor. Idempotente (create or replace).
-- =============================================================================

create or replace function rpc_abc_articulos(p_bodega bigint)
returns table (articulo text, abc_tend text)
language sql stable as $$
  with meses as (
    select distinct periodo from ventas_detalle order by periodo desc limit 10
  ),
  mlist as (
    select periodo, row_number() over (order by periodo asc) as rn from meses
  ),
  mx as (select coalesce(max(rn), 0)::int as maxrn from mlist),
  cod as (select codigo from bodegas where id = p_bodega),
  v as (
    select vd.articulo, m.rn, vd.cantidad
    from ventas_detalle vd
    join mlist m on m.periodo = vd.periodo
    where vd.codigo = (select codigo from cod)
  ),
  agg as (
    select articulo,
      count(*) filter (where cantidad > 0) as cnt_win,
      count(*) filter (where cantidad > 0 and rn >= (select maxrn from mx) - 5) as cnt_last6,
      coalesce(sum(cantidad) filter (where rn <= 3), 0) as sum_first3,
      coalesce(sum(cantidad) filter (where rn > 3), 0) as sum_rest
    from v group by articulo
  )
  select articulo,
    (case
      when cnt_last6 >= 5 then 'A'
      when cnt_win  >= 10 then 'A'
      when cnt_win  >= 7 then 'B'
      when cnt_win  >= 4 then 'C'
      when cnt_win  >= 1 then 'D'
      else 'E' end)
    || (case when sum_first3 > sum_rest then '-' else '+' end) as abc_tend
  from agg;
$$;

-- =============================================================================
--  FIN
-- =============================================================================
