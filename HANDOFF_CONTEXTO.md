# Traspaso de contexto — Proyecto "Abastecimiento de Bodegas Externas" (Prolub / Equitel)

> Documento de continuidad. Pégalo o adjúntalo al iniciar el nuevo chat para que Claude retome el proyecto desde donde quedamos.
> Última actualización: 2026-10-20.

---

## 1. Qué es el proyecto

Aplicación web interna para **Prolub/Equitel** que apoya el abastecimiento de las **bodegas externas** (satélites) a partir de la planta de Ibagué: planeación de inventario (EOQ/ABC), flujo de aprobación y traslado a externas, cruce de despachos, y el módulo estrella reciente: **"Motivos de despacho desde Ibagué"**.

### Stack
- **Next.js 14.2.15** (App Router) + **TypeScript** + **Tailwind**.
- **Supabase** (Postgres + Auth + RLS + funciones RPC). Cliente de usuario (`createClient`) y de servicio (`createAdminClient`).
- **Recharts** para gráficas, **ExcelJS** para exportes/lectura de Excel, **googleapis** para leer archivos de Google Drive, **nodemailer** para correos.
- Deploy en **Vercel**.
- Páginas server-side con `export const dynamic = "force-dynamic"` y filtros vía `searchParams`.

### Dónde vive el código (máquina del usuario)
`C:\Users\Andres SVR\Downloads\abastecimiento-bodegas\abastecimiento-bodegas\`

- Rama de trabajo actual: **`flujo-aprobacion-traslado`**.
- **IMPORTANTE (git):** desde las sesiones Cowork el `git push` está **bloqueado por el proxy** ("not in this session's authorized repository set"). Los commits se hacen localmente y los archivos se entregan a la carpeta del usuario; **el push hay que hacerlo desde la máquina del usuario** (`git push -u origin flujo-aprobacion-traslado`). Al corte hay ~21 commits locales sin subir.

### Cómo compilar (verificación)
```bash
NEXT_PUBLIC_SUPABASE_URL="https://dummy.supabase.co" NEXT_PUBLIC_SUPABASE_ANON_KEY="dummy" npm run build
```
(las variables dummy permiten compilar sin credenciales reales).

### Datos de origen (Google Drive)
Variables de entorno relevantes: `DRIVE_FOLDER_ID` (inventarios), `DRIVE_VENTAS_FOLDER_ID` / `DRIVE_VENTAS_FILE_ID` (reporte de ventas), `DRIVE_DESPACHOS_FILE_ID` (+ `_HIST_FILE_ID` / `_HIST_TAB`), `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY`.
Sincronización desde `src/lib/sync-inventario.ts`:
- `sincronizarInventario()` — foto diaria de inventario (hoja "Rotación Inventarios x Bodega").
- `importarInventarioHistorico(skip, take)` — carga por lotes el histórico diario; la **fecha de cada foto sale del nombre del archivo** (p. ej. "Rotación Inventarios x Bodega 2026-05-15.xlsx"). Solo carga bodegas externas. Hace upsert de productos (FK) por archivo ANTES de insertar su inventario.
- `sincronizarVentas()` — lee "REPORTE DE VENTAS" en streaming; alimenta `ventas_detalle`, `ventas_detalle_cliente`, `ventas_ciudad` y **`despacho_lineas`** (detalle por remisión, base del módulo de motivos).
- `sincronizarDespachos()` — lee despachos reales (hoja DespachosProlub + Rep Ent).

---

## 2. Módulo "Motivos de despacho desde Ibagué" (foco reciente)

### Objetivo
Para pedidos **entregados en ciudades que tienen bodega externa** pero que salieron desde Ibagué/central, clasificar **por qué** salieron de Ibagué. El conteo es **por pedido (remisión/PV)**. Tres motivos:

| Motivo | Etiqueta (nombre final) | Significado |
|---|---|---|
| **1** | **Faltaba producto en la bodega externa** | La externa NO tenía stock suficiente en la fecha del despacho (o el SKU no está en su catálogo). |
| **2** | **No se revisó inventario por el Comercial** | La externa SÍ tenía todo, pero igual salió de Ibagué (evitable). Es el motivo a atacar. |
| **3** | **Cliente Exclusivo** | Cliente marcado como exclusivo (cargue consolidado desde Ibagué). |

### Tablas clave
- **`despacho_lineas`** (poblada por `sincronizarVentas`): detalle por línea de remisión. Columnas: `periodo, fecha, pv, remision, cliente, nit, ciudad, ciudad_norm, bodega_nombre, es_ibague (bool), articulo, descripcion, cantidad, unidad_negocio, es_retail`.
  - `pv` = remisión base, sin sufijo `-R#` (en el reporte de ventas aparecen como `PVxxxxxx-R1`; se normaliza quitando `-R\d+`).
  - `es_ibague` = la línea **NO** salió de una bodega externa satélite (ver fix abajo).
