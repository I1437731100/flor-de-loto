# Contrato de compatibilidad del Worker — Flor de Loto

Fecha: 2026-12-22  
Rama de trabajo: `audit/flor-de-loto-2026-12-22`  
Frontend de referencia: `index.html` (SHA `8af0a3de03259664de20c1ac275e5d27f40ed33d`).

## Objetivo

Implementar y validar una API Cloudflare Worker compatible con el frontend actual, usando el binding D1 `DB` y sin reemplazar ni borrar la base existente. Este documento se deriva de las llamadas y estructuras encontradas en el HTML y de las consultas de solo lectura ejecutadas por el usuario en D1.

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

### Usuarios del equipo y niveles

- `GET /users` → `{ users: [{ id, username, email, role, active, must_change_password, access_level }] }`.
- `POST /users` JSON: `{ username, email|null, access_level }` → `{ temporary_password }`.
- `PUT /users/:id` JSON: `{ username, email|null, access_level }`.
- `POST /users/:id/reset-password` → `{ temporary_password }`; revocar sesiones existentes.
- `POST /users/:id/deactivate` y `POST /users/:id/activate`; al desactivar, revocar sesiones.
- El frontend mapea los roles API `staff`, `manager`, `owner` a los niveles operativos `general`, `admin`, `ceo`.
- Si `user.must_change_password` llega activo, el frontend exige cambio antes de abrir el panel: contraseña nueva de al menos 10 caracteres y llamada a `/auth/change-password` con la clave actual. El Worker también debe imponer esta restricción en servidor, no solo depender de la interfaz.
- La cuenta maestra es independiente del perfil de propietaria: la interfaz usa `/owner/verify` y `/owner/me` para la sesión maestra.

### Gestión empresarial

- `GET /management/state` — Bearer token; devuelve `{ revision, state }`.
- `PUT /management/state` — JSON: `{ revision, state }`; debe comparar la revisión enviada con la almacenada y responder conflicto HTTP 409 si está desactualizada. En éxito devuelve `{ revision }`.
- La estructura `state` observada incluye `items[], purchases[], moves[], tasks[], photos[], services[], site{}, campaigns[], recipes[], economy{}`.
- El guardado es un snapshot JSON completo. La API debe validar tamaño, autenticación, rol y revisión, y persistir atómicamente. Debe preservar propiedades desconocidas para no perder datos futuros o históricos.

### Catálogo de servicios

- `GET /management/services` — autenticado; respuesta `{ services: [...] }`. El formulario consume `id,name,description,duration_minutes,price,image_url,active`.
- `GET /public/services` — público; el frontend consume `id|slug|name,name,duration_minutes,public_price,published,active`.
- D1 ya contiene `fl_services_catalog` y `services`, relacionadas mediante `services.catalog_id`. El usuario confirmó 71 servicios en total, 71 activos y 71 con `catalog_id`.
- El usuario informó el resultado del catálogo como 71 de 71. No se ha ejecutado el SQL de carga añadido a esta rama y no debe ejecutarse a ciegas: primero se debe verificar el contenido y la correspondencia por identificador.
- La API debe exponer una fuente coherente entre gestión y web pública; no mantener copias editables divergentes.

### Web pública y reservas

- `GET /public/site` — público; campos consumidos: `hero_image_url,business_name,tagline,description,public_phone,public_whatsapp,instagram_url,address`.
- `GET /public/gallery` — público; `{ photos: [{ url, alt, title, category }] }`.
- `POST /public/booking-requests` — público; JSON: `{ service_id, preferred_date, preferred_time, customer_name, phone, email, notes, consent, source }`. Es una solicitud pendiente, nunca una cita confirmada.
- `POST /public/clients/register` aparece como endpoint previsto en el panel, pero no se observa una llamada activa desde el frontend actual. No implementarlo como registro abierto sin definir consentimiento, validación y antiabuso.

## D1: estructura y resultados confirmados

El usuario ejecutó consultas de solo lectura. Se confirmó la existencia de las tablas `users`, `access_levels`, `sessions`, `management_state`, `services`, `fl_services_catalog`, `public_site`, `clients`, `appointments`, `booking_requests`, `client_preferences`, `audit_log`, `api_rate_limits` y `system_settings`, además de índices asociados.

Resultados agregados recibidos:

