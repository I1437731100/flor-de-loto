# Flor de Loto — Worker API

Este directorio documenta el contrato y el plan de validación del Worker que consume el frontend. **No contiene todavía una implementación de reemplazo**: el código literal del Worker desplegado no está disponible en este repositorio ni se ha recuperado del chat anterior.

## Entorno existente

- Binding D1: `DB`.
- Secretos conocidos: `OWNER_MASTER_KEY` y `OWNER_BOOTSTRAP_KEY` (este último solo durante inicialización controlada).
- Base existente: `flor-de-loto-db`.
- API configurada en frontend: `https://flor-de-loto-api.isnielbh88.workers.dev`.
- Rama de trabajo: `audit/flor-de-loto-2026-12-22`.

No crear otra base ni cambiar el binding, los secretos o el host de API como parte de una prueba documental.

## Estado de la auditoría D1

Resultados de consultas de solo lectura recibidos el 22/12/2026:

- Usuarios activos: `owner-master` nivel 0 y `Maribel` nivel 3.
- Niveles definidos: 0 Propietario maestro, 1 Personal, 2 Gestión, 3 Propietaria.
- Maribel tiene `must_change_password = 1`.
- Catálogo: el usuario informó 71 de 71.
- Servicios: 71 total, 71 activos y 71 con `catalog_id`.
- `management_state`: revisión 1, 920 bytes.
- Sesiones: 10 registradas, 4 revocadas; las 6 restantes requieren comprobar expiración.

No se han consultado ni compartido hashes, contraseñas, tokens o valores de `system_settings`. No se ha realizado ninguna escritura en D1.

## Contrato

Consultar [CONTRATO-COMPATIBILIDAD.md](./CONTRATO-COMPATIBILIDAD.md) para las rutas HTTP, campos consumidos por el frontend, esquema conocido, resultados y restricciones de seguridad.

## Plan de validación antes de publicar

1. Recuperar y revisar el Worker literal que está desplegado.
2. Identificar el algoritmo exacto de hash de contraseñas, formato de token, expiración y revocación.
3. Revisar autorización en servidor para cada ruta; no confiar en los controles visuales del HTML.
4. Obtener backup de D1 y verificar restauración.
5. Crear entorno de pruebas independiente con esquema equivalente y datos ficticios.
6. Ejecutar pruebas:
   - login de usuaria y cambio obligatorio de contraseña;
   - sesión maestra separada de la cuenta propietaria;
   - expiración, logout y revocación;
   - permisos Personal / Gestión / Propietaria;
   - CRUD de usuarios y restablecimiento de contraseña temporal;
   - lectura y escritura de `management_state`, incluyendo conflicto 409 y preservación de propiedades desconocidas;
   - catálogo de gestión y servicios públicos;
   - sitio público, galería y solicitud de reserva pendiente;
   - CORS, límites de solicitudes y registro de auditoría.
7. Comparar resultados con el frontend actual.
8. Publicar solo con pruebas aprobadas, backup comprobado y procedimiento de reversión.

## Prohibiciones durante la auditoría

- No desplegar un Worker reconstruido por conjetura.
- No ejecutar el SQL de carga del catálogo: D1 ya contiene el catálogo y los 71 servicios están vinculados.
- No cambiar ni reinicializar usuarios, contraseñas, sesiones o claves maestras.
- No borrar ni truncar tablas.
- No modificar `main` ni producción antes de cerrar la validación.
