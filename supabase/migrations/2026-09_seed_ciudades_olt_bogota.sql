-- =============================================================================
--  SEED — Ciudades de entrega de OL&T Bogotá (normalización v2).
--  Ejecuta DESPUÉS de 2026-09_ciudades_entrega.sql. Idempotente.
--  Usa la MISMA normalización nueva del aplicativo (une Bogotá, quita el
--  departamento pegado, corrige typos). Primero limpia las ciudades viejas de
--  OL&T Bogotá para no dejar normalizaciones anteriores (p.ej. GANCHACIPA).
-- =============================================================================

with b as (
  select id from bodegas
  where es_externa = true and upper(nombre) like '%OL%T%BOGOT%'
  order by id limit 1
)
delete from bodega_ciudades where bodega_id = (select id from b);

with b as (
  select id from bodegas
  where es_externa = true and upper(nombre) like '%OL%T%BOGOT%'
  order by id limit 1
)
insert into bodega_ciudades (bodega_id, ciudad, ciudad_norm)
select (select id from b), v.ciudad, v.ciudad_norm
from (values
  ('AGUACHICA','AGUACHICA'),
  ('AGUAZUL','AGUAZUL'),
  ('ALBAN','ALBAN'),
  ('ARATOCA','ARATOCA'),
  ('ARAUCA','ARAUCA'),
  ('ARMERO','ARMERO'),
  ('ARMERO GUAYABAL','ARMERO GUAYABAL'),
  ('BARBOSA','BARBOSA'),
  ('BARRANCABERMEJA','BARRANCABERMEJA'),
  ('BELEN','BELEN'),
  ('BELLO','BELLO'),
  ('BOGOTA','BOGOTA'),
  ('BOSCONIA','BOSCONIA'),
  ('BOYACA','BOYACA'),
  ('BUCARAMANGA','BUCARAMANGA'),
  ('CABUYARO','CABUYARO'),
  ('CAJICA','CAJICA'),
  ('CALDAS','CALDAS'),
  ('CAMPOALEGRE','CAMPOALEGRE'),
  ('CAÑO LIMON','CANO LIMON'),
  ('CAQUEZA','CAQUEZA'),
  ('CAREPA','CAREPA'),
  ('CARTAGENA','CARTAGENA'),
  ('CASANARE','CASANARE'),
  ('CERREJON','CERREJON'),
  ('CERRO MATOSO','CERRO MATOSO'),
  ('CHIA','CHIA'),
  ('CHICORAL','CHICORAL'),
  ('CHINCHINA','CHINCHINA'),
  ('CHOACHI','CHOACHI'),
  ('CHOCONTA','CHOCONTA'),
  ('CIENAGA','CIENAGA'),
  ('COELLA','COELLO'),
  ('COGUA','COGUA'),
  ('CORDOBA','CORDOBA'),
  ('CORDOBITA','CORDOBITA'),
  ('CORRALES','CORRALES'),
  ('COTA','COTA'),
  ('CUCUTA','CUCUTA'),
  ('CURUMANI','CURUMANI'),
  ('DAGUA','DAGUA'),
  ('DOIMA','DOIMA'),
  ('DOSQUEBRADAS','DOSQUEBRADAS'),
  ('DUITAMA','DUITAMA'),
  ('EL HATILLO','EL HATILLO'),
  ('EL ROSAL','EL ROSAL'),
  ('EL VIAJANO','EL VIAJANO'),
  ('ENVIGADO','ENVIGADO'),
  ('ESPINAL','ESPINAL'),
  ('FACATATIVA','FACATATIVA'),
  ('FLANDES','FLANDES'),
  ('FLORENCIA','FLORENCIA'),
  ('FUNZA','FUNZA'),
  ('FUSAGASUGA','FUSAGASUGA'),
  ('GANCHACIPA','GACHANCIPA'),
  ('GAIRA','GAIRA'),
  ('GIRARDOT','GIRARDOT'),
  ('GIRARDOTA','GIRARDOTA'),
  ('GIRON','GIRON'),
  ('GUACHETA','GUACHETA'),
  ('GUAMAL','GUAMAL'),
  ('HATO NUEVO','HATO NUEVO'),
  ('ITAGUI','ITAGUI'),
  ('LA CALERA','LA CALERA'),
  ('LA ESTRELLA','LA ESTRELLA'),
  ('LA FLORIDA','LA FLORIDA'),
  ('LA LIZAMA','LA LIZAMA'),
  ('LA LOMA','LA LOMA'),
  ('LA SANJUANA','LA SANJUANA'),
  ('LA TABLAZA','LA TABLAZA'),
  ('LA VEGA','LA VEGA'),
  ('LEBRIJA','LEBRIJA'),
  ('LIZAMA','LIZAMA'),
  ('MADRID','MADRID'),
  ('MAICAO','MAICAO'),
  ('MALAMBO','MALAMBO'),
  ('MARINILLA','MARINILLA'),
  ('MEDELLIN','MEDELLIN'),
  ('MONTERIA','MONTERIA'),
  ('MORELIA RUBIALES','MORELIA RUBIALES'),
  ('META','META'),
  ('MOSQUERA','MOSQUERA'),
  ('NEIVA','NEIVA'),
  ('NILO','NILO'),
  ('NOBSA','NOBSA'),
  ('OCAÑA','OCANA'),
  ('PAIPA','PAIPA'),
  ('PALERMO','PALERMO'),
  ('PARAGUACHON','PARAGUACHON'),
  ('PASACABALLOS','PASACABALLOS'),
  ('PAYANDE','PAYANDE'),
  ('PITALITO','PITALITO'),
  ('PUERTO GAITAN','PUERTO GAITAN'),
  ('PUERTO LIBERTADOR','PUERTO LIBERTADOR'),
  ('RAMIRIQUI','RAMIRIQUI'),
  ('RIOHACHA','RIOHACHA'),
  ('SABANETA','SABANETA'),
  ('SALDAÑA','SALDANA'),
  ('SAMACA','SAMACA'),
  ('SAN ALBERTO','SAN ALBERTO'),
  ('SAN PEDRO','SAN PEDRO'),
  ('SANTA MARTA','SANTA MARTA'),
  ('SANTA ROSA DE VITERBO','SANTA ROSA DE VITERBO'),
  ('SANTANDER DE QUILICHAO','SANTANDER DE QUILICHAO'),
  ('SARDINATA','SARDINATA'),
  ('SIBERIA','SIBERIA'),
  ('SILVANIA','SILVANIA'),
  ('SINCELEJO','SINCELEJO'),
  ('SOACHA','SOACHA'),
  ('SOGAMOSO','SOGAMOSO'),
  ('SOLEDAD','SOLEDAD'),
  ('SORACA','SORACA'),
  ('TABIO','TABIO'),
  ('TENJO','TENJO'),
  ('TOCANCIPA','TOCANCIPA'),
  ('TOLU COVEÑAS','TOLU COVENAS'),
  ('TUBARA','TUBARA'),
  ('TUNJA','TUNJA'),
  ('TURBACO','TURBACO'),
  ('TUTA','TUTA'),
  ('UBATE','UBATE'),
  ('UNE','UNE'),
  ('VALLEDUPAR','VALLEDUPAR'),
  ('VELEZ','VELEZ'),
  ('VENTAQUEMADA','VENTAQUEMADA'),
  ('VILLA DE SAN DIEGO UBATE','VILLA DE SAN DIEGO UBATE'),
  ('VILLAVICENCIO','VILLAVICENCIO'),
  ('VILLAMARIA','VILLAMARIA'),
  ('VILLARICA','VILLARICA'),
  ('YARUMAL','YARUMAL'),
  ('YOPAL','YOPAL'),
  ('YOTOCO','YOTOCO'),
  ('ZIPAQUIRA','ZIPAQUIRA')
) as v(ciudad, ciudad_norm)
where (select id from b) is not null
on conflict (bodega_id, ciudad_norm) do nothing;

select bo.nombre, count(*) as ciudades
from bodega_ciudades bc join bodegas bo on bo.id = bc.bodega_id
where upper(bo.nombre) like '%OL%T%BOGOT%'
group by bo.nombre;
