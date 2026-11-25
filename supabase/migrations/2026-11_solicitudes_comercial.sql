-- =============================================================================
--  MIGRACIÓN — Solicitudes del comercial.
--  El comercial pide productos puntuales (por una negociación específica),
--  con cantidad y la bodega/zona a la que deben llegar. Planeación recibe la
--  alerta y los incluye en el abastecimiento de esa bodega.
--  Ejecuta en el SQL Editor. Idempotente.
-- =============================================================================

create table if not exists solicitudes_comercial (
  id              bigserial primary key,
  creado_por      uuid references profiles(id),
  bodega_id       bigint references bodegas(id),
  articulo        text not null,
  cantidad        numeric not null default 0,
  motivo          text,                         -- la negociación/razón puntual
  periodo         date,                         -- mes deseado (opcional)
  estado          text not null default 'pendiente',  -- pendiente | incluida | rechazada
  nota_planeacion text,
  creado_at       timestamptz default now(),
  resuelto_por    uuid,
  resuelto_at     timestamptz
);
create index if not exists idx_sc_estado on solicitudes_comercial(estado);
create index if not exists idx_sc_bodega on solicitudes_comercial(bodega_id);
create index if not exists idx_sc_creador on solicitudes_comercial(creado_por);

alter table solicitudes_comercial enable row level security;

-- Lectura: el comercial ve las suyas; planeación/logística/admin ven todas.
drop policy if exists p_sc_read on solicitudes_comercial;
create policy p_sc_read on solicitudes_comercial for select using (
  creado_por = auth.uid() or auth_rol() in ('planeacion', 'logistica', 'admin')
);

-- Crear: el autor crea como él mismo (comercial, planeación o admin).
drop policy if exists p_sc_insert on solicitudes_comercial;
create policy p_sc_insert on solicitudes_comercial for insert with check (
  creado_por = auth.uid() and auth_rol() in ('vendedor', 'planeacion', 'logistica', 'admin')
);

-- Resolver (incluir/rechazar): planeación o admin.
drop policy if exists p_sc_update on solicitudes_comercial;
create policy p_sc_update on solicitudes_comercial for update
  using (auth_rol() in ('planeacion', 'admin'))
  with check (auth_rol() in ('planeacion', 'admin'));

-- Cancelar: el autor borra su propia solicitud mientras siga pendiente; o admin.
drop policy if exists p_sc_delete on solicitudes_comercial;
create policy p_sc_delete on solicitudes_comercial for delete using (
  (creado_por = auth.uid() and estado = 'pendiente') or auth_rol() = 'admin'
);

-- =============================================================================
--  rpc_planeacion_tabla: incluir en la tabla los productos SOLICITADOS por un
--  comercial para esa bodega (aunque no tengan consumo ni inventario), para que
--  planeación pueda incluirlos. Reemplaza la versión de 2026-11_consumo_unificado.
-- =============================================================================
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
    union select articulo from solicitudes_comercial where bodega_id = p_bodega and estado = 'pendiente'
  )
  select b.articulo, pr.descripcion,
    coalesce(isat.cant, 0)::numeric, coalesce(ip.cantidad_disponible, 0)::numeric,
    coalesce(cs.consumo_mes, 0)::numeric, coalesce(pr.galones_por_unidad, 0)::numeric,
    greatest(0, ceil(coalesce(cs.consumo_mes, 0)) - coalesce(isat.cant, 0))::numeric as sugerido
  from base b
  left join productos pr on pr.articulo = b.articulo
  left join inv_sat isat on isat.articulo = b.articulo
  left join inventario_principal ip on ip.articulo = b.articulo
  left join consumo cs on cs.articulo = b.articulo
  order by coalesce(cs.consumo_mes, 0) desc, b.articulo;
$$;

notify pgrst, 'reload schema';

-- =============================================================================
--  FIN
-- =============================================================================
