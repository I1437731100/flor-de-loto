# Contrato de compatibilidad del Worker — Flor de Loto

Fecha: 2026-12-22  
Rama de trabajo: `audit/flor-de-loto-2026-12-22`  
Frontend de referencia: `index.html` (SHA `8af0a3de03259664de20c1ac275e5d27f40ed33d`).

## Objetivo

Implementar una API Cloudflare Worker compatible con el frontend actual, usando el binding D1 `DB` y sin reemplazar ni borrar la base existente. Este documento se deriva de las llamadas y estructuras encontradas en el HTML; no presupone el esquema interno actual de producción.

## Contrato HTTP observado

### Sesiones y autenticación

- `POST /auth/login` — JSON: `{ username, password, device_label }`. Respuesta esperada: `{ user: { id, username, role, ... }, access_token, expires_at }`. Roles reconocidos por el frontend: `owner`, `manager`, `staff`.
- `POST /owner/verify` — JSON: `{ master_key }`. Respuesta mínima: `{ access_token, expires_at, user? }`.
- `GET /owner/me` — Bearer token de sesión maestra; devuelve `{ user, expires_at }`.
- `GET /auth/me` — Bearer token de usuario; devuelve `{ user, expires_at }`.
- `POST /auth/logout` — Bearer token; revoca la sesión.
- `POST /auth/change-password` — Bearer token; JSON: `{ current_password, new_password }`.
- `GET /health` — usado por el botón de prueba de conexión.
- Las sesiones deben ser opacas, aleatorias, con vencimiento y revocación en D1; nunca confiar en el nivel guardado por el navegador.

### Usuarios del equipo

Todas las operaciones deben autorizarse en servidor, no solo en la interfaz.

- `GET /users` → `{ users: [{ id, username, email, role, active, must_change_password, access_level }] }`.
- `POST /users` JSON: `{ username, email|null, access_level }` → `{ temporary_password }`.
- `PUT /users/:id` JSON: `{ username, email|null, access_level }`.
- `POST /users/:id/reset-password` → `{ temporary_password }`; revocar sesiones existentes.
- `POST /users/:id/deactivate` y `POST /users/:id/activate`; al desactivar, revocar sesiones.
- Niveles usados por la UI: 1 Personal, 2 Gestión, 3 Propietaria. La UI mapea los roles API `staff`, `manager`, `owner`.

### Gestión empresarial

- `GET /management/state` — Bearer token; devuelve `{ revision, state }`.
- `PUT /management/state` — JSON: `{ revision, state }`; debe comparar la revisión enviada con la almacenada y responder conflicto HTTP 409 si está desactualizada. En éxito devuelve `{ revision }`.
- La estructura `state` observada incluye:
  - `items[]`: `id,name,kind,unit,stock,min,cost,price,supplier,created`.
  - `purchases[]`, `moves[]`, `tasks[]`, `photos[]`, `services[]`, `site{}`, `campaigns[]`, `recipes[]`, `economy{}`.
  - `site` incluye campos como `name,description,phone,whatsapp,instagram,hero,address,hours`.
  - La economía contiene, entre otros, `cobros,gastos,cajas,journal`; debe preservarse íntegra, sin normalizar ni descartar propiedades desconocidas.
- El guardado es un snapshot JSON completo. La API debe validar tamaño, autenticación, rol y revisión, y persistir atómicamente.

### Catálogo de servicios

- `GET /management/services` — autenticado; respuesta `{ services: [...] }`. El formulario consume `id,name,description,duration_minutes,price,image_url,active`.
- `GET /public/services` — público; devuelve lista o `{ services: [...] }`. El frontend consume `id|slug|name,name,duration_minutes,public_price,published,active`.
- El SQL propuesto en `database/flor-de-loto-catalogo-servicios-d1.sql` crea `fl_services_catalog` con 71 servicios y 13 categorías. **No se ha ejecutado en D1.**
- Antes de conectar catálogo y gestión, decidir una sola fuente de verdad: la tabla del catálogo o el estado JSON. No mantener dos copias editables sin sincronización transaccional.

### Web pública y reservas

- `GET /public/site` — público; campos consumidos: `hero_image_url,business_name,tagline,description,public_phone,public_whatsapp,instagram_url,address`.
- `GET /public/gallery` — público; `{ photos: [{ url, alt, title, category }] }`.
- `POST /public/booking-requests` — público; JSON: `{ service_id, preferred_date, preferred_time, customer_name, phone, email, notes, consent, source }`. Es una solicitud pendiente, nunca una cita confirmada.
- `POST /public/clients/register` aparece como endpoint previsto en el panel, pero no se observa una llamada activa desde el frontend actual. No implementarlo como registro abierto sin definir consentimiento, validación y antiabuso.

## Seguridad y compatibilidad

1. CORS por lista exacta de orígenes en el secreto/variable `ALLOWED_ORIGINS`; responder OPTIONS y permitir Authorization, Content-Type y Accept.
2. Contraseñas con hash lento y sal única; nunca almacenar ni devolver contraseñas existentes.
3. Tokens aleatorios de sesión; guardar solo hash del token, expiración, usuario, tipo de sesión y revocación.
4. La clave maestra se lee exclusivamente de Worker Secret `OWNER_MASTER_KEY`; nunca incluirla en HTML, repositorio ni logs.
5. `OWNER_BOOTSTRAP_KEY` solo puede habilitar inicialización controlada; retirar/desactivar después. No asumir que se puede recrear la propietaria.
6. Separar permisos de propietaria, gestión y personal en servidor. La sesión maestra no debe convertirse en usuario normal ni viceversa.
7. No habilitar endpoints de escritura pública salvo la solicitud de cita con validación, límites y protección anti-spam.
8. No borrar inventario, movimientos, compras, economía, usuarios ni sesiones como parte de una migración.
9. Mantener el binding existente `DB`. Las migraciones serán aditivas, con respaldo previo y verificación del esquema real.

## Bloqueos que impiden un reemplazo seguro hoy

- No se dispone del código fuente del Worker actualmente desplegado.
- No se ha leído el esquema real de las tablas D1 actuales (usuarios, sesiones, estado, reservas).
- No se conoce el algoritmo de hash ni el formato de tokens existente. Por tanto, un Worker nuevo podría invalidar cuentas y sesiones actuales aunque la interfaz siguiera cargando.
- La URL de API configurada en el HTML es `https://flor-de-loto-api.isnielbh88.workers.dev`; no se debe cambiar hasta comprobar que es el Worker activo y que el frontend de producción lo usa.

## Secuencia de implementación segura

1. Obtener esquema D1 con consultas de solo lectura (`sqlite_master` y `PRAGMA table_info`) y guardar el resultado sin secretos.
2. Respaldar D1.
3. Implementar el Worker en esta rama, con migraciones versionadas y compatibilidad explícita.
4. Probar con una D1 de prueba: login, sesión maestra, roles, usuarios, revisión 409, estado completo, catálogo, contenido público y solicitudes de cita.
5. Verificar la persistencia de registros históricos y cuentas existentes.
6. Solo entonces planificar despliegue controlado y reversión.

## Estado

Este contrato ya está documentado; el Worker de producción y D1 permanecen intactos. No se ha ejecutado SQL ni se ha desplegado código nuevo.
