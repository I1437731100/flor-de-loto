# Auditoría estática del Worker — Flor de Loto
Fecha: 2026-12-22
Rama: audit/flor-de-loto-2026-12-22
Frontend contrastado: index.html en la misma rama.
Estado: revisión estática; sin cambios en producción ni escrituras en D1.

## Compatibilidad y seguridad ya presentes

- PBKDF2-HMAC-SHA256 con sal aleatoria de 16 bytes y 100.000 iteraciones para nuevos hashes.
- Verificación compatible con hashes PBKDF2 existentes de 100.000 a 1.000.000 iteraciones.
- Tokens aleatorios URL-safe; solo su SHA-256 se almacena en sessions.token_hash.
- Sesiones de siete días, comprobación de expiración, estado revocado y usuario activo.
- Separación de sesión maestra (/owner/verify, /owner/me) y sesión operativa (/auth/login, /auth/me).
- Control de permisos en servidor para los niveles 0, 1, 2 y 3.
- Cambio de contraseña exige contraseña actual, actualiza el hash y revoca las otras sesiones.
- Guardado de management_state mediante revisión compare-and-swap; devuelve 409 si otra sesión guardó antes.
- La solicitud pública crea pending_approval; no confirma automáticamente una cita.

## Hallazgos que requieren corrección

### F-01 — La web pública no respeta el estado de publicación
GET /public/services consulta services, filtra por active, pero no consulta fl_services_catalog.published ni devuelve published. El frontend filtra published !== false, por lo que la ausencia del campo no oculta servicios no publicados.

Corrección propuesta: enlazar services.catalog_id con fl_services_catalog.id, devolver explícitamente published y exponer públicamente solo los registros activos y publicados. Mantener en el editor privado los servicios ocultos.

### F-02 — La reserva acepta servicios no disponibles públicamente
POST /public/booking-requests verifica existencia en services, pero no valida actividad, publicación ni condición de reserva.

Corrección propuesta: validar el servicio mediante su relación de catálogo; exigir que el servicio operativo y el catálogo estén activos, publicados y habilitados para reserva antes de insertar. Rechazar con 400 si no cumple. Por defecto, una solicitud de cita debe exigir bookable = 1.

### F-03 — Tabla de límites de frecuencia sin uso
La tabla api_rate_limits existe en D1, pero el Worker no la utiliza. Los endpoints de login, verificación maestra y reservas públicas no tienen límite de frecuencia en este código.

Corrección propuesta: implementar límites por ventana temporal y clave derivada (IP/endpoint, sin guardar secretos), con respuestas 429. Definir umbrales conservadores y limpieza de ventanas vencidas. Evitar bloquear a todo el salón por una IP compartida o red móvil.

### F-04 — Retirada del secreto de bootstrap por verificar
El endpoint /owner/bootstrap solo puede inicializar cuando no existe un usuario de nivel 0 y exige ambos secretos. La base ya contiene owner-master, por lo que no puede volver a crear otro nivel 0. Aun así, OWNER_BOOTSTRAP_KEY debe retirarse del Worker tras la inicialización.

Acción: comprobar visualmente en Cloudflare que el secreto temporal ya no existe; nunca copiar su valor al chat.

### F-05 — Sesiones no revocadas no equivalen a sesiones vigentes
D1 mostró 10 sesiones, 4 revocadas. No se ha comparado expires_at de las otras seis.

Acción: consulta agregada de solo lectura por estado de expiración; no revocar ni borrar sesiones como parte de esta auditoría.

## Salvaguardas

- No cambiar ITERATIONS, formato PBKDF2, password_hash, token, token_hash ni lógica de sesión durante las correcciones funcionales.
- No reinicializar owner-master ni modificar la cuenta de Maribel.
- No ejecutar el SQL del catálogo de 71 servicios.
- No sobrescribir snapshots management_state; conservar propiedades desconocidas y control de revisión.
- No hacer cambios de esquema hasta respaldar D1 y probar restauración.
- No publicar el Worker corregido hasta ejecutar pruebas en D1 aislada.

## Pruebas de aceptación requeridas

1. Login de prueba con hash PBKDF2 existente y contraseña temporal.
2. Acceso maestro y validación separada de /owner/me.
3. Cambio obligatorio de contraseña con usuario de prueba y revocación de sesiones secundarias.
4. Roles: personal no accede a gestión; nivel 2/3 acceden solo a lo permitido; nivel 3 no administra nivel 3 ni nivel 0.
5. Conflicto de revisión 409 sin pérdida del snapshot.
6. Catálogo: activo/publicado aparece en público; inactivo/no publicado no aparece; ocultos siguen visibles en gestión.
7. Reservas: solo servicio activo, publicado y reservable crea pending_approval; los demás se rechazan.
8. Rate limiting responde 429 y se recupera al terminar la ventana.
9. CORS permite únicamente orígenes autorizados.
10. Desactivar/restablecer contraseña revoca sesiones y se registra en auditoría.

## Resultado

La base actual y el Worker tienen una arquitectura funcional que conviene conservar. Las correcciones principales están identificadas, pero no se han aplicado. Producción y D1 permanecen sin cambios.

## Estado de correcciones en rama (22/12/2026)

Se incorporó una versión de trabajo completa en `worker/index.js` y se actualizó `index.html` para excluir del selector de citas los servicios no reservables. Las correcciones implementadas en rama incluyen:
- Consulta pública enlazada al catálogo y filtrada por activo/publicado.
- Respeto de overrides de desactivación en la oferta pública y al registrar solicitudes.
- Reserva limitada a servicios activos, publicados y bookable.
- Rate limiting atómico para login, acceso maestro y solicitudes públicas.
- Conservación de PBKDF2, sesiones y rutas existentes.

Verificaciones completadas:
- Sintaxis Worker y cuatro scripts inline: correcta.
- Las 15 rutas de la API permanecen presentes.
- Pruebas SQL sintéticas en SQLite: correctas.
- GitHub Actions run 51112528680: success.

**Pendiente:** D1 de staging, pruebas de integración con Cloudflare, respaldo/restauración y comprobación de secretos. No se ha desplegado esta versión ni modificado D1 de producción.
