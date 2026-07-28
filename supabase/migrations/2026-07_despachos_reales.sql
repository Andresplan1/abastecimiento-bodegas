-- =============================================================================
--  MIGRACIÓN — Despachos REALES desde la hoja "Seguimiento de Entrega" (Drive).
--  Datos a nivel de envío/remisión: kilos reales, flete (tarifa), canal, origen.
--  Ejecuta en el SQL Editor. Idempotente. Luego corre `npm run import-seed`.
-- =============================================================================

create table if not exists despachos_reales (
  id             bigserial primary key,
  periodo        date not null,
  origen         text,             -- valor crudo de la hoja (PLANTA IBAGUE, CONSIGNACION CALI, ...)
  tipo_origen    text,             -- 'ext' | 'principal' | 'otra'
  ciudad_bodega  text,             -- Ibagué, Bogotá, Cali, Barranquilla, Medellín
  canal          text,             -- DIRECTA RETAIL, INDUSTRIA, DISTRIBUCION, ...
  ciudad_entrega text,
  num_despachos  numeric default 0,
  kilos          numeric default 0,
  tarifa         numeric default 0,   -- flete
  unidades       numeric default 0
);
create index if not exists idx_dr_periodo on despachos_reales(periodo);
create index if not exists idx_dr_canal on despachos_reales(canal);

alter table despachos_reales enable row level security;
drop policy if exists p_dr_read on despachos_reales;
create policy p_dr_read on despachos_reales for select using (auth.role() = 'authenticated');
drop policy if exists p_dr_write on despachos_reales;
create policy p_dr_write on despachos_reales for all
  using (auth_rol() in ('planeacion','admin')) with check (auth_rol() in ('planeacion','admin'));

-- Reparto externa vs Ibagué (despachos, kilos y flete) filtrable por canal y fechas.
create or replace function rpc_dreales_split(
  p_canal text default 'DIRECTA RETAIL', p_desde date default null, p_hasta date default null
) returns table (
  desp_externa numeric, desp_ibague numeric,
  kilos_externa numeric, kilos_ibague numeric,
  tarifa_externa numeric, tarifa_ibague numeric
) language sql stable as $$
  select
    coalesce(sum(num_despachos) filter (where tipo_origen='ext'),0)::numeric,
    coalesce(sum(num_despachos) filter (where tipo_origen='principal'),0)::numeric,
    coalesce(sum(kilos) filter (where tipo_origen='ext'),0)::numeric,
    coalesce(sum(kilos) filter (where tipo_origen='principal'),0)::numeric,
    coalesce(sum(tarifa) filter (where tipo_origen='ext'),0)::numeric,
    coalesce(sum(tarifa) filter (where tipo_origen='principal'),0)::numeric
  from despachos_reales
  where (p_canal is null or p_canal = '' or canal = p_canal)
    and (p_desde is null or periodo >= p_desde)
    and (p_hasta is null or periodo <= p_hasta);
$$;

-- Serie mensual de despachos reales (externa vs Ibagué).
create or replace function rpc_dreales_mensual(
  p_canal text default 'DIRECTA RETAIL', p_desde date default null, p_hasta date default null
) returns table (periodo date, desp_externa numeric, desp_ibague numeric)
language sql stable as $$
  select periodo,
    coalesce(sum(num_despachos) filter (where tipo_origen='ext'),0)::numeric,
    coalesce(sum(num_despachos) filter (where tipo_origen='principal'),0)::numeric
  from despachos_reales
  where (p_canal is null or p_canal = '' or canal = p_canal)
    and (p_desde is null or periodo >= p_desde)
    and (p_hasta is null or periodo <= p_hasta)
  group by periodo order by periodo;
$$;

-- Despachos reales por origen (bodega real de despacho).
create or replace function rpc_dreales_por_origen(
  p_canal text default 'DIRECTA RETAIL', p_desde date default null, p_hasta date default null
) returns table (origen text, tipo_origen text, ciudad_bodega text, num_despachos numeric, kilos numeric, tarifa numeric)
language sql stable as $$
  select origen, max(tipo_origen), max(ciudad_bodega),
         sum(num_despachos)::numeric, sum(kilos)::numeric, sum(tarifa)::numeric
  from despachos_reales
  where (p_canal is null or p_canal = '' or canal = p_canal)
    and (p_desde is null or periodo >= p_desde)
    and (p_hasta is null or periodo <= p_hasta)
  group by origen order by sum(num_despachos) desc;
$$;

-- Canales disponibles (para el filtro).
create or replace function rpc_dreales_canales()
returns table (canal text, num numeric)
language sql stable as $$
  select canal, sum(num_despachos)::numeric from despachos_reales
  where coalesce(canal,'') <> '' group by canal order by 2 desc;
$$;

-- =============================================================================
--  FIN
-- =============================================================================
