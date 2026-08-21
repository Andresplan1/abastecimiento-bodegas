-- =============================================================================
--  MIGRACIÓN — Cruce de pedidos (PV) vs despachos + despachos por ciudad.
--  Ejecuta en el SQL Editor. Idempotente. Luego corre `npm run import-seed`.
-- =============================================================================

-- Pedidos (PV) que SÍ están en el reporte de ventas (clave: base_pv sin revisión).
create table if not exists ventas_pv (
  base_pv    text primary key,
  pv         text,
  fecha      date,
  cliente    text,
  nit        text,
  bodega     text,
  zona       text,
  ciudad     text,
  unidad     text,
  created_at timestamptz default now()
);
alter table ventas_pv enable row level security;
drop policy if exists p_vpv_read on ventas_pv;
create policy p_vpv_read on ventas_pv for select using (auth.role() = 'authenticated');
drop policy if exists p_vpv_write on ventas_pv;
create policy p_vpv_write on ventas_pv for all
  using (auth_rol() in ('planeacion','logistica','admin')) with check (auth_rol() in ('planeacion','logistica','admin'));

-- Detalle de despachos (una fila por envío) con su PV, para el cruce.
create table if not exists despachos_detalle (
  id             bigserial primary key,
  fecha          date,
  periodo        date,
  remision       text,
  base_pv        text,
  factura        text,
  origen         text,
  tipo_origen    text,
  ciudad_bodega  text,
  canal          text,
  ciudad_entrega text,
  cliente        text
);
-- Columnas de respaldo para el cruce: si el PV no aparece en REMISION,
-- se busca también en FACTURA (col D), REMISION2 (col T) y AUDI1 (col X).
alter table despachos_detalle add column if not exists remision2      text;
alter table despachos_detalle add column if not exists audi1          text;
alter table despachos_detalle add column if not exists base_factura   text;
alter table despachos_detalle add column if not exists base_remision2 text;
alter table despachos_detalle add column if not exists base_audi1     text;
create index if not exists idx_dd_basepv on despachos_detalle(base_pv);
create index if not exists idx_dd_bfactura on despachos_detalle(base_factura);
create index if not exists idx_dd_brem2 on despachos_detalle(base_remision2);
create index if not exists idx_dd_baudi1 on despachos_detalle(base_audi1);
alter table despachos_detalle enable row level security;
drop policy if exists p_dd_read on despachos_detalle;
create policy p_dd_read on despachos_detalle for select using (auth.role() = 'authenticated');

-- Resolución de logística para los pedidos que no cruzan.
create table if not exists cruce_resolucion (
  base_pv     text primary key,
  destino     text,               -- ciudad o zona a donde se despachó
  soporte_url text,               -- enlace al soporte (Drive) del pedido
  estado      text default 'pendiente',   -- pendiente | revisado
  nota        text,
  resuelto_por uuid,
  updated_at  timestamptz default now()
);
alter table cruce_resolucion enable row level security;
drop policy if exists p_cr_read on cruce_resolucion;
create policy p_cr_read on cruce_resolucion for select using (auth.role() = 'authenticated');
drop policy if exists p_cr_write on cruce_resolucion;
create policy p_cr_write on cruce_resolucion for all
  using (auth_rol() in ('logistica','admin')) with check (auth_rol() in ('logistica','admin'));

-- Despachos cuyo PV NO está en el reporte de ventas (con su resolución si existe).
create or replace function rpc_despachos_sin_cruce(p_estado text default null)
returns table (
  base_pv text, remision text, fecha date, origen text, ciudad_bodega text,
  ciudad_entrega text, cliente text, canal text,
  destino text, soporte_url text, estado text, nota text
) language sql stable as $$
  with sc as (
    select distinct on (d.base_pv)
      d.base_pv, d.remision, d.fecha, d.origen, d.ciudad_bodega, d.ciudad_entrega, d.cliente, d.canal
    from despachos_detalle d
    where d.base_pv is not null and d.base_pv <> ''
      -- No cruza si el PV no aparece en NINGUNA de las claves posibles:
      -- REMISION (base_pv), FACTURA, REMISION2 o AUDI1.
      and not exists (
        select 1 from ventas_pv v
        where v.base_pv = d.base_pv
           or v.base_pv = d.base_factura
           or v.base_pv = d.base_remision2
           or v.base_pv = d.base_audi1
      )
    order by d.base_pv, d.fecha desc
  )
  select sc.base_pv, sc.remision, sc.fecha, sc.origen, sc.ciudad_bodega, sc.ciudad_entrega, sc.cliente, sc.canal,
         r.destino, r.soporte_url, coalesce(r.estado,'pendiente'), r.nota
  from sc left join cruce_resolucion r on r.base_pv = sc.base_pv
  where (p_estado is null or coalesce(r.estado,'pendiente') = p_estado)
  order by sc.fecha desc;
$$;

-- Despachos reales por ciudad (externa vs Ibagué) para la pestaña Zonas.
create or replace function rpc_dreales_por_ciudad(
  p_canal text default 'DIRECTA RETAIL', p_desde date default null, p_hasta date default null, p_ciudad text default null
) returns table (ciudad_entrega text, desp_externa numeric, desp_ibague numeric, total numeric, pct_externa numeric)
language sql stable as $$
  select coalesce(nullif(ciudad_entrega,''),'(sin ciudad)'),
    coalesce(sum(num_despachos) filter (where tipo_origen='ext'),0)::numeric,
    coalesce(sum(num_despachos) filter (where tipo_origen='principal'),0)::numeric,
    coalesce(sum(num_despachos),0)::numeric,
    round(coalesce(sum(num_despachos) filter (where tipo_origen='ext'),0)/nullif(sum(num_despachos),0)*100,1)
  from despachos_reales
  where (p_canal is null or p_canal='' or canal=p_canal)
    and (p_desde is null or periodo>=p_desde) and (p_hasta is null or periodo<=p_hasta)
    and (p_ciudad is null or ciudad_bodega=p_ciudad or tipo_origen='principal')
  group by ciudad_entrega order by coalesce(sum(num_despachos),0) desc;
$$;

-- =============================================================================
--  FIN
-- =============================================================================
