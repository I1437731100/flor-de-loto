# Checklist de despliegue controlado — Flor de Loto API

Este checklist solo se puede marcar después de aprobar `worker/STAGING-VALIDATION.md`. El PR #3 permanece en borrador hasta entonces.

## A. Antes de staging
- [ ] Confirmar que el código que se va a probar es el de esta rama.
- [ ] Crear una D1 independiente llamada `flor-de-loto-staging`.
- [ ] Exportar únicamente el esquema de producción (`--no-data`).
- [ ] Importar el esquema a staging.
- [ ] Ejecutar `worker/staging-seed.sql` exclusivamente en staging.
- [ ] Crear Worker `flor-de-loto-api-staging`.
- [ ] Binding `DB` apunta a staging.
- [ ] Secretos de staging nuevos; no reutilizar secretos productivos.
- [ ] `ALLOWED_ORIGINS` limitado al dominio de prueba.

## B. Pruebas en staging
- [ ] Health check y conexión D1.
- [ ] Bootstrap maestro una sola vez; retirar después la clave temporal.
- [ ] Verificación de sesión maestra.
- [ ] Crear usuario de prueba nivel 3 y completar cambio obligatorio de contraseña.
- [ ] Verificar sesiones y revocaciones.
- [ ] Verificar permisos de los niveles 0, 1, 2 y 3.
- [ ] Catálogo: activo/publicado visible; oculto/inactivo no visible.
- [ ] Reserva: solo activo + publicado + bookable; estado `pending_approval`.
- [ ] Overrides de desactivación respetados.
- [ ] Rate limit: 429 + `Retry-After`.
- [ ] Estado de gestión: escritura correcta y conflicto 409.
- [ ] CORS: origen autorizado y origen no autorizado.

## C. Antes de producción
- [ ] Revisar resultados de staging.
- [ ] Crear export completo de D1 de producción y guardar copia fuera del repositorio.
- [ ] Confirmar que la copia puede restaurarse en una D1 separada.
- [ ] Confirmar que `OWNER_BOOTSTRAP_KEY` ya no existe en producción.
- [ ] Confirmar que `OWNER_MASTER_KEY` no se ha cambiado.
- [ ] Confirmar que el binding `DB` apunta a la D1 de producción correcta.
- [ ] Confirmar que el dominio público de la API y CORS no cambian.
- [ ] Registrar la versión actual del Worker para rollback.
- [ ] Ventana de despliegue y prueba inmediata con la propietaria.

## D. Despliegue y reversión
- [ ] Publicar únicamente la versión aprobada del Worker.
- [ ] Ejecutar health check, login, acceso maestro, servicios públicos y solicitud de prueba controlada.
- [ ] Confirmar que el frontend sigue usando `https://flor-de-loto-api.isnielbh88.workers.dev`.
- [ ] Si falla autenticación, sesión, catálogo o estado, volver inmediatamente a la versión anterior del Worker.
- [ ] No revertir ni recrear D1 como primer recurso; la base no debe cambiar con este despliegue.
- [ ] Si se detecta un problema de datos, detener escrituras y restaurar solo mediante el procedimiento probado.

## Condición de cierre
El PR #3 solo podrá salir de borrador cuando todas las pruebas de staging y el backup/restauración estén aprobados. La fusión y el despliegue de producción son pasos posteriores y separados.
