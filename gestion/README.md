# Flor de Loto · interfaces HTML offline-first

Esta carpeta añade las interfaces privadas de FL Gestión bajo `/gestion/`. No sustituye el sitio público ni modifica su página principal.

## Entradas

- `clientas.html`: acceso a la web pública y solicitud de citas.
- `app-equipo.html`: área de trabajo de las trabajadoras.
- `direccion.html`: panel de administración de la propietaria.
- `operaciones.html`: registro local de inicio y cierre de servicios, con consumo de inventario.

Las pantallas existentes de agenda, clientas, servicios, inventario, caja, equipo e informes se reutilizan agrupadas según el perfil.

## Uso

Publicar la carpeta bajo el mismo origen HTTPS del sitio. Desde Android o una computadora, abrir la URL correspondiente con un navegador moderno. No se requiere APK ni instalación desde una tienda. La PWA guarda su carcasa y los datos locales mediante Service Worker e IndexedDB.

## Persistencia y sincronización

- Los registros de gestión y las operaciones se guardan primero en IndexedDB en el dispositivo.
- Las solicitudes de cita de clientas pueden quedar en cola local y enviarse cuando vuelva Internet.
- El endpoint público existente recibe las solicitudes y las deja pendientes de aprobación; no confirma citas automáticamente. FL Equipo registra localmente inicio/cierre de servicios y descuento de existencias.
- La sincronización de Dirección usa el contrato actual de FL Core y control de revisión para evitar sobrescribir cambios remotos.
- La sincronización específica de FL Equipo todavía debe implementarse como endpoint limitado por trabajadora. No se debe conceder al equipo acceso a `/management/state`.
- Los datos locales permanecen en el dispositivo mientras no se confirme una sincronización; el indicador de pendiente no equivale a respaldo.

## Alta VIP

El Worker actual no contiene todavía endpoints de registro, inicio de sesión, recuperación y aprobación de cuentas VIP. Por seguridad, la interfaz no almacena contraseñas ni presenta una solicitud como cuenta creada. El flujo VIP se completará en el backend antes de habilitarlo a clientas reales.

## Seguridad y estado

La separación de enlaces mejora la experiencia, pero ocultar módulos en HTML no constituye autorización. Antes de uso real deben completarse y probarse:
- autorización por rol y por operación en el servidor;
- acceso offline tras autenticación previa y bloqueo local;
- cifrado de datos locales y de las copias de seguridad;
- exportación, restauración y auditoría de acciones offline;
- sincronización de operaciones del equipo con idempotencia y resolución de conflictos;
- pruebas multi-dispositivo, pérdida de conexión y recuperación.

Esta rama es una versión de validación. No introducir datos personales reales ni utilizarla como caja oficial hasta cerrar esas tareas.

## Desarrollo local

```bash
npm install
npm run serve
npm test
npm run test:sim
```
