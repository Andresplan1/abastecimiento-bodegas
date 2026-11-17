-- =============================================================================
--  SEED — Reparto HÍBRIDO por despacho real (cada ciudad en UNA sola bodega).
--    OL&T Bogotá = centro/oriente/sur ; OL&T Cali = Valle/Cauca/Nariño ;
--    Equitel Barranquilla = Costa ; Equitel Medellín = Antioquia/eje.
--  Vacía Equitel Cali y Equitel Bogotá (su zona quedó en OL&T). Ejecuta DESPUÉS
--  de 2026-09_ciudades_entrega.sql.
-- =============================================================================

-- Vaciar las bodegas cuya zona se pliega en OL&T (para que no queden ciudades viejas).
delete from bodega_ciudades where bodega_id in (
  select id from bodegas where es_externa=true and (
    upper(nombre) like '%EQUITEL%CALI%' or upper(nombre) like '%EQUITEL%BOGOT%'));

-- OL&T Bogotá
with b as (select id from bodegas where es_externa=true and upper(nombre) like '%OL%T%BOGOT%' order by id limit 1)
delete from bodega_ciudades where bodega_id=(select id from b);

with b as (select id from bodegas where es_externa=true and upper(nombre) like '%OL%T%BOGOT%' order by id limit 1)
insert into bodega_ciudades (bodega_id, ciudad, ciudad_norm)
select (select id from b), v.ciudad, v.ciudad_norm
from (values
  ('ALBAN','ALBAN'),
  ('BARRANCABERMEJA','BARRANCABERMEJA'),
  ('BOGOTA','BOGOTA'),
  ('CAJICA','CAJICA'),
  ('CAREPA','CAREPA'),
  ('CHIA','CHIA'),
  ('CHOACHI','CHOACHI'),
  ('CHOCONTA','CHOCONTA'),
  ('COGUA','COGUA'),
  ('COTA','COTA'),
  ('DOIMA','DOIMA'),
  ('DUITAMA','DUITAMA'),
  ('EL ROSAL','EL ROSAL'),
  ('ESPINAL','ESPINAL'),
  ('FACATATIVA','FACATATIVA'),
  ('FUNZA','FUNZA'),
  ('FUSAGASUGA','FUSAGASUGA'),
  ('GACHANCIPA','GACHANCIPA'),
  ('GIRARDOT','GIRARDOT'),
  ('GIRON','GIRON'),
  ('IBAGUE','IBAGUE'),
  ('LA CALERA','LA CALERA'),
  ('LA VEGA','LA VEGA'),
  ('MADRID','MADRID'),
  ('MOSQUERA','MOSQUERA'),
  ('SALDANA','SALDANA'),
  ('SAMACA','SAMACA'),
  ('SANTA ROSA DE VITERBO','SANTA ROSA DE VITERBO'),
  ('SOACHA','SOACHA'),
  ('SOGAMOSO','SOGAMOSO'),
  ('TENJO','TENJO'),
  ('TOCANCIPA','TOCANCIPA'),
  ('TUNJA','TUNJA'),
  ('TUTA','TUTA'),
  ('UBATE','UBATE'),
  ('UNE','UNE'),
  ('VALLEDUPAR','VALLEDUPAR'),
  ('VELEZ','VELEZ'),
  ('VENTAQUEMADA','VENTAQUEMADA'),
  ('VILLAVICENCIO','VILLAVICENCIO'),
  ('ZIPAQUIRA','ZIPAQUIRA')
) as v(ciudad,ciudad_norm)
where (select id from b) is not null
on conflict (bodega_id,ciudad_norm) do nothing;

-- Equitel Medellín
with b as (select id from bodegas where es_externa=true and upper(nombre) like '%EQUITEL%MEDELL%' order by id limit 1)
delete from bodega_ciudades where bodega_id=(select id from b);

with b as (select id from bodegas where es_externa=true and upper(nombre) like '%EQUITEL%MEDELL%' order by id limit 1)
insert into bodega_ciudades (bodega_id, ciudad, ciudad_norm)
select (select id from b), v.ciudad, v.ciudad_norm
from (values
  ('APARTADO','APARTADO'),
  ('BELLO','BELLO'),
  ('CALDAS','CALDAS'),
  ('COPACABANA','COPACABANA'),
  ('GIRARDOTA','GIRARDOTA'),
  ('ITAGUI','ITAGUI'),
  ('LA ESTRELLA','LA ESTRELLA'),
  ('MEDELLIN','MEDELLIN'),
  ('RIONEGRO','RIONEGRO'),
  ('SABANETA','SABANETA')
) as v(ciudad,ciudad_norm)
where (select id from b) is not null
on conflict (bodega_id,ciudad_norm) do nothing;

-- Equitel Barranquilla
with b as (select id from bodegas where es_externa=true and upper(nombre) like '%EQUITEL%BARRANQ%' order by id limit 1)
delete from bodega_ciudades where bodega_id=(select id from b);

with b as (select id from bodegas where es_externa=true and upper(nombre) like '%EQUITEL%BARRANQ%' order by id limit 1)
insert into bodega_ciudades (bodega_id, ciudad, ciudad_norm)
select (select id from b), v.ciudad, v.ciudad_norm
from (values
  ('BARRANQUILLA','BARRANQUILLA'),
  ('BOSCONIA','BOSCONIA'),
  ('CARTAGENA','CARTAGENA'),
  ('CURUMANI','CURUMANI'),
  ('MAICAO','MAICAO'),
  ('MALAMBO','MALAMBO'),
  ('MONTERIA','MONTERIA'),
  ('PASACABALLOS','PASACABALLOS'),
  ('RIOHACHA','RIOHACHA'),
  ('SANTA MARTA','SANTA MARTA'),
  ('SOLEDAD','SOLEDAD'),
  ('TUBARA','TUBARA'),
  ('TURBACO','TURBACO')
) as v(ciudad,ciudad_norm)
where (select id from b) is not null
on conflict (bodega_id,ciudad_norm) do nothing;

-- OL&T Cali
with b as (select id from bodegas where es_externa=true and upper(nombre) like '%OL%T%CALI%' order by id limit 1)
delete from bodega_ciudades where bodega_id=(select id from b);

with b as (select id from bodegas where es_externa=true and upper(nombre) like '%OL%T%CALI%' order by id limit 1)
insert into bodega_ciudades (bodega_id, ciudad, ciudad_norm)
select (select id from b), v.ciudad, v.ciudad_norm
from (values
  ('BUENAVENTURA','BUENAVENTURA'),
  ('BUGA','BUGA'),
  ('CALI','CALI'),
  ('CALOTO','CALOTO'),
  ('CARTAGO','CARTAGO'),
  ('CERRITO','CERRITO'),
  ('DAGUA','DAGUA'),
  ('FLORIDA','FLORIDA'),
  ('GINEBRA','GINEBRA'),
  ('JAMUNDI','JAMUNDI'),
  ('MANIZALES','MANIZALES'),
  ('PALMIRA','PALMIRA'),
  ('POPAYAN','POPAYAN'),
  ('SANTANDER DE QUILICHAO','SANTANDER DE QUILICHAO'),
  ('TULUA','TULUA'),
  ('VILLARICA','VILLARICA'),
  ('YOTOCO','YOTOCO'),
  ('YUMBO','YUMBO')
) as v(ciudad,ciudad_norm)
where (select id from b) is not null
on conflict (bodega_id,ciudad_norm) do nothing;

select bo.nombre, count(*) as ciudades
from bodega_ciudades bc join bodegas bo on bo.id=bc.bodega_id
where bo.es_externa group by bo.nombre order by 2 desc;