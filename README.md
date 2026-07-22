# Aplicativo de Abastecimiento de Bodegas Externas

Aplicación web responsiva (Next.js + Supabase) para **Prolub / Equitel** que permite:

- **Tableros de despacho**: cantidades mensuales despachadas por producto y por bodega.
- **% desde bodega externa vs Planta Ibagué** hacia cada ciudad atendida por la bodega externa seleccionada.
- **Inventario actual** por bodega y producto.
- **Días de inventario** = `(inventario / consumo mensual promedio) × 30`.
- **Usuarios y roles**: planeación, logística, vendedores (por zona/bodega), jefes de bodega y administrador.
- **Flujo de abastecimiento con notificaciones por correo**:
  1. **Planeación** define las cantidades a enviar → se notifica a **logística**.
  2. **Logística** marca el despacho → se notifica a los **vendedores** de la zona y al **jefe de bodega** destino.
  3. **Jefe de bodega** confirma la recepción y **libera** el producto → se notifica a planeación y logística.

---

## 1. Tecnología

| Componente | Uso |
|---|---|
| Next.js 14 (App Router) + TypeScript | Frontend + backend (server actions / API) |
| Supabase | Base de datos PostgreSQL, autenticación y seguridad por fila (RLS) |
| Tailwind CSS | Estilos responsive |
| Recharts | Gráficos |
| Nodemailer + **Gmail SMTP** | Envío de correos (gratis, con App Password) |
| Vercel | Despliegue |

---

## 2. Puesta en marcha (resumen)

1. Sube este repo a **GitHub**.
2. Crea un proyecto en **Supabase** y ejecuta `supabase/schema.sql` y `supabase/functions.sql`.
3. Configura las **variables de entorno** (`.env.local` en local; en Vercel, en Project Settings).
4. Carga los datos iniciales: `npm install` y `npm run import-seed`.
5. Despliega en **Vercel** conectando el repo de GitHub.

A continuación el detalle.

---

## 3. Supabase

1. Entra a <https://supabase.com> → **New project**. Guarda la contraseña de la base.
2. En el menú **SQL Editor** → **New query**, pega y ejecuta **todo** `supabase/schema.sql`.
3. Repite con `supabase/functions.sql`.
4. En **Project Settings → API** copia:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` (secreta) → `SUPABASE_SERVICE_ROLE_KEY`
5. (Opcional) En **Authentication → Providers → Email**, desactiva "Confirm email" si quieres que los usuarios entren sin confirmar el correo (más cómodo para pruebas internas).

> **Nota sobre roles:** el **primer usuario** que se registre queda automáticamente como **administrador**. Los siguientes quedan como `vendedor` y el admin les asigna el rol desde **Usuarios**.

---

## 4. Correo con Gmail (gratis)

Se usa Gmail SMTP con una **contraseña de aplicación** (no tu contraseña normal):

1. Usa una cuenta Gmail / Google Workspace (por ejemplo una de `@equitel.com.co`).
2. Activa la **verificación en dos pasos**: <https://myaccount.google.com/security>
3. Crea una **contraseña de aplicación**: <https://myaccount.google.com/apppasswords>
   - Elige "Correo" / "Otra" y copia la clave de 16 caracteres.
4. Completa:
   - `GMAIL_USER` = la cuenta (ej. `abastecimiento@equitel.com.co`)
   - `GMAIL_APP_PASSWORD` = los 16 caracteres (sin espacios)
   - `CORREO_REMITENTE` = `Abastecimiento Bodegas <abastecimiento@equitel.com.co>`

Gmail permite ~500 correos/día, suficiente para notificaciones internas. El proveedor está aislado en `src/lib/email.ts`; si más adelante prefieres **Resend** u otro SMTP, solo cambias ese archivo.

---

## 5. Variables de entorno

Copia `.env.example` a `.env.local` y complétalo:

```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
GMAIL_USER=...
GMAIL_APP_PASSWORD=...
CORREO_REMITENTE="Abastecimiento Bodegas <...>"
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

En **Vercel** se configuran las mismas variables en **Settings → Environment Variables** (y `NEXT_PUBLIC_APP_URL` con la URL final de producción).

---

## 6. Carga inicial de datos

Con las variables de Supabase ya configuradas en `.env.local`:

```bash
npm install
npm run import-seed
```

Esto carga en Supabase: bodegas, zonas, 760 productos, ~24.500 registros de ventas mensuales, el inventario del 22-07-2026 y la proyección/EOQ por bodega. Los CSV están en `supabase/seed/` (generados desde tus archivos de la carpeta *BODEGAS EXTERNAS*). Puedes regenerarlos o reemplazarlos cuando cambien los datos.

Después de la carga, planeación puede **editar el inventario manualmente** desde la pantalla *Inventario*.

---

## 7. Ejecutar en local

```bash
npm run dev
```

Abre <http://localhost:3000>. Regístrate (serás admin), y desde **Usuarios** asigna roles al resto del equipo.

---

## 8. Desplegar en Vercel

1. Sube el repo a GitHub.
2. En <https://vercel.com> → **Add New → Project** → importa el repo.
3. En **Environment Variables**, agrega todas las del punto 5.
4. **Deploy**. Vercel detecta Next.js automáticamente.
5. Actualiza `NEXT_PUBLIC_APP_URL` con la URL final y vuelve a desplegar para que los enlaces de los correos sean correctos.

Cada `git push` a la rama principal vuelve a desplegar automáticamente.

---

## 9. Estructura del proyecto

```
├─ supabase/
│  ├─ schema.sql          # tablas, roles, RLS, triggers, vista de días de inventario
│  ├─ functions.sql       # funciones RPC para los tableros
│  └─ seed/*.csv          # datos iniciales
├─ scripts/import-seed.mjs# carga los CSV en Supabase
├─ src/
│  ├─ lib/                # supabase, auth, email, notificaciones, formato, tipos
│  ├─ components/         # nav, gráficos, tablas, formularios
│  └─ app/
│     ├─ login, registro
│     └─ (app)/           # dashboard, inventario, planeacion, abastecimiento, admin/usuarios, perfil
└─ middleware.ts          # protección de rutas y refresco de sesión
```

## 10. Roles y permisos

| Rol | Puede |
|---|---|
| **Administrador** | Todo. Gestiona usuarios y roles. |
| **Planeación** | Ver tableros, editar inventario, definir cantidades a enviar y enviarlas a logística. |
| **Logística** | Ver tableros, marcar despachos y disparar la notificación a vendedores/jefes. |
| **Vendedor** | Ver tableros de sus bodegas y recibir correos de despacho de su zona. |
| **Jefe de bodega** | Confirmar la recepción y liberar el producto de su bodega. |

La seguridad se aplica en la base de datos con **RLS** (ver `schema.sql`), además de las validaciones en el servidor.

---

## 11. Mantenimiento y cambios

- **Actualizar datos**: reemplaza los CSV de `supabase/seed/` y vuelve a correr `npm run import-seed` (usa *upsert*, no duplica), o edita inventario/planeación desde la app.
- **Cambiar el proveedor de correo**: edita `src/lib/email.ts`.
- **Ajustar la fórmula de días de inventario o el consumo promedio**: edita la vista `v_dias_inventario` en `supabase/schema.sql`.
- **Nuevas bodegas/zonas**: agrégalas en Supabase (tabla `bodegas` / `zonas`) o en los CSV.
