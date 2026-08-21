-- =============================================================================
--  MIGRACIÓN — Modelo EOQ: ventas por SKU / bodega / mes (para el archivo EOQ).
--  Ejecuta en el SQL Editor. Idempotente. Luego corre `npm run import-seed`.
-- =============================================================================

-- Ventas (cantidades despachadas) agregadas por mes, bodega y referencia.
-- Alimenta el archivo descargable "Modelo EOQ" (una hoja por bodega externa).
create table if not exists ventas_detalle (
  id          bigserial primary key,
  periodo     date not null,          -- primer día del mes
  codigo      text not null,          -- código de bodega del sistema (bodegas.codigo)
  articulo    text not null,
  descripcion text,
  zona        text,
  cantidad    numeric default 0,      -- unidades despachadas (CANTIDAD PEDIDA)
  galones     numeric default 0,      -- galones despachados
  unique (periodo, codigo, articulo)
);
create index if not exists idx_vd_codigo on ventas_detalle(codigo);
create index if not exists idx_vd_periodo on ventas_detalle(periodo);
alter table ventas_detalle enable row level security;
drop policy if exists p_vd_read on ventas_detalle;
create policy p_vd_read on ventas_detalle for select using (auth.role() = 'authenticated');
drop policy if exists p_vd_write on ventas_detalle;
create policy p_vd_write on ventas_detalle for all
  using (auth_rol() in ('planeacion','logistica','admin')) with check (auth_rol() in ('planeacion','logistica','admin'));

-- Inventario actual por bodega externa, segmentado por clasificación
-- ABC-Tendencia (misma lógica del modelo EOQ, sobre los últimos 10 meses).
create or replace function rpc_inventario_abc(p_bodega int default null)
returns table (bodega_id int, bodega text, abc_tend text, skus bigint, cantidad numeric, valor numeric)
language sql stable as $$
  with meses as (
    select distinct periodo from ventas_detalle order by periodo desc limit 10
  ),
  mlist as (
    select periodo, row_number() over (order by periodo asc) as rn from meses
  ),
  mx as (select coalesce(max(rn), 0)::int as maxrn from mlist),
  v as (
    select vd.codigo, vd.articulo, m.rn, vd.cantidad
    from ventas_detalle vd join mlist m on m.periodo = vd.periodo
  ),
  agg as (
    select codigo, articulo,
      count(*) filter (where cantidad > 0) as cnt_win,
      count(*) filter (where cantidad > 0 and rn >= (select maxrn from mx) - 5) as cnt_last6,
      coalesce(sum(cantidad) filter (where rn <= 3), 0) as sum_first3,
      coalesce(sum(cantidad) filter (where rn > 3), 0) as sum_rest
    from v group by codigo, articulo
  ),
  clasif as (
    select codigo, articulo,
      (case
        when cnt_last6 >= 5 then 'A'
        when cnt_win  >= 10 then 'A'
        when cnt_win  >= 7 then 'B'
        when cnt_win  >= 4 then 'C'
        when cnt_win  >= 1 then 'D'
        else 'E' end)
      || (case when sum_first3 > sum_rest then '-' else '+' end) as abc_tend
    from agg
  )
  select b.id, b.nombre,
    coalesce(cl.abc_tend, 'E+') as abc_tend,
    count(*)::bigint as skus,
    coalesce(sum(i.cantidad_inventario), 0)::numeric as cantidad,
    coalesce(sum(i.costo_total), 0)::numeric as valor
  from inventario i
  join bodegas b on b.id = i.bodega_id and b.es_externa = true
  left join clasif cl on cl.codigo = b.codigo and cl.articulo = i.articulo
  where i.fecha_snapshot = (select max(fecha_snapshot) from inventario)
    and (p_bodega is null or b.id = p_bodega)
  group by b.id, b.nombre, coalesce(cl.abc_tend, 'E+')
  order by b.nombre, coalesce(cl.abc_tend, 'E+');
$$;

-- =============================================================================
--  FIN
-- =============================================================================
