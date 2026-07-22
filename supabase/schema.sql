-- =============================================================================
--  ABASTECIMIENTO DE BODEGAS EXTERNAS — Esquema Supabase (PostgreSQL)
--  Ejecuta este archivo COMPLETO en el SQL Editor de Supabase.
--  Incluye: tablas de datos, perfiles/roles, flujo de abastecimiento,
--  notificaciones, funciones auxiliares y políticas RLS.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 0. Extensiones y tipos
-- ---------------------------------------------------------------------------
create extension if not exists "pgcrypto";

do $$ begin
  create type rol_usuario as enum ('admin','planeacion','logistica','vendedor','jefe_bodega');
exception when duplicate_object then null; end $$;

do $$ begin
  create type estado_asignacion as enum ('borrador','asignado','en_transito','recibido','liberado','cancelado');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- 1. Dimensiones / catálogos
-- ---------------------------------------------------------------------------
create table if not exists bodegas (
  id           bigserial primary key,
  codigo       text unique not null,
  nombre       text not null,
  ciudad       text,
  operador     text,
  tipo_origen  text,                 -- 'Planta Ibagué' | 'Bodega Externa'
  es_externa   boolean default false,
  activo       boolean default true,
  created_at   timestamptz default now()
);

create table if not exists zonas (
  id      bigserial primary key,
  nombre  text unique not null
);

create table if not exists productos (
  articulo        text primary key,
  descripcion     text,
  linea           text,
  grupo           text,
  familia         text,
  unidad_negocio  text
);

-- ---------------------------------------------------------------------------
-- 2. Hechos: ventas mensuales, inventario, proyección
-- ---------------------------------------------------------------------------
create table if not exists ventas_mensuales (
  id             bigserial primary key,
  periodo        date not null,                 -- primer día del mes
  bodega_id      bigint references bodegas(id) on delete cascade,
  articulo       text references productos(articulo) on delete cascade,
  ciudad_entrega text,
  zona           text,
  departamento   text,
  cantidad       numeric default 0,
  galones        numeric default 0,
  venta_neta     numeric default 0
);
create index if not exists idx_vm_periodo   on ventas_mensuales(periodo);
create index if not exists idx_vm_bodega    on ventas_mensuales(bodega_id);
create index if not exists idx_vm_articulo  on ventas_mensuales(articulo);
create index if not exists idx_vm_ciudad    on ventas_mensuales(ciudad_entrega);

create table if not exists inventario (
  id                   bigserial primary key,
  fecha_snapshot       date not null,
  bodega_id            bigint references bodegas(id) on delete cascade,
  articulo             text references productos(articulo) on delete cascade,
  cantidad_inventario  numeric default 0,
  cantidad_disponible  numeric default 0,
  galones              numeric default 0,
  costo_total          numeric default 0,
  actualizado_por      uuid,
  updated_at           timestamptz default now(),
  unique (fecha_snapshot, bodega_id, articulo)
);
create index if not exists idx_inv_bodega on inventario(bodega_id);
create index if not exists idx_inv_fecha  on inventario(fecha_snapshot);

-- Proyección base del modelo (valores sugeridos por planeación)
create table if not exists proyeccion (
  id                  bigserial primary key,
  bodega_id           bigint references bodegas(id) on delete cascade,
  articulo            text references productos(articulo) on delete cascade,
  abc                 text,
  meses_con_demanda   numeric,
  demanda_total_und   numeric,
  prom_mensual        numeric,
  prom_ult_3m         numeric,
  desvest             numeric,
  max_mensual         numeric,
  inventario_actual   numeric,
  stock_seguridad     numeric,
  punto_reorden       numeric,
  sugerido_abastecer  numeric,
  unique (bodega_id, articulo)
);

