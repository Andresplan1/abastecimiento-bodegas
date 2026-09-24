-- =============================================================================
--  MIGRACIÓN 2 de 2 — Flujo de aprobación y traslado a bodegas externas.
--  Ejecuta DESPUÉS de 2026-09_estados_flujo.sql. Idempotente.
--
--  Agrega:
--    · asignaciones.cantidad_aprobada  (lo que el jefe aprueba, puede ser parcial)
--    · asignaciones.tipo               (por si faltara; abastecer | devolver)
--    · tabla pedidos_traslado          (encabezado por pedido: token, TRN, PDF,
--                                       prueba de entrega, tiempos, motivo, etc.)
--    · bucket de Storage "soportes"    (para el PDF del traslado)
--    · RLS de todo lo anterior
-- =============================================================================

-- --- Cantidad aprobada por línea (parcial). NULL = aún sin aprobar. ----------
alter table asignaciones add column if not exists cantidad_aprobada numeric;
alter table asignaciones add column if not exists tipo text default 'abastecer';

-- --- Datos del jefe de bodega (externo). Se le envía el correo de aprobación. -
alter table bodegas add column if not exists jefe_email  text;
alter table bodegas add column if not exists jefe_nombre text;

-- --- Encabezado del pedido (una fila por periodo + bodega + tipo) -------------
create table if not exists pedidos_traslado (
  id                  bigserial primary key,
  periodo             date not null,
  bodega_id           bigint references bodegas(id) on delete cascade,
  tipo                text not null default 'abastecer',
  token               uuid not null default gen_random_uuid(),
  operador            text,                 -- copia del operador de la bodega
  requiere_aprobacion boolean default true, -- Equitel = true, OL&T = false
  estado              text,                 -- espejo informativo del estado
  jefe_email          text,
  aprobado_total      boolean,
  motivo_rechazo      text,
  resuelto_por        text,                 -- correo/nombre del jefe que respondió
  resuelto_at         timestamptz,
  trn                 text,                 -- número de traslado del PDF
  traslado_pdf_url    text,                 -- PDF del traslado (Storage)
  prueba_entrega_url  text,                 -- link de la columna "Prueba de Entrega"
  aprobado_at         timestamptz,
  traslado_cargado_at timestamptz,
  despachado_at       timestamptz,
  entregado_at        timestamptz,
  liberado_at         timestamptz,
  creado_por          uuid,
  created_at          timestamptz default now(),
  updated_at          timestamptz default now(),
  unique (periodo, bodega_id, tipo)
);
create unique index if not exists idx_pt_token on pedidos_traslado(token);
create index if not exists idx_pt_bodega on pedidos_traslado(bodega_id);
create index if not exists idx_pt_estado on pedidos_traslado(estado);
create index if not exists idx_pt_trn on pedidos_traslado(trn);

drop trigger if exists trg_pt_touch on pedidos_traslado;
create trigger trg_pt_touch before update on pedidos_traslado
  for each row execute function touch_updated_at();

-- --- RLS del encabezado -------------------------------------------------------
alter table pedidos_traslado enable row level security;

drop policy if exists p_pt_read on pedidos_traslado;
create policy p_pt_read on pedidos_traslado for select
  using (auth.role() = 'authenticated');

drop policy if exists p_pt_write on pedidos_traslado;
create policy p_pt_write on pedidos_traslado for all
  using (auth_rol() in ('planeacion','logistica','jefe_bodega','admin'))
  with check (auth_rol() in ('planeacion','logistica','jefe_bodega','admin'));

-- --- Storage: bucket para el PDF del traslado --------------------------------
insert into storage.buckets (id, name, public)
values ('soportes', 'soportes', true)
on conflict (id) do nothing;

-- Lectura pública (links del correo / Sheet); subida solo autenticados.
drop policy if exists p_soportes_read on storage.objects;
create policy p_soportes_read on storage.objects for select
  using (bucket_id = 'soportes');

drop policy if exists p_soportes_insert on storage.objects;
create policy p_soportes_insert on storage.objects for insert
  with check (bucket_id = 'soportes' and auth.role() = 'authenticated');

drop policy if exists p_soportes_update on storage.objects;
create policy p_soportes_update on storage.objects for update
  using (bucket_id = 'soportes' and auth.role() = 'authenticated');

-- =============================================================================
--  FIN
-- =============================================================================
