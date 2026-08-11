-- =============================================================================
--  MIGRACIÓN — Motivos de no despacho desde bodega externa (registro manual).
--  Ejecuta en el SQL Editor. Idempotente.
-- =============================================================================

create table if not exists motivos_no_despacho (
  id             bigserial primary key,
  fecha          date not null default current_date,
  bodega_id      bigint references bodegas(id),
  ciudad_entrega text,                 -- zona/ciudad requerida
  cliente        text,
  motivo         text not null,        -- categoría del motivo
  detalle        text,                 -- descripción libre
  kilos          numeric,              -- impacto aproximado (opcional)
  registrado_por uuid,
  created_at     timestamptz default now()
);
create index if not exists idx_mnd_fecha on motivos_no_despacho(fecha);
create index if not exists idx_mnd_bodega on motivos_no_despacho(bodega_id);
create index if not exists idx_mnd_motivo on motivos_no_despacho(motivo);

alter table motivos_no_despacho enable row level security;

drop policy if exists p_mnd_read on motivos_no_despacho;
create policy p_mnd_read on motivos_no_despacho for select using (auth.role() = 'authenticated');

drop policy if exists p_mnd_insert on motivos_no_despacho;
create policy p_mnd_insert on motivos_no_despacho for insert
  with check (auth_rol() in ('planeacion','logistica','admin'));

drop policy if exists p_mnd_delete on motivos_no_despacho;
create policy p_mnd_delete on motivos_no_despacho for delete
  using (auth_rol() in ('planeacion','admin'));

-- Resumen por motivo (conteo y kilos), filtrable por bodega y rango de fechas.
create or replace function rpc_motivos_resumen(
  p_bodega bigint default null, p_desde date default null, p_hasta date default null
) returns table (motivo text, n numeric, kilos numeric)
language sql stable as $$
  select motivo, count(*)::numeric, coalesce(sum(kilos),0)::numeric
  from motivos_no_despacho
  where (p_bodega is null or bodega_id = p_bodega)
    and (p_desde is null or fecha >= p_desde)
    and (p_hasta is null or fecha <= p_hasta)
  group by motivo order by count(*) desc;
$$;

-- =============================================================================
--  FIN
-- =============================================================================