-- ---------------------------------------------------------------------------
-- 3. Usuarios / perfiles / roles
-- ---------------------------------------------------------------------------
create table if not exists profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text,
  nombre      text,
  rol         rol_usuario default 'vendedor',
  zona        text,                                   -- para vendedores (informativo)
  bodega_id   bigint references bodegas(id),          -- para jefes de bodega
  activo      boolean default true,
  created_at  timestamptz default now()
);

-- Vendedores <-> bodegas que cubren (base de la notificación por zona)
create table if not exists vendedor_bodegas (
  profile_id uuid references profiles(id) on delete cascade,
  bodega_id  bigint references bodegas(id) on delete cascade,
  primary key (profile_id, bodega_id)
);

-- ---------------------------------------------------------------------------
-- 4. Flujo de abastecimiento (una línea por periodo+bodega+artículo)
-- ---------------------------------------------------------------------------
create table if not exists asignaciones (
  id                   bigserial primary key,
  periodo              date not null,               -- mes objetivo del abastecimiento
  bodega_id            bigint references bodegas(id) on delete cascade,
  articulo             text references productos(articulo) on delete cascade,
  cantidad_sugerida    numeric default 0,
  cantidad_asignada    numeric default 0,           -- lo que planeación decide enviar
  cantidad_recibida    numeric,                     -- lo que confirma el jefe de bodega
  estado               estado_asignacion default 'borrador',
  notas                text,
  creado_por           uuid references profiles(id),
  asignado_at          timestamptz,                 -- planeación -> logística
  despachado_at        timestamptz,                 -- logística
  recibido_at          timestamptz,                 -- jefe de bodega
  liberado_at          timestamptz,
  updated_at           timestamptz default now(),
  created_at           timestamptz default now(),
  unique (periodo, bodega_id, articulo)
);
create index if not exists idx_asig_bodega on asignaciones(bodega_id);
create index if not exists idx_asig_estado on asignaciones(estado);
create index if not exists idx_asig_periodo on asignaciones(periodo);

-- ---------------------------------------------------------------------------
-- 5. Registro de notificaciones enviadas
-- ---------------------------------------------------------------------------
create table if not exists notificaciones (
  id            bigserial primary key,
  tipo          text not null,             -- 'asignado' | 'despachado' | 'liberado' ...
  periodo       date,
  bodega_id     bigint references bodegas(id),
  destinatarios text[],                     -- correos
  asunto        text,
  cuerpo        text,
  exito         boolean default false,
  error         text,
  creado_por    uuid,
  created_at    timestamptz default now()
);

-- ---------------------------------------------------------------------------
-- 6. Funciones auxiliares
-- ---------------------------------------------------------------------------
create or replace function auth_rol() returns rol_usuario
language sql stable security definer set search_path = public as $$
  select rol from profiles where id = auth.uid();
$$;

create or replace function es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select rol = 'admin' from profiles where id = auth.uid()), false);
$$;

-- Crea el perfil automáticamente cuando se registra un usuario en auth.users.
-- El PRIMER usuario registrado queda como admin; el resto como vendedor (pendiente de rol).
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  n_users int;
begin
  select count(*) into n_users from public.profiles;
  insert into public.profiles (id, email, nombre, rol)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'nombre', split_part(new.email,'@',1)),
    case when n_users = 0 then 'admin'::rol_usuario else 'vendedor'::rol_usuario end
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

create or replace function touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists trg_asig_touch on asignaciones;
create trigger trg_asig_touch before update on asignaciones
  for each row execute function touch_updated_at();