- **`bodega_ciudades`** — mapea `ciudad_norm → bodega_id` (qué externa debería servir cada ciudad).
- **`inventario`** — fotos diarias (`fecha_snapshot, bodega_id, articulo, cantidad_inventario, cantidad_disponible, ...`). Solo externas en el histórico.
- **`bodega_catalogo`** — qué SKUs maneja cada externa (fallback cuando no hay foto de inventario).
- **`clientes_exclusivos`** — `nit`, `activo` (Motivo 3).
- **`bodegas`** — catálogo de bodegas; `es_externa` marca las satélites.

### Bodegas externas (satélites) — códigos del sistema
`equitel_bogota, equitel_barranquilla, equitel_cali, equitel_medellin, ol_t_cali, ol_t_bogota`
(constante `CODIGOS_EXTERNOS` en `sync-inventario.ts`). Nota: Pereira fue eliminada; la zona de **Cali va a OL&T Cali** (no Equitel Cali).

Mapa código-de-archivo → código-de-sistema (`MAP` en `sync-inventario.ts`):
`A11-001`/`BPT-025` → `planta_ibague`; `B32-011` → `equitel_bogota`; `B24-013` → `equitel_barranquilla`; `B112-026` → `equitel_cali`; `B82-021` → `equitel_medellin`; `BPT-026` → `ol_t_cali`; `BPT-027` → `ol_t_bogota`.

### El clasificador (RPC SQL)
`rpc_motivos_ibague(p_desde date, p_hasta date, p_solo_retail bool, p_canal text, p_bodega bigint)` y su resumen `rpc_motivos_ibague_resumen(...)`. Última versión en **`supabase/migrations/2026-10_motivos_bodega.sql`**. Lógica:
1. `ciu`: ciudad_norm → bodega externa asignada.
2. `lin`: líneas de `despacho_lineas` en el rango, filtradas por retail/canal/bodega. **Filtro de canal:** `dl.unidad_negocio ilike '%' || replace(upper(p_canal),'DIRECTA ','') || '%'`.
3. `flag`: por línea calcula `faltante`:
   - si `not es_ibague` → false (salió de la externa, no se evalúa);
   - si hay foto de inventario de la externa en/antes de `fecha` → `stock_disponible < cantidad`;
   - si no hay foto → `not exists` en `bodega_catalogo` (si ni siquiera lo maneja, faltaba).
   El stock se toma con un **lateral join** a la última foto de `inventario` con `fecha_snapshot <= fecha` de la línea.
4. `porpv`: agrega por PV; `tiene_ibague = bool_or(es_ibague)`, `productos_faltantes = count(faltante)`.
5. `clasif`: por PV → Motivo 3 si NIT exclusivo; si no, Motivo 1 si `productos_faltantes > 0`; si no, Motivo 2. Solo PVs con `tiene_ibague`.

### Interfaz
- **Reporte:** `src/app/(app)/logistica/motivos/page.tsx` — filtros año/mes/canal/bodega/solo-retail/motivo, KPIs, dona, tabla de detalle (máx 500 filas), botón "Descargar Excel".
- **Export Excel:** `src/app/api/motivos-export/route.ts` (acepta anio/mes/canal/bodega/retail/motivo).
- **Tarjeta en Inicio:** `src/app/(app)/dashboard/page.tsx` — la gráfica de motivos usa `rpc_motivos_ibague_resumen` con el **mismo rango de fin de mes** que el reporte para que coincidan los valores. La gráfica "Despachos por mes" rellena los 12 meses del año seleccionado.
- `ETIQUETA_MOTIVO` / `LABEL` con los nombres finales de los motivos están en dashboard, reporte y export (mantenerlos sincronizados).

### Cuidado con las fechas
Los despachos se filtran por `fecha` **diaria**, así que cuando se filtra por mes, `hasta` debe ir a **fin de mes** (no al día 1), tanto en el reporte como en la tarjeta de Inicio.

---

## 3. Último arreglo hecho (ya aplicado y entregado, pendiente de desplegar)

**Problema reportado por el usuario:** el pedido **PV251036-01690** (aparece como `PV251036-01690-R1` en ventas), producto **7GCI1540-G01**, salía como **Motivo 2**, pero OL&T Bogotá NO tenía unidades suficientes (tenía 3 disponibles, se necesitaban 4), así que debía ser **Motivo 1**.

