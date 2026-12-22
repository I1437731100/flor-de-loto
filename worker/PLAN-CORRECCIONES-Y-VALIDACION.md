# Preparación de correcciones y diagnóstico D1 — Flor de Loto
Fecha: 2026-12-22
Rama: `audit/flor-de-loto-2026-12-22`

Este documento acompaña la auditoría estática del Worker. Las consultas SQL son de solo lectura y están separadas para evitar el error de SQLite `too many terms in compound SELECT`.

## Orden de validación

1. Ejecutar `worker/diagnostico-readonly.sql` consulta por consulta, nunca todo el bloque como una sola consulta.
2. Confirmar que cada fila de `services` tiene un `catalog_id` válido.
3. Revisar la distribución de `active`, `published` y `bookable` en el catálogo.
4. Comprobar las sesiones vigentes por fecha; no borrar ni revocar sesiones manualmente.
5. Confirmar en Cloudflare que el secreto temporal `OWNER_BOOTSTRAP_KEY` ya fue retirado. No copiar secretos al chat.

## Política de publicación propuesta

La web pública solo debe recibir servicios que cumplan simultáneamente:
- `services.active = 1`
- `fl_services_catalog.active = 1`
- `fl_services_catalog.published = 1`

La respuesta debe incluir booleanos JSON explícitos `active: true` y `published: true`, porque el frontend comprueba esos campos con comparaciones estrictas.

El editor privado debe seguir pudiendo consultar los servicios ocultos para administrarlos.

## Política de reservas propuesta

Una solicitud pública solo debe insertarse cuando el servicio enviado:
- corresponde a un `services.id` válido;
- tiene un `catalog_id` enlazado;
- está activo en ambas tablas;
- está publicado;
- tiene `bookable = 1`.

La respuesta exitosa sigue siendo `pending_approval`; nunca confirma una cita ni revela disponibilidad.

## Política de limitación de frecuencia propuesta

Usar `api_rate_limits` con una clave SHA-256 derivada de endpoint + IP entregada por Cloudflare; no almacenar la IP en claro. Umbrales iniciales conservadores:
- login: 20 intentos / 15 minutos / IP;
- verificación maestra: 12 intentos / 15 minutos / IP;
- solicitudes públicas: 30 solicitudes / hora / IP.

Responder HTTP 429 con `Retry-After`. No bloquear la IP completa durante periodos largos; los salones y clientes pueden compartir redes móviles/NAT.

## No hacer

- No cambiar el formato PBKDF2 ni el hash de las cuentas.
- No alterar las cuentas `owner-master` o `Maribel`.
- No ejecutar el SQL del catálogo de servicios.
- No modificar datos de producción durante la revisión.
- No desplegar un Worker sin una copia de seguridad D1 y una prueba de restauración.

## Estado

Preparación documental y consultas de diagnóstico. Todavía no se ha aplicado ningún cambio en el Worker desplegado ni en D1.


## Avance de implementación (22/12/2026)

- Worker completo versionado en `worker/index.js`.
- Frontend actualizado para no ofrecer servicios con `bookable = false`.
- Sintaxis JavaScript del Worker y de los cuatro scripts inline del HTML verificada.
- Pruebas SQLite en memoria con datos sintéticos: consulta de catálogo, exclusión de no publicados/inactivos, validación de bookable y UPSERT del rate limiter.
- 15 rutas del contrato comprobadas estáticamente.
- Informe detallado: `worker/TEST-RESULTADOS-2026-12-22.md`.

Estas pruebas no sustituyen una D1 de staging. No se ha desplegado ni ejecutado escritura en producción.
