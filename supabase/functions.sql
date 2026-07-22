-- =============================================================================
--  Funciones RPC para los tableros. Ejecuta este archivo DESPUÉS de schema.sql
--  y de cargar los datos. Se llaman desde el aplicativo con supabase.rpc(...).
-- =============================================================================

-- 1. Serie mensual de despachos (cantidad, galones, venta) filtrable por bodega/artículo.
create or replace function rpc_ventas_mensuales(
  p_bodega bigint default null,
  p_articulo text default null,
  p_desde date default null
) returns table (periodo date, cantidad numeric, galones numeric, venta_neta numeric)
language sql stable as $$
  select periodo,
         sum(cantidad)::numeric,
         sum(galones)::numeric,
         sum(venta_neta)::numeric
  from ventas_mensuales
  where (p_bodega is null or bodega_id = p_bodega)
    and (p_articulo is null or articulo = p_articulo)
    and (p_desde is null or periodo >= p_desde)
  group by periodo
  order by periodo;
$$;

-- 2. Top productos por galones despachados en una bodega.
create or replace function rpc_top_productos(
  p_bodega bigint default null,
  p_desde date default null,
  p_limite int default 15
) returns table (articulo text, descripcion text, cantidad numeric, galones numeric, venta_neta numeric)
language sql stable as $$
  select v.articulo,
         max(p.descripcion) as descripcion,
         sum(v.cantidad)::numeric,
         sum(v.galones)::numeric,
         sum(v.venta_neta)::numeric
  from ventas_mensuales v
  left join productos p on p.articulo = v.articulo
  where (p_bodega is null or v.bodega_id = p_bodega)
    and (p_desde is null or v.periodo >= p_desde)
  group by v.articulo
  order by sum(v.galones) desc
  limit p_limite;
$$;

-- 3. % externa vs Ibagué (global, en galones y en venta).
create or replace function rpc_split_global(p_desde date default null)
returns table (gal_externa numeric, gal_ibague numeric, venta_externa numeric, venta_ibague numeric)
language sql stable as $$
  select
    coalesce(sum(v.galones)  filter (where b.es_externa), 0)::numeric,
    coalesce(sum(v.galones)  filter (where not b.es_externa), 0)::numeric,
    coalesce(sum(v.venta_neta) filter (where b.es_externa), 0)::numeric,
    coalesce(sum(v.venta_neta) filter (where not b.es_externa), 0)::numeric
  from ventas_mensuales v
  join bodegas b on b.id = v.bodega_id
  where (p_desde is null or v.periodo >= p_desde);
$$;

-- 4. Para una bodega EXTERNA seleccionada: ciudades a las que despacha,
--    y cuánto de esas ciudades salió desde la bodega externa vs desde Planta Ibagué.
create or replace function rpc_ciudades_bodega(
  p_bodega bigint,
  p_desde date default null
) returns table (
  ciudad_entrega text,
  gal_desde_bodega numeric,
  gal_desde_ibague numeric,
  gal_total numeric,
  pct_desde_bodega numeric
)
language sql stable as $$
  with ciudades as (
    select distinct ciudad_entrega
    from ventas_mensuales
    where bodega_id = p_bodega
      and (p_desde is null or periodo >= p_desde)
      and coalesce(ciudad_entrega,'') <> ''
  )
  select
    c.ciudad_entrega,
    coalesce(sum(v.galones) filter (where v.bodega_id = p_bodega), 0)::numeric as gal_desde_bodega,
    coalesce(sum(v.galones) filter (where b.codigo = 'planta_ibague'), 0)::numeric as gal_desde_ibague,
    coalesce(sum(v.galones), 0)::numeric as gal_total,
    round(
      coalesce(sum(v.galones) filter (where v.bodega_id = p_bodega), 0)
      / nullif(sum(v.galones), 0) * 100, 1
    ) as pct_desde_bodega
  from ciudades c
  join ventas_mensuales v on v.ciudad_entrega = c.ciudad_entrega
  join bodegas b on b.id = v.bodega_id
  where (p_desde is null or v.periodo >= p_desde)
  group by c.ciudad_entrega
  order by gal_total desc;
$$;

-- 5. Resumen por bodega (galones y venta del periodo) para KPIs y ranking.
create or replace function rpc_resumen_bodegas(p_desde date default null)
returns table (bodega_id bigint, nombre text, es_externa boolean, galones numeric, venta_neta numeric)
language sql stable as $$
  select b.id, b.nombre, b.es_externa,
         coalesce(sum(v.galones),0)::numeric,
         coalesce(sum(v.venta_neta),0)::numeric
  from bodegas b
  left join ventas_mensuales v
    on v.bodega_id = b.id and (p_desde is null or v.periodo >= p_desde)
  group by b.id, b.nombre, b.es_externa
  order by coalesce(sum(v.galones),0) desc;
$$;