| Comprobación | Resultado |
|---|---|
| Usuarios | 2 activos: `owner-master` (nivel 0) y `Maribel` (nivel 3) |
| Niveles | 0 Propietario maestro; 1 Personal; 2 Gestión; 3 Propietaria |
| Cuenta Maribel | `must_change_password = 1` |
| Catálogo | Resultado informado: 71 de 71 |
| Servicios | 71 total; 71 activos; 71 catalogados |
| Estado central | Revisión 1; payload 920 bytes; actualizado 2026-12-21 16:48:03 |
| Sesiones | 10 registradas; 4 revocadas; 6 no revocadas |

Importante: las seis sesiones no revocadas no se consideran automáticamente vigentes. Falta contrastar sus fechas de expiración. No se consultaron ni expusieron hashes, tokens, contraseñas o valores de configuración.

Detalles estructurales conocidos:
- `sessions` contiene `token_hash`, `expires_at` y `revoked`; existe índice único sobre `token_hash`.
- `users` contiene `password_hash`, `access_level`, `active` y `must_change_password`.
- Existe un índice único parcial `one_level_zero_user` sobre `users(access_level)` para el nivel 0.
- `management_state` guarda un JSON completo en `payload`, con `revision` y metadatos de actualización.
- `services` contiene `catalog_id`; `fl_services_catalog` ya existe.
- `system_settings` existe; sus valores no se han solicitado ni expuesto.

## Seguridad y compatibilidad

1. CORS por lista exacta de orígenes autorizados; responder OPTIONS y permitir Authorization, Content-Type y Accept.
2. Contraseñas con hash lento y sal única; nunca almacenar ni devolver contraseñas existentes.
3. Tokens aleatorios de sesión; guardar solo hash del token, expiración, usuario, tipo de sesión y revocación.
4. La clave maestra se lee exclusivamente de Worker Secret `OWNER_MASTER_KEY`; nunca incluirla en HTML, repositorio ni logs.
5. `OWNER_BOOTSTRAP_KEY` solo puede habilitar inicialización controlada; retirar/desactivar después. No asumir que se puede recrear la propietaria.
6. Separar permisos de propietaria, gestión, personal y sesión maestra en servidor. La sesión maestra no debe convertirse en usuario normal ni viceversa.
7. No habilitar endpoints de escritura pública salvo la solicitud de cita con validación, límites y protección anti-spam.
8. No borrar inventario, movimientos, compras, economía, usuarios ni sesiones como parte de una migración.
9. Mantener el binding existente `DB`. Las migraciones serán aditivas, con respaldo previo y verificación del esquema real.

## Bloqueos que impiden un reemplazo seguro

- No se dispone del código fuente literal del Worker actualmente desplegado. El usuario confirmó que lo compartió completo en el chat anterior, pero no se ha podido recuperar desde el contexto disponible ni desde el repositorio.
- No se conoce el algoritmo exacto de `password_hash` ni el formato de token/sesión que emite el Worker actual. Un Worker nuevo podría invalidar las cuentas o sesiones actuales aunque la interfaz siguiera cargando.
- Aún no se han revisado todas las columnas mediante `PRAGMA table_info` ni se ha verificado la expiración de las seis sesiones no revocadas.
- La URL de API configurada en el HTML es `https://flor-de-loto-api.isnielbh88.workers.dev`; no se debe cambiar hasta comprobar el Worker activo y el origen de producción.

## Secuencia de implementación segura

1. Esquema general D1 y tablas principales: confirmado mediante `sqlite_master`.
2. Conteos no sensibles de usuarios, niveles, catálogo, servicios, estado central y sesiones: recibidos.
3. Recuperar el código Worker literal y documentar el hash de contraseñas, validación de sesiones y autorización de cada ruta.
4. Completar solo las inspecciones de columnas imprescindibles mediante consultas de lectura, sin exponer valores sensibles.
5. Respaldar D1 y verificar posibilidad de restauración.
6. Preparar implementación y pruebas en un entorno D1 separado, nunca sobre producción.
7. Probar login, sesión maestra, roles, cambio obligatorio de contraseña, revocación, revisión 409, snapshot completo, catálogo, contenido público y solicitudes de cita.
8. Verificar persistencia histórica y cuentas existentes.
9. Solo entonces planificar despliegue controlado y reversión.

## Estado actual

La auditoría de estructura y conteos de D1 avanzó sin realizar escrituras. La rama de trabajo permanece separada de `main`. No se ha ejecutado SQL de catálogo, no se ha modificado D1 y no se ha desplegado un Worker nuevo.
