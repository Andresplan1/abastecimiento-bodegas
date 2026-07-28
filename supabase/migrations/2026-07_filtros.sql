-- =============================================================================
--  MIGRACIÓN — Filtros (bodega + año/mes) en Zonas, % Salidas y Resumen.
--  Agrega rango de fechas (p_hasta) y filtro por ciudad de bodega. Idempotente.
-- =============================================================================

-- Ciudades atendidas por una bodega (agrega p_hasta).
drop function if exists rpc_ciudades_bodega(bigint, date);
create or replace function rpc_ciudades_bodega(
  p_bodega bigint, p_desde date default null, p_hasta date default null
) returns table (ciudad_entrega text, gal_desde_bodega numeric, gal_desde_ibague numeric, gal_total numeric, pct_desde_bodega numeric)
language sql stable as $$
  with ciudades as (
    select distinct ciudad_entrega from ventas_mensuales
    where bodega_id = p_bodega and unidad_negocio = 'RETAIL'
      and (p_desde is null or periodo >= p_desde) and (p_hasta is null or periodo <= p_hasta)
      and coalesce(ciudad_entrega,'') <> ''
  )
  select c.ciudad_entrega,
    coalesce(sum(v.galones) filter (where v.bodega_id = p_bodega),0)::numeric,
    coalesce(sum(v.galones) filter (where b.codigo = 'planta_ibague'),0)::numeric,
    coalesce(sum(v.galones),0)::numeric,
    round(coalesce(sum(v.galones) filter (where v.bodega_id = p_bodega),0) / nullif(sum(v.galones),0) * 100, 1)
  from ciudades c
  join ventas_mensuales v on v.ciudad_entrega = c.ciudad_entrega and v.unidad_negocio = 'RETAIL'
  join bodegas b on b.id = v.bodega_id
  where (p_desde is null or v.periodo >= p_desde) and (p_hasta is null or v.periodo <= p_hasta)
  group by c.ciudad_entrega order by coalesce(sum(v.galones),0) desc;
$$;

-- Cobertura por ciudad (agrega p_hasta).
drop function if exists rpc_cobertura_ciudad(date);
create or replace function rpc_cobertura_ciudad(p_desde date default null, p_hasta date default null)
returns table (ciudad_entrega text, departamento text, gal_ibague numeric, gal_externa numeric,
               gal_total numeric, pct_externa numeric, bodega_externa_principal text)
language sql stable as $$
  with base as (
    select v.ciudad_entrega, max(v.departamento) as departamento,
      coalesce(sum(v.galones) filter (where b.codigo='planta_ibague'),0) as gal_ibague,
      coalesce(sum(v.galones) filter (where b.es_externa),0) as gal_externa,
      coalesce(sum(v.galones),0) as gal_total
    from ventas_mensuales v join bodegas b on b.id=v.bodega_id
    where v.unidad_negocio='RETAIL'
      and (p_desde is null or v.periodo>=p_desde) and (p_hasta is null or v.periodo<=p_hasta)
      and coalesce(v.ciudad_entrega,'')<>''
    group by v.ciudad_entrega
  ),
  prin as (
    select distinct on (v.ciudad_entrega) v.ciudad_entrega, b.nombre as bodega
    from ventas_mensuales v join bodegas b on b.id=v.bodega_id
    where v.unidad_negocio='RETAIL' and b.es_externa
      and (p_desde is null or v.periodo>=p_desde) and (p_hasta is null or v.periodo<=p_hasta)
    group by v.ciudad_entrega, b.nombre
    order by v.ciudad_entrega, sum(v.galones) desc
  )
  select base.ciudad_entrega, base.departamento, base.gal_ibague::numeric, base.gal_externa::numeric,
    base.gal_total::numeric, round(base.gal_externa / nullif(base.gal_total,0) * 100, 1), prin.bodega
  from base left join prin on prin.ciudad_entrega = base.ciudad_entrega
  order by base.gal_total desc;
$$;