**Causa raíz:** ese producto salió de la bodega **"BODEGA MATERIAL POP"** (una bodega central de la planta de Ibagué). La detección de `es_ibague` era demasiado estrecha:
```ts
const esIbague = bodNom.toUpperCase().includes("IBAGUE") || MAP[bod] === "planta_ibague";
```
"BODEGA MATERIAL POP" no se llama "IBAGUE" ni está en el MAP → quedaba `es_ibague=false` → el clasificador NO revisaba el stock de la externa para esa línea → caía en Motivo 2.

**Fix aplicado** en `src/lib/sync-inventario.ts` (dentro de `sincronizarVentas`): una línea cuenta como "desde Ibagué/central" **siempre que NO haya salido de una externa satélite**:
```ts
const codigoBod = MAP[bod];
const esExterna = !!codigoBod && CODIGOS_EXTERNOS.has(codigoBod);
const esIbague = !esExterna;
```
Así quedan correctamente incluidas la planta, MATERIAL POP, reservas, novedades, consignaciones centrales, etc. No requiere migración nueva; el clasificador SQL ya maneja bien `es_ibague=true`.

**Para que tome efecto (PENDIENTE del usuario):**
1. Hacer deploy (o `git push` desde su máquina — el push está bloqueado en Cowork).
2. **Volver a sincronizar ventas** (repuebla `despacho_lineas` con el `es_ibague` corregido).
3. Verificar que PV251036-01690 ahora sale como **Motivo 1**.

> Nota: este arreglo probablemente moverá **varios** pedidos de Motivo 2 a Motivo 1 (todos los que salían de bodegas centrales y antes no se evaluaban). Es el comportamiento correcto, pero conviene avisar al usuario del cambio de magnitudes.

---

## 4. Orden de migraciones (idempotentes) — carpeta `supabase/migrations/`

Cronológico. Las de motivos (2026-10) deben correrse en este orden: `motivos_ibague` (tablas) → `motivos_seeds` → `motivos_clasificador` → `motivos_clasificador_v2` (stock del día) → `motivos_canal` (filtro canal) → **`motivos_bodega`** (filtro bodega + nombres finales de motivos; es la versión vigente del RPC).

Resto del sistema (ya en producción): despachos, despachos_reales, devolver, filtros, planeacion, retail, sync, cruce, eoq, motivos (v1 agregada), abc_articulos, ciudades_entrega, consumo_detalle, contactos_info, eliminar_pereira, estados_flujo, flujo_aprobacion, inv_disponible, retail_filtro, seed_ciudades_olt_bogota, seed_reparto_hibrido, sugerido15, ventas_cliente.

---

## 5. Mapa rápido de archivos

- `src/lib/sync-inventario.ts` — TODA la sincronización desde Drive (inventario, histórico, ventas, despachos). Aquí vive la lógica de `es_ibague` y el `MAP`/`CODIGOS_EXTERNOS`.
- `src/lib/auth.ts` — `requireRole`, roles (`admin`, `logistica`, `planeacion`, `comercial`...).
- `src/lib/norm.ts` — `normCiudad` (normalización de ciudades).
- `src/lib/auto-ciudades.ts` — asignación automática ciudad→bodega desde despachos reales.
- `src/lib/eoq.ts`, `src/lib/abc.ts` — planeación.
- `src/lib/flujo-traslado.ts`, `src/lib/notificaciones.ts`, `src/lib/email.ts` — flujo de aprobación/traslado y correos.
- `src/components/` — `ui` (SectionCard, Kpi, Ayuda), `charts` (DonaMulti, etc.).
- Rutas API de sync: `src/app/api/sync-inventario|sync-ventas|sync-despachos|import-inventario-historico/route.ts`.
- Admin: `admin/clientes-exclusivos`, `admin/catalogo`, `admin/bodegas`, `admin/importar-inventario`, `admin/usuarios`.

---

## 6. Convenciones y recordatorios

- Commits en español, con atribución de Claude al final.
- Entrega de archivos a la máquina del usuario: se copian a `/mnt/user-data/outputs/` y se envían con `device_commit_files` a la ruta correspondiente bajo `...\abastecimiento-bodegas\abastecimiento-bodegas\`.
- Siempre verificar con `npm run build` (con las env dummy) antes de entregar.
- El usuario trabaja en español; respuestas y UI en español (Prolub/Equitel, Colombia, zona horaria America/Bogota).
