# Flor de Loto · tres interfaces HTML offline-first

Esta carpeta contiene tres accesos diferenciados para el salón. Se publican bajo `/gestion/`, se abren desde Android o computadoras con navegador HTTPS y no sustituyen la web pública existente.

## Entradas

- `clientas.html`: web pública, catálogo de servicios, solicitudes de citas, alta VIP, inicio de sesión y recuperación asistida.
- `app-equipo.html`: inicio del personal y acceso con contraseña.
- `equipo-operaciones.html`: inicio y cierre de servicios, observaciones y consumo de inventario.
- `equipo-agenda.html`, `equipo-clientas.html`, `equipo-inventario.html`: vistas operativas de consulta para el equipo.
- `direccion.html`: inicio de la propietaria.
- Las páginas originales de caja, agenda, clientas, servicios, inventario, equipo e informes forman la interfaz de Dirección.

No se requiere APK ni tienda de aplicaciones. El Service Worker conserva las páginas y los datos se guardan primero en IndexedDB.

## Separación local

Se utilizan bases IndexedDB independientes por perfil:
- Dirección: `flor-de-loto-gestion-v1`.
- Equipo: `flor-de-loto-equipo-v1`.
- Clientas: `flor-de-loto-clientas-v1`.

El personal recibe del servidor solo el catálogo operativo, agenda, clientas básicas, existencias y sus órdenes de trabajo. No recibe el estado de caja ni los informes financieros. La autorización real se aplica también en el Worker; ocultar enlaces no es una barrera de seguridad.

## Trabajo offline

- Dirección conserva el mecanismo de revisión de FL Core para detectar cambios remotos y evitar sobrescrituras.
- El personal registra inicios y cierres de servicio localmente. Al finalizar puede registrar productos consumidos.
- El token de sesión del personal/Dirección puede conservarse cifrado localmente con AES-GCM y una clave derivada de la contraseña mediante PBKDF2. No se guarda la contraseña en claro.
- Las operaciones pendientes se envían al recuperar conexión mediante lotes idempotentes y control de revisión. Si hay conflicto, los datos locales se conservan.
- Clientas pueden dejar solicitudes de cita en cola local con un identificador idempotente; al volver Internet se reintentan sin duplicar la solicitud. Dirección puede revisarlas desde Agenda; primero registra la cita manualmente en la agenda y luego marca la solicitud como atendida o la rechaza.
- Las contraseñas VIP no se almacenan localmente. El alta requiere conexión.

## VIP y cuentas del equipo

El backend incluye:
- Registro VIP con contraseña PBKDF2 y estado inicial `pending_approval`.
- Aprobación o rechazo manual desde Dirección. La propietaria debe verificar la identidad antes de aprobar.
- Inicio y cambio de contraseña VIP; recuperación asistida con contraseña temporal, revocación de sesiones y cambio obligatorio al entrar.
- Creación de cuentas de trabajadoras/gestión con contraseña temporal, cambio obligatorio, desactivación, reactivación y revocación de sesiones.
- Registro de lotes de operaciones y auditoría consultable por Dirección.
- Límites de frecuencia para registro, inicio de sesión, recuperación y solicitudes públicas.

La recuperación VIP no envía correos ni SMS automáticamente. La propietaria verifica la identidad y entrega la contraseña temporal por un canal privado.

## Backend y estado de despliegue

- El código fuente del Worker está versionado en `backend/flor-de-loto-api.js`.
- La migración está en `backend/migrations/0001-vip-staff.sql`.
- Los endpoints nuevos se desplegaron en el Worker de staging `flor-de-loto-api-staging`, conectado a la base de datos `flor-de-loto-staging`.
- El Worker de producción y su base de datos no se han modificado. No fusionar ni habilitar cuentas reales hasta completar las pruebas y revisar la migración de producción.
- La vista previa de Pages usa el API de staging; no introducir datos personales reales en ella.

## Pendientes antes de producción

- Ejecutar y aprobar las pruebas automatizadas de interfaz y API.
- Revisar el comportamiento de sincronización idempotente con varias trabajadoras y dispositivos simultáneos.
- Completar copias de seguridad cifradas, exportación, restauración y retención de auditoría.
- Probar en teléfonos Android reales, modo avión, reinicio del dispositivo, actualización de Service Worker y recuperación tras conflictos.
- Revisar privacidad, consentimiento, conservación y eliminación de datos.

## Desarrollo y pruebas

```bash
npm install
npm run serve
npm test
npm run test:sim
npm run test:api
```