-- Tendencia del % externa (agrega p_hasta).
drop function if exists rpc_trend_externa(date);
create or replace function rpc_trend_externa(p_desde date default null, p_hasta date default null)
returns table (periodo date, gal_externa numeric, gal_total numeric, pct_externa numeric)
language sql stable as $$
  select v.periodo,
    coalesce(sum(v.galones) filter (where b.es_externa),0)::numeric,
    coalesce(sum(v.galones),0)::numeric,
    round(coalesce(sum(v.galones) filter (where b.es_externa),0) / nullif(sum(v.galones),0) * 100, 1)
  from ventas_mensuales v join bodegas b on b.id = v.bodega_id
  where v.unidad_negocio = 'RETAIL'
    and (p_desde is null or v.periodo >= p_desde) and (p_hasta is null or v.periodo <= p_hasta)
  group by v.periodo order by v.periodo;
$$;

-- Despachos reales: agregar filtro por ciudad de bodega (p_ciudad).
drop function if exists rpc_dreales_split(text, date, date);
create or replace function rpc_dreales_split(
  p_canal text default 'DIRECTA RETAIL', p_desde date default null, p_hasta date default null, p_ciudad text default null
) returns table (desp_externa numeric, desp_ibague numeric, kilos_externa numeric, kilos_ibague numeric,
                 tarifa_externa numeric, tarifa_ibague numeric)
language sql stable as $$
  select
    coalesce(sum(num_despachos) filter (where tipo_origen='ext'),0)::numeric,
    coalesce(sum(num_despachos) filter (where tipo_origen='principal'),0)::numeric,
    coalesce(sum(kilos) filter (where tipo_origen='ext'),0)::numeric,
    coalesce(sum(kilos) filter (where tipo_origen='principal'),0)::numeric,
    coalesce(sum(tarifa) filter (where tipo_origen='ext'),0)::numeric,
    coalesce(sum(tarifa) filter (where tipo_origen='principal'),0)::numeric
  from despachos_reales
  where (p_canal is null or p_canal='' or canal=p_canal)
    and (p_desde is null or periodo>=p_desde) and (p_hasta is null or periodo<=p_hasta)
    and (p_ciudad is null or ciudad_bodega=p_ciudad or tipo_origen='principal');
$$;

drop function if exists rpc_dreales_mensual(text, date, date);
create or replace function rpc_dreales_mensual(
  p_canal text default 'DIRECTA RETAIL', p_desde date default null, p_hasta date default null, p_ciudad text default null
) returns table (periodo date, desp_externa numeric, desp_ibague numeric)
language sql stable as $$
  select periodo,
    coalesce(sum(num_despachos) filter (where tipo_origen='ext'),0)::numeric,
    coalesce(sum(num_despachos) filter (where tipo_origen='principal'),0)::numeric
  from despachos_reales
  where (p_canal is null or p_canal='' or canal=p_canal)
    and (p_desde is null or periodo>=p_desde) and (p_hasta is null or periodo<=p_hasta)
    and (p_ciudad is null or ciudad_bodega=p_ciudad or tipo_origen='principal')
  group by periodo order by periodo;
$$;

drop function if exists rpc_dreales_por_origen(text, date, date);
create or replace function rpc_dreales_por_origen(
  p_canal text default 'DIRECTA RETAIL', p_desde date default null, p_hasta date default null, p_ciudad text default null
) returns table (origen text, tipo_origen text, ciudad_bodega text, num_despachos numeric, kilos numeric, tarifa numeric)
language sql stable as $$
  select origen, max(tipo_origen), max(ciudad_bodega),
         sum(num_despachos)::numeric, sum(kilos)::numeric, sum(tarifa)::numeric
  from despachos_reales
  where (p_canal is null or p_canal='' or canal=p_canal)
    and (p_desde is null or periodo>=p_desde) and (p_hasta is null or periodo<=p_hasta)
    and (p_ciudad is null or ciudad_bodega=p_ciudad)
  group by origen order by sum(num_despachos) desc;
$$;

-- =============================================================================
--  FIN
-- =============================================================================