-- ---------------------------------------------------------------------------
-- 7. Vista: días de inventario   ( inventario / despacho_mensual_prom ) * 30
--    despacho mensual promedio = promedio de ventas (galones/unid) últimos 12 meses
-- ---------------------------------------------------------------------------
create or replace view v_dias_inventario as
with prom as (
  select bodega_id, articulo,
         sum(cantidad) / nullif(count(distinct periodo),0) as prom_mensual_und,
         sum(galones)  / nullif(count(distinct periodo),0) as prom_mensual_gal
  from ventas_mensuales
  where periodo >= (current_date - interval '12 months')
  group by bodega_id, articulo
)
select
  i.bodega_id,
  b.nombre                     as bodega,
  b.es_externa,
  i.articulo,
  p.descripcion,
  i.cantidad_inventario,
  i.galones                    as galones_inventario,
  coalesce(pr.prom_mensual_und,0) as consumo_mensual_und,
  coalesce(pr.prom_mensual_gal,0) as consumo_mensual_gal,
  case when coalesce(pr.prom_mensual_und,0) > 0
       then round((i.cantidad_inventario / pr.prom_mensual_und) * 30, 1)
       else null end           as dias_inventario
from inventario i
join bodegas b   on b.id = i.bodega_id
left join productos p on p.articulo = i.articulo
left join prom pr on pr.bodega_id = i.bodega_id and pr.articulo = i.articulo
where i.fecha_snapshot = (select max(fecha_snapshot) from inventario);

-- ---------------------------------------------------------------------------
-- 8. RLS (Row Level Security)
-- ---------------------------------------------------------------------------
alter table profiles          enable row level security;
alter table bodegas           enable row level security;
alter table zonas             enable row level security;
alter table productos         enable row level security;
alter table ventas_mensuales  enable row level security;
alter table inventario        enable row level security;
alter table proyeccion        enable row level security;
alter table asignaciones      enable row level security;
alter table notificaciones    enable row level security;
alter table vendedor_bodegas  enable row level security;

-- profiles
drop policy if exists p_profiles_self_read on profiles;
create policy p_profiles_self_read on profiles for select
  using (id = auth.uid() or es_admin());
drop policy if exists p_profiles_self_upd on profiles;
create policy p_profiles_self_upd on profiles for update
  using (id = auth.uid() or es_admin());
drop policy if exists p_profiles_admin_all on profiles;
create policy p_profiles_admin_all on profiles for all
  using (es_admin()) with check (es_admin());

-- catálogos y hechos: lectura para autenticados
do $$
declare t text;
begin
  foreach t in array array['bodegas','zonas','productos','ventas_mensuales','inventario','proyeccion','asignaciones','notificaciones','vendedor_bodegas']
  loop
    execute format('drop policy if exists p_%1$s_read on %1$s;', t);
    execute format('create policy p_%1$s_read on %1$s for select using (auth.role() = ''authenticated'');', t);
  end loop;
end $$;

-- escritura sobre catálogos/hechos: planeación o admin
do $$
declare t text;
begin
  foreach t in array array['bodegas','zonas','productos','ventas_mensuales','inventario','proyeccion']
  loop
    execute format('drop policy if exists p_%1$s_write on %1$s;', t);
    execute format($f$create policy p_%1$s_write on %1$s for all
      using (auth_rol() in ('planeacion','admin'))
      with check (auth_rol() in ('planeacion','admin'));$f$, t);
  end loop;
end $$;

-- asignaciones: planeación/admin crean y editan; logística y jefes actualizan estado.
drop policy if exists p_asig_write on asignaciones;
create policy p_asig_write on asignaciones for all
  using (auth_rol() in ('planeacion','logistica','jefe_bodega','admin'))
  with check (auth_rol() in ('planeacion','logistica','jefe_bodega','admin'));

-- notificaciones: cualquiera autenticado puede insertar su registro; lectura autenticados
drop policy if exists p_notif_insert on notificaciones;
create policy p_notif_insert on notificaciones for insert
  with check (auth.role() = 'authenticated');

-- vendedor_bodegas: admin gestiona; vendedor ve las suyas
drop policy if exists p_vb_admin on vendedor_bodegas;
create policy p_vb_admin on vendedor_bodegas for all
  using (es_admin()) with check (es_admin());

-- =============================================================================
--  FIN DEL ESQUEMA
-- =============================================================================
