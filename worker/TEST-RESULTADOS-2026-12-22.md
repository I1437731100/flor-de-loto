# Resultados de pruebas estáticas y de humo — Flor de Loto
Fecha: 2026-12-22
Rama: `audit/flor-de-loto-2026-12-22`

## Resultado general

GitHub Actions ejecutó el workflow `Flor de Loto checks` y terminó con `success`. Los pasos de comprobación estática y pruebas SQLite finalizaron correctamente. Run ID: `51112528680`.

**APROBADO EN PRUEBAS LOCALES**

No equivale a una prueba contra Cloudflare ni autoriza desplegar sobre producción.

## Pruebas ejecutadas

| Prueba | Resultado | Alcance |
|---|---|---|
| Sintaxis de `worker/index.js` | Correcta | Compilación sintáctica JavaScript |
| Sintaxis de scripts de `index.html` | 4 de 4 correctos | Los cuatro bloques inline se compilaron |
| Rutas del contrato | 15 de 15 presentes | Revisión estática del Worker |
| Consulta de catálogo público | Correcta | SQLite en memoria con datos sintéticos |
| Exclusión de catálogo no publicado | Correcta | SQLite en memoria |
| Exclusión de catálogo inactivo | Correcta | SQLite en memoria |
| Elegibilidad de reserva | Correcta | Solo activo + publicado + bookable |
| UPSERT de rate limiting | Correcto | SQLite en memoria; contador progresivo |
| Conservación de PBKDF2 | Confirmada estáticamente | Se conserva esquema y verificador del Worker compartido |
| Revisión compare-and-swap | Presente | Revisión estática del SQL |

## Correcciones aplicadas en la rama

1. Se versionó una implementación completa del Worker en `worker/index.js`, preservando las rutas de autenticación, sesión maestra, usuarios, estado, servicios, sitio, galería y reservas.
2. `GET /public/services` enlaza `services.catalog_id` con `fl_services_catalog.id`, respeta actividad/publicación y devuelve los booleanos explícitos `active`, `published` y `bookable`.
3. Los overrides de gestión que desactivan un servicio también lo ocultan de la oferta pública.
4. `POST /public/booking-requests` exige servicio operativo, catálogo activo, publicado y reservable; también respeta el override de desactivación.
5. Login, verificación maestra y solicitudes públicas usan `api_rate_limits` con ventanas atómicas y respuesta HTTP 429 + `Retry-After`.
6. El formulario público solo ofrece servicios reservables.
7. Se mantuvo el tipo numérico de `active` en el endpoint privado de gestión para no alterar la lógica existente del editor.

## Umbrales de rate limiting

- Login: 20 intentos por IP en 15 minutos.
- Verificación maestra: 12 intentos por IP en 15 minutos.
- Solicitudes de cita: 30 por IP en una hora.

La clave persistida es SHA-256 de endpoint + IP de Cloudflare; no se almacena la IP en claro. Los umbrales deben revisarse tras observar uso real, especialmente por redes móviles compartidas.

## Limitaciones pendientes antes del despliegue

- No se ha ejecutado el Worker contra una D1 de pruebas real.
- No se ha probado el login con cuentas existentes en Cloudflare.
- No se ha validado el flujo de cambio obligatorio de contraseña con una cuenta de prueba.
- No se ha comprobado visualmente si `OWNER_BOOTSTRAP_KEY` ya fue retirado.
- No se ha realizado backup ni prueba de restauración de la D1 real.
- No se ha desplegado ni modificado el Worker de producción.
- No se han escrito, borrado ni actualizado filas en la D1 del salón.

## Siguiente paso seguro

Crear o disponer de una D1 de staging con el mismo esquema, cargar datos sintéticos (nunca copiar hashes o datos personales reales), vincularla a un Worker de staging y ejecutar las pruebas de integración. Después de aprobarlas, respaldar D1 de producción, verificar restauración y planificar un despliegue controlado con reversión.


## Nota sobre la última ampliación del CI

Después de la ejecución 51112528680, se amplió `scripts/test-worker-sqlite.py` para ejecutar también el seed real de staging y se añadió `workflow_dispatch`. La ampliación del seed fue comprobada por separado con SQLite en memoria; la nueva versión del workflow queda disponible para ejecución manual desde GitHub Actions. Por transparencia, esa última ampliación todavía no se registra como una segunda ejecución de GitHub Actions.
