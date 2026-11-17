-- =============================================================================
--  MIGRACIÓN — Pestaña Inicio / Zonas: contar PEDIDOS ÚNICOS, no envíos.
--  El conteo de despachos pasa de sum(num_despachos) [filas/envíos] a
--  count(distinct base_pv) [pedido único, sin R1/R2 ni líneas de producto],
--  tomado de despachos_detalle. Los KILOS y el FLETE (tarifa) se mantienen
--  como suma por envío (desde despachos_reales), que es lo correcto para costos.
--  Idempotente. Ejecuta en el SQL Editor. No requiere re-sincronizar.
--
--  Nota: los envíos sin PV (base_pv vacío) no se cuentan como pedido.
--  Rep Ent (tipo_origen='otra') no afecta los conteos ext/Ibagué.
-- =============================================================================

-- Reparto externa vs Ibagué (conteo por pedido; kilos/flete por envío).
create or replace function rpc_dreales_split(
  p_canal text default 'DIRECTA RETAIL', p_desde date default null, p_hasta date default null, p_ciudad text default null
) returns table (desp_externa numeric, desp_ibague numeric, kilos_externa numeric, kilos_ibague numeric,
                 tarifa_externa numeric, tarifa_ibague numeric)
language sql stable as $$
  with cnt as (
    select
      (count(distinct base_pv) filter (where tipo_origen='ext'))::numeric       as desp_externa,
      (count(distinct base_pv) filter (where tipo_origen='principal'))::numeric as desp_ibague
    from despachos_detalle
    where (p_canal is null or p_canal='' or canal=p_canal)
      and (p_desde is null or periodo>=p_desde) and (p_hasta is null or periodo<=p_hasta)
      and (p_ciudad is null or ciudad_bodega=p_ciudad or tipo_origen='principal')
      and base_pv is not null and base_pv <> ''
  ),
  kt as (
    select
      coalesce(sum(kilos)  filter (where tipo_origen='ext'),0)::numeric       as kilos_externa,
      coalesce(sum(kilos)  filter (where tipo_origen='principal'),0)::numeric as kilos_ibague,
      coalesce(sum(tarifa) filter (where tipo_origen='ext'),0)::numeric       as tarifa_externa,
      coalesce(sum(tarifa) filter (where tipo_origen='principal'),0)::numeric as tarifa_ibague
    from despachos_reales
    where (p_canal is null or p_canal='' or canal=p_canal)
      and (p_desde is null or periodo>=p_desde) and (p_hasta is null or periodo<=p_hasta)
      and (p_ciudad is null or ciudad_bodega=p_ciudad or tipo_origen='principal')
  )
  select cnt.desp_externa, cnt.desp_ibague, kt.kilos_externa, kt.kilos_ibague, kt.tarifa_externa, kt.tarifa_ibague
  from cnt, kt;
$$;

-- Serie mensual de despachos (conteo por pedido único).
create or replace function rpc_dreales_mensual(
  p_canal text default 'DIRECTA RETAIL', p_desde date default null, p_hasta date default null, p_ciudad text default null
) returns table (periodo date, desp_externa numeric, desp_ibague numeric)
language sql stable as $$
  select periodo,
    (count(distinct base_pv) filter (where tipo_origen='ext'))::numeric,
    (count(distinct base_pv) filter (where tipo_origen='principal'))::numeric
  from despachos_detalle
  where (p_canal is null or p_canal='' or canal=p_canal)
    and (p_desde is null or periodo>=p_desde) and (p_hasta is null or periodo<=p_hasta)
    and (p_ciudad is null or ciudad_bodega=p_ciudad or tipo_origen='principal')
    and base_pv is not null and base_pv <> ''
  group by periodo order by periodo;
$$;

-- Despachos por origen (conteo por pedido; kilos/flete por envío).
create or replace function rpc_dreales_por_origen(
  p_canal text default 'DIRECTA RETAIL', p_desde date default null, p_hasta date default null, p_ciudad text default null
) returns table (origen text, tipo_origen text, ciudad_bodega text, num_despachos numeric, kilos numeric, tarifa numeric)
language sql stable as $$
  with cnt as (
    select origen,
           max(tipo_origen)                   as tipo_origen,
           max(ciudad_bodega)                 as ciudad_bodega,
           (count(distinct base_pv))::numeric as num_despachos
    from despachos_detalle
    where (p_canal is null or p_canal='' or canal=p_canal)
      and (p_desde is null or periodo>=p_desde) and (p_hasta is null or periodo<=p_hasta)
      and (p_ciudad is null or ciudad_bodega=p_ciudad)
      and base_pv is not null and base_pv <> ''
    group by origen
  ),
  kt as (
    select origen, sum(kilos)::numeric as kilos, sum(tarifa)::numeric as tarifa
    from despachos_reales
    where (p_canal is null or p_canal='' or canal=p_canal)
      and (p_desde is null or periodo>=p_desde) and (p_hasta is null or periodo<=p_hasta)
      and (p_ciudad is null or ciudad_bodega=p_ciudad)
    group by origen
  )
  select c.origen, c.tipo_origen, c.ciudad_bodega, c.num_despachos,
         coalesce(k.kilos,0), coalesce(k.tarifa,0)
  from cnt c left join kt k on k.origen = c.origen
  order by c.num_despachos desc;
$$;

-- Despachos por ciudad (Zonas) — conteo por pedido único.
create or replace function rpc_dreales_por_ciudad(
  p_canal text default 'DIRECTA RETAIL', p_desde date default null, p_hasta date default null, p_ciudad text default null
) returns table (ciudad_entrega text, desp_externa numeric, desp_ibague numeric, total numeric, pct_externa numeric)
language sql stable as $$
  with base as (
    select coalesce(nullif(ciudad_entrega,''),'(sin ciudad)') as ciudad_entrega,
      (count(distinct base_pv) filter (where tipo_origen='ext'))::numeric       as desp_externa,
      (count(distinct base_pv) filter (where tipo_origen='principal'))::numeric as desp_ibague,
      (count(distinct base_pv))::numeric                                        as total
    from despachos_detalle
    where (p_canal is null or p_canal='' or canal=p_canal)
      and (p_desde is null or periodo>=p_desde) and (p_hasta is null or periodo<=p_hasta)
      and (p_ciudad is null or ciudad_bodega=p_ciudad or tipo_origen='principal')
      and base_pv is not null and base_pv <> ''
    group by coalesce(nullif(ciudad_entrega,''),'(sin ciudad)')
  )
  select ciudad_entrega, desp_externa, desp_ibague, total,
         round(desp_externa/nullif(total,0)*100,1)
  from base order by total desc;
$$;

-- =============================================================================
--  FIN
-- =============================================================================
