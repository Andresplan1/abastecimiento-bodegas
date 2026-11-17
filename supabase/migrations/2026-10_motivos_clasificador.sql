-- =============================================================================
--  CLASIFICADOR — Motivos de despacho desde Ibagué (en vez de la bodega externa).
--  Ejecuta DESPUÉS de 2026-10_motivos_ibague.sql y de poblar despacho_lineas
--  (sincronizar ventas). Idempotente.
--
--  Clasifica cada REMISIÓN entregada en una ciudad con bodega externa asignada
--  que salió (total o parcial) desde Ibagué:
--    Motivo 3 — el cliente está en clientes_exclusivos.
--    Motivo 1 — algún producto que salió de Ibagué NO está en el catálogo de la
--               bodega externa (no lo maneja) -> tuvo que consolidarse.
--    Motivo 2 — la externa sí maneja todos esos productos -> era evitable.
--
--  (v1 usa el catálogo por bodega. El refinamiento por stock exacto del día se
--   agrega después, cuando esté cargado el inventario histórico.)
-- =============================================================================

create or replace function rpc_motivos_ibague(
  p_desde date default null,
  p_hasta date default null,
  p_solo_retail boolean default false
)
returns table (
  pv text, fecha date, cliente text, nit text, ciudad text, bodega_externa text,
  motivo int, motivo_txt text,
  lineas bigint, unidades numeric, unidades_retail numeric,
  productos_ibague bigint, productos_faltantes bigint
)
language sql stable as $$
  with ciu as (  -- una bodega externa por ciudad (la asignada en el reparto)
    select distinct on (ciudad_norm) ciudad_norm, bodega_id
    from bodega_ciudades order by ciudad_norm, bodega_id
  ),
  lin as (
    select dl.pv, dl.fecha, dl.cliente, dl.nit, dl.ciudad, dl.articulo,
           dl.cantidad, dl.es_retail, dl.es_ibague, c.bodega_id as ext_bodega
    from despacho_lineas dl
    join ciu c on c.ciudad_norm = dl.ciudad_norm
    where (p_desde is null or dl.fecha >= p_desde)
      and (p_hasta is null or dl.fecha <= p_hasta)
      and (not p_solo_retail or dl.es_retail)
  ),
  porpv as (
    select pv,
      max(fecha) as fecha, max(cliente) as cliente, max(nit) as nit,
      max(ciudad) as ciudad, max(ext_bodega) as ext_bodega,
      count(*) as lineas,
      sum(cantidad) as unidades,
      coalesce(sum(cantidad) filter (where es_retail), 0) as unidades_retail,
      bool_or(es_ibague) as tiene_ibague,
      count(*) filter (where es_ibague) as productos_ibague,
      count(*) filter (where es_ibague and not exists (
        select 1 from bodega_catalogo bc
        where bc.bodega_id = lin.ext_bodega and bc.articulo = lin.articulo and bc.activo
      )) as productos_faltantes
    from lin
    group by pv
  ),
  clasif as (
    select p.*, b.nombre as bodega_externa,
      case
        when exists (select 1 from clientes_exclusivos ce where ce.activo and ce.nit = p.nit) then 3
        when p.productos_faltantes > 0 then 1
        else 2
      end as motivo
    from porpv p
    left join bodegas b on b.id = p.ext_bodega
    where p.tiene_ibague
  )
  select pv, fecha, cliente, nit, ciudad, bodega_externa, motivo,
    case motivo
      when 1 then 'Faltaba producto en la bodega externa'
      when 2 then 'La externa tenía todo, pero salió de Ibagué (evitable)'
      when 3 then 'Cliente exclusivo (consolidado desde Ibagué)'
    end as motivo_txt,
    lineas, unidades, unidades_retail, productos_ibague, productos_faltantes
  from clasif
  order by motivo, unidades desc;
$$;

-- Resumen por motivo (para los KPIs del reporte).
create or replace function rpc_motivos_ibague_resumen(
  p_desde date default null,
  p_hasta date default null,
  p_solo_retail boolean default false
)
returns table (motivo int, motivo_txt text, remisiones bigint, unidades numeric)
language sql stable as $$
  select motivo, motivo_txt, count(*)::bigint as remisiones, sum(unidades)::numeric as unidades
  from rpc_motivos_ibague(p_desde, p_hasta, p_solo_retail)
  group by motivo, motivo_txt
  order by motivo;
$$;

-- =============================================================================
--  FIN
-- =============================================================================
