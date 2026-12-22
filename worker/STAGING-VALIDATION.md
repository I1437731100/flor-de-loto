# Pruebas de staging Cloudflare — Flor de Loto

**Objetivo:** validar el Worker nuevo contra una D1 independiente, sin copiar datos personales ni modificar producción.

## 1. Crear una D1 separada

En Cloudflare Dashboard:
1. Abrir **D1 SQL Database**.
2. Seleccionar **Create Database**.
3. Nombre recomendado: `flor-de-loto-staging`.
4. No seleccionar ni reutilizar `flor-de-loto-db`.

Guía oficial: https://developers.cloudflare.com/d1/get-started/

## 2. Exportar solo el esquema de producción

**Opción desde el propio Dashboard (sin instalar programas):** en el SQL Console de `flor-de-loto-db`, ejecutar esta única consulta de solo lectura:

```sql
SELECT sql
FROM sqlite_master
WHERE type IN ('table', 'index')
  AND name NOT LIKE 'sqlite_%'
  AND name NOT LIKE '_cf_%'
  AND sql IS NOT NULL
ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END, name;
```

Devuelve las instrucciones `CREATE TABLE` y `CREATE INDEX`, no las filas de datos. Copiar los resultados y ejecutarlos en el SQL Console de `flor-de-loto-staging`. No incluir tablas internas `_cf_*`. Si alguna instrucción falla, detenerse y revisar el error; no ejecutar comandos `DROP`.

Si se dispone de Wrangler en una computadora:

```bash
npx wrangler d1 export flor-de-loto-db --remote --output=./flor-de-loto-schema.sql --no-data
```

**Importante:** usar `--no-data`. No exportar ni importar clientes, contraseñas, hashes, sesiones, reservas ni datos económicos reales.

La exportación solo de esquema está documentada aquí:
https://developers.cloudflare.com/d1/best-practices/import-export-data/

## 3. Importar el esquema a staging

```bash
npx wrangler d1 execute flor-de-loto-staging --remote --file=./flor-de-loto-schema.sql
```

Si el comando informa que algún objeto ya existe, detenerse y revisar el resultado; no ejecutar sentencias destructivas para “limpiar”.

## 4. Preparar datos sintéticos mínimos

En el SQL Console de la D1 de staging, insertar los niveles de acceso (solo si no existen):

```sql
INSERT OR IGNORE INTO access_levels (level, name, description) VALUES
(0, 'Propietario maestro', 'Acceso exclusivo'),
(1, 'Personal', 'Acceso operativo'),
(2, 'Gestion', 'Administracion'),
(3, 'Propietaria', 'Administracion general');
```

Después de importar el esquema exacto, ejecutar el archivo `worker/staging-seed.sql` únicamente en `flor-de-loto-staging`. Contiene cuatro servicios ficticios para comprobar publicado/no publicado, activo/inactivo y bookable/no bookable; no crea usuarios ni contiene datos personales. La carga fue validada con SQLite en memoria contra las columnas y restricciones conocidas. Si el esquema exportado difiere, detenerse y ajustar el seed antes de ejecutarlo.

## 5. Crear un Worker de staging

Crear un Worker independiente llamado `flor-de-loto-api-staging` y publicar el código de `worker/index.js` de esta rama.

Configurar:
- Binding D1 con nombre exacto `DB`, apuntando exclusivamente a `flor-de-loto-staging`.
- Secretos nuevos y exclusivos de staging: `OWNER_MASTER_KEY` y `OWNER_BOOTSTRAP_KEY`. No reutilizar secretos de producción.
- `ALLOWED_ORIGINS` limitado al dominio de prueba.
- No conectar el Worker de staging con `flor-de-loto-db`.

La guía oficial muestra cómo agregar un binding D1 desde el Dashboard:
https://developers.cloudflare.com/d1/best-practices/remote-development/

## 6. Pruebas de aceptación

1. `GET /health` devuelve base conectada.
2. `POST /owner/bootstrap` inicializa el propietario maestro de staging una sola vez.
3. Retirar `OWNER_BOOTSTRAP_KEY` de staging tras inicializar.
4. `POST /owner/verify` y `GET /owner/me` funcionan con el secreto de staging.
5. Crear una cuenta de prueba nivel 3 desde `POST /users`; no usar Maribel.
6. Confirmar `must_change_password = true`, cambiar la clave y comprobar que la sesión actual continúa y las demás se revocan.
7. Comprobar permisos de niveles 1, 2, 3 y 0.
8. Confirmar que solo los servicios activos y publicados aparecen en público.
9. Confirmar que solo servicios activos, publicados y `bookable = 1` aceptan solicitudes.
10. Confirmar que una solicitud queda en `pending_approval`, nunca como cita confirmada.
11. Obtener una revisión de `/management/state`; guardar una vez y repetir el PUT con la revisión antigua: la segunda petición debe responder 409.
12. Superar el umbral de pruebas del rate limiter y confirmar HTTP 429 + `Retry-After`.
13. Probar CORS con origen permitido y origen no permitido.

## 7. Producción queda bloqueada hasta completar

- Backup de D1 de producción verificado.
- Prueba de restauración completada en una base separada.
- Pruebas de integración de staging aprobadas.
- Confirmación de que `OWNER_BOOTSTRAP_KEY` ya no existe en producción.
- Revisión final del PR #3 y plan de reversión.

**No se debe fusionar ni desplegar por el solo hecho de que CI esté verde.** CI solo valida sintaxis, contratos estáticos y consultas sintéticas SQLite; no demuestra compatibilidad operacional con Cloudflare.
