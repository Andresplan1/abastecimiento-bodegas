-- =============================================================================
--  MIGRACIÓN — Contactos informados (copia de correos de despacho).
--  Lista flexible de personas que reciben información de los envíos, sin
--  necesidad de tener usuario en el aplicativo. Se administra en "Bodegas y jefes".
--  Ejecuta en el SQL Editor. Idempotente.
-- =============================================================================

create table if not exists contactos_info (
  id         bigserial primary key,
  nombre     text,
  email      text not null,
  cargo      text,                         -- etiqueta libre: "Comercial", "Líder logística", etc.
  ambito     text not null default 'todas',-- 'todas' | 'equitel' | 'olt' | 'bodega'
  bodega_id  bigint references bodegas(id) on delete cascade,  -- solo si ambito='bodega'
  activo     boolean default true,
  created_at timestamptz default now()
);
create index if not exists idx_contactos_ambito on contactos_info(ambito);
create index if not exists idx_contactos_bodega on contactos_info(bodega_id);

alter table contactos_info enable row level security;

drop policy if exists p_contactos_read on contactos_info;
create policy p_contactos_read on contactos_info for select
  using (auth.role() = 'authenticated');

drop policy if exists p_contactos_write on contactos_info;
create policy p_contactos_write on contactos_info for all
  using (auth_rol() = 'admin') with check (auth_rol() = 'admin');

-- =============================================================================
--  FIN
-- =============================================================================
