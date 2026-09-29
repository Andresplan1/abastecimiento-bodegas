-- =============================================================================
--  MIGRACIÓN — Consumo por CIUDAD DE ENTREGA para bodegas de despacho.
--  Una bodega (p.ej. OL&T Bogotá) abastece para despachar a ciertas ciudades:
--  su consumo (y el EOQ) se calcula con las ventas entregadas a esas ciudades.
--
--    · ventas_ciudad     -> ventas por mes / ciudad / artículo (lo llena el sync)
--    · bodega_ciudades   -> ciudades asignadas a cada bodega (editable en el app)
--    · rpc_planeacion_tabla -> si la bodega tiene ciudades, usa el consumo por ciudad
--
--  Ejecuta en el SQL Editor. Idempotente. Luego vuelve a sincronizar ventas.
-- =============================================================================

-- Ventas por ciudad de entrega (para el consumo por ciudad).
create table if not exists ventas_ciudad (
  id              bigserial primary key,
  periodo         date not null,
  ciudad          text not null,
  ciudad_norm     text not null,         -- ciudad normalizada (MAYÚS, sin acentos)
  articulo        text not null,
  cantidad        numeric default 0,
  cantidad_retail numeric default 0,
  galones         numeric default 0,
  unique (periodo, ciudad_norm, articulo)
);
create index if not exists idx_vc_ciudad on ventas_ciudad(ciudad_norm);
create index if not exists idx_vc_periodo on ventas_ciudad(periodo);
alter table ventas_ciudad enable row level security;
drop policy if exists p_vc_read on ventas_ciudad;
create policy p_vc_read on ventas_ciudad for select using (auth.role() = 'authenticated');
drop policy if exists p_vc_write on ventas_ciudad;
create policy p_vc_write on ventas_ciudad for all
  using (auth_rol() in ('planeacion','logistica','admin')) with check (auth_rol() in ('planeacion','logistica','admin'));

-- Ciudades de entrega asignadas a una bodega (editable por logística/admin).
create table if not exists bodega_ciudades (
  id          bigserial primary key,
  bodega_id   bigint references bodegas(id) on delete cascade,
  ciudad      text not null,
  ciudad_norm text not null,
  created_at  timestamptz default now(),
  unique (bodega_id, ciudad_norm)
);
create index if not exists idx_bc_bodega on bodega_ciudades(bodega_id);
alter table bodega_ciudades enable row level security;
drop policy if exists p_bc_read on bodega_ciudades;
create policy p_bc_read on bodega_ciudades for select using (auth.role() = 'authenticated');
drop policy if exists p_bc_write on bodega_ciudades;
create policy p_bc_write on bodega_ciudades for all
  using (auth_rol() in ('logistica','admin')) with check (auth_rol() in ('logistica','admin'));

-- Planeación: si la bodega tiene ciudades asignadas, el consumo = ventas a esas
-- ciudades; si no, el consumo por su código de bodega (comportamiento actual).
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
  ciud as (select ciudad_norm from bodega_ciudades where bodega_id = p_bodega),
  tiene_ciudades as (select (count(*) > 0) as si from ciud),
  consumo_ciudad as (
    select vc.articulo,
      sum(case when p_solo_retail then coalesce(vc.cantidad_retail,0) else vc.cantidad end)
        / (select n from nwin) as consumo_mes
    from ventas_ciudad vc
    join win w on w.periodo = vc.periodo
    where vc.ciudad_norm in (select ciudad_norm from ciud)
    group by vc.articulo
  ),
  consumo_cod as (
    select vd.articulo,
      sum(case when p_solo_retail then coalesce(vd.cantidad_retail,0) else vd.cantidad end)
        / (select n from nwin) as consumo_mes
    from ventas_detalle vd
    join win w on w.periodo = vd.periodo
    where vd.codigo = (select codigo from cod)
    group by vd.articulo
  ),
  consumo as (
    select articulo, consumo_mes from consumo_ciudad where (select si from tiene_ciudades)
    union all
    select articulo, consumo_mes from consumo_cod where not (select si from tiene_ciudades)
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

-- =============================================================================
--  FIN
-- =============================================================================
