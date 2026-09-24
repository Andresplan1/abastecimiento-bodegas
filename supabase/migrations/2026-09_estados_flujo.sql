-- =============================================================================
--  MIGRACIÓN 1 de 2 — Estados nuevos del flujo de aprobación.
--  Agrega los valores nuevos al tipo estado_asignacion.
--  IMPORTANTE: ejecuta ESTE archivo PRIMERO y por separado en el SQL Editor.
--  (Postgres exige confirmar los valores nuevos antes de usarlos.)
--  Idempotente: se puede volver a correr sin problema.
-- =============================================================================

alter type estado_asignacion add value if not exists 'pendiente_aprobacion';
alter type estado_asignacion add value if not exists 'aprobado';
alter type estado_asignacion add value if not exists 'rechazado';
alter type estado_asignacion add value if not exists 'traslado_cargado';

-- =============================================================================
--  FIN — Ahora ejecuta la migración 2026-09_flujo_aprobacion.sql
-- =============================================================================
