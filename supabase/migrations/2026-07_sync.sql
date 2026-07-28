-- =============================================================================
--  MIGRACIÓN — Registro de sincronización de inventario desde Google Drive.
--  Ejecuta en el SQL Editor de Supabase. Idempotente.
-- =============================================================================

create table if not exists sync_log (
  id             bigserial primary key,
  fuente         text,            -- 'drive'
  archivo        text,
  fecha_snapshot date,
  filas          int default 0,
  exito          boolean default false,
  error          text,
  created_at     timestamptz default now()
);

alter table sync_log enable row level security;
drop policy if exists p_synclog_read on sync_log;
create policy p_synclog_read on sync_log for select using (auth.role() = 'authenticated');
-- La escritura la hace el servidor con la service role key (salta RLS).
