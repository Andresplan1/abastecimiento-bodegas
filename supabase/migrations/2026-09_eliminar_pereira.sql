-- =============================================================================
--  MIGRACIÓN — Eliminar la bodega "Equitel Pereira" (ya no existe).
--  Quita la bodega y sus datos. Ejecuta en el SQL Editor. Idempotente.
--  (No afecta las ventas a la CIUDAD de Pereira despachadas desde Planta Ibagué,
--   que se identifican por ciudad, no por esta bodega.)
-- =============================================================================

do $$
declare pid bigint;
begin
  select id into pid from bodegas where codigo = 'equitel_pereira';
  if pid is null then
    raise notice 'La bodega equitel_pereira no existe; nada que eliminar.';
    return;
  end if;

  -- Tablas que apuntan a la bodega SIN borrado en cascada: se limpian primero.
  update profiles set bodega_id = null where bodega_id = pid;
  delete from notificaciones      where bodega_id = pid;
  delete from motivos_no_despacho where bodega_id = pid;

  -- El resto se elimina en cascada (asignaciones, inventario, ventas_mensuales,
  -- proyeccion, vendedor_bodegas, pedidos_traslado, contactos_info, despachos…).
  delete from bodegas where id = pid;
  raise notice 'Bodega equitel_pereira eliminada.';
end $$;

-- =============================================================================
--  FIN
-- =============================================================================
