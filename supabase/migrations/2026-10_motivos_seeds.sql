-- =============================================================================
--  SEEDS — Motivos de despacho desde Ibagué.
--  Ejecuta DESPUÉS de 2026-10_motivos_ibague.sql. Idempotente.
--    1) Clientes exclusivos de arranque (top por volumen Ibagué -> ciudades
--       con bodega externa). Edítalos luego en el aplicativo.
--    2) Catálogo por bodega: se deriva del inventario histórico (SKUs que cada
--       bodega externa ha tenido en stock). Vuelve a correrlo cuando cargues
--       más historial de inventario para completarlo.
-- =============================================================================

-- 1) Clientes exclusivos (punto de partida).
insert into clientes_exclusivos (nit, nombre) values
  ('900047189','HUSQVARNA COLOMBIA S.A.'),
  ('900410889','INVERSIONES KOMER S.A.S'),
  ('800071617','CUMMINS DE LOS ANDES S.A.'),
  ('900275200','LUBRICAFE S.A.S.'),
  ('901144305','CVS- SERVITECAS S.A.S'),
  ('900696218','UNIVERSAL DE LUBRICANTES Y REPUESTOS S.A.S.'),
  ('811041369','REDLLANTAS S.A'),
  ('890800148','ETEX COLOMBIA S.A.'),
  ('800227924','COMERCIALIZADORA INTERNACIONAL INVERMEC S.A.'),
  ('900979181','OILPARTES S.A.S'),
  ('890928929','POLIKEM S.A.S'),
  ('900573927','SK RENTAL S A S'),
  ('810003972','RAMOS DISTRIBUCIONES S.A.S.'),
  ('900616044','LUBRICARTAGENA S.A.S.'),
  ('901077676','CI LUBEKOIL SAS'),
  ('16361685','CRUZ BORBON IVAN DE JESUS'),
  ('890204118','PROQUIMSA S.A.S.'),
  ('900742658','SAVAKE COLOMBIA S A S'),
  ('802011936','ELUB S.A.S.'),
  ('800139545','LA S.A. SOCIEDAD DE APOYO AERONAUTICO S.A.')
on conflict (nit) do nothing;

-- 2) Catálogo por bodega derivado del inventario histórico (bodegas externas).
insert into bodega_catalogo (bodega_id, articulo)
select distinct i.bodega_id, i.articulo
from inventario i
join bodegas b on b.id = i.bodega_id
where b.es_externa
  and coalesce(i.cantidad_inventario, 0) > 0
  and coalesce(i.articulo, '') <> ''
on conflict (bodega_id, articulo) do nothing;

-- Verificación.
select 'clientes_exclusivos' as tabla, count(*) from clientes_exclusivos
union all
select 'bodega_catalogo (SKUs)', count(*) from bodega_catalogo;
