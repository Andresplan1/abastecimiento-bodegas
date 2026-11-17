-- =============================================================================
--  CLASIFICADOR v2 — usa el STOCK DEL DÍA del despacho (exacto) y, si no hay
--  foto de inventario de esa fecha, cae al catálogo (aproximado).
--  Reemplaza a rpc_motivos_ibague. Ejecuta DESPUÉS de cargar el inventario
--  histórico. Idempotente.
-- =============================================================================

-- Índice para buscar rápido el stock por bodega/artículo en una fecha.
create index if not exists idx_inv_bod_art_fecha on inventario(bodega_id, articulo, fecha_snapshot desc);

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
  flag as (
    -- marca por línea de Ibagué si el producto "faltaba" en la bodega externa:
    --  - con foto de inventario <= fecha: faltó si el stock no alcanza la cantidad
    --  - sin foto de esa fecha: faltó si el SKU no está en el catálogo de la bodega
    select l.pv, l.fecha, l.cliente, l.nit, l.ciudad, l.ext_bodega,
           l.cantidad, l.es_retail, l.es_ibague,
           case
             when not l.es_ibague then false
             when inv.stock is not null then (inv.stock < l.cantidad)
             else not exists (
               select 1 from bodega_catalogo bc
               where bc.bodega_id = l.ext_bodega and bc.articulo = l.articulo and bc.activo
             )
           end as faltante
    from lin l
    left join lateral (
      select i.cantidad_disponible as stock
      from inventario i
      where i.bodega_id = l.ext_bodega and i.articulo = l.articulo
        and l.fecha is not null and i.fecha_snapshot <= l.fecha
      order by i.fecha_snapshot desc
      limit 1
    ) inv on true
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
      count(*) filter (where faltante) as productos_faltantes
    from flag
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

-- =============================================================================
--  FIN — rpc_motivos_ibague_resumen no cambia (sigue usando esta función).
-- =============================================================================
