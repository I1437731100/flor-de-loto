
# FL Gestión · tres interfaces HTML offline-first

Primera entrega técnica de la aplicación de gestión para Flor de Loto. Se integra como ruta `/gestion/` del mismo sitio que contiene la web pública, sin sustituir ni modificar el `index.html` principal.

## Productos incluidos

- PWA instalable con icono propio y caché de los módulos.
- Tres entradas HTML diferenciadas: `clientas.html`, `app-equipo.html` y `direccion.html`.
- Módulos operativos compartidos: Citas, Clientas, Operaciones, Servicios e Inventario para el equipo; Caja, Servicios, Inventario, Equipo e Informes para Dirección.
- Entrada pública de clientas con acceso a la web y solicitud de citas.
- Base de datos local IndexedDB compartida entre pantallas.
- Cola de cambios pendientes y sincronización manual con el contrato existente de FL Core.
- Proyecto Capacitor preparado para compilar una APK Android de prueba.
- Simulaciones automatizadas con Playwright y Node.

## Ejecutar localmente

Desde esta carpeta:

```bash
npm install
npm run serve
```

Abrir `http://127.0.0.1:4173/gestion/`.

Para pruebas:

```bash
npx playwright install --with-deps chromium
npm test
npm run test:sim
```

## Instalación PWA

Publicar la carpeta `gestion/` bajo HTTPS. Abrir `/gestion/` desde Chrome en Android y elegir «Instalar aplicación» o «Añadir a pantalla de inicio». La primera carga debe completarse con conexión para almacenar la carcasa offline.

## APK de prueba

El workflow prepara primero un directorio `www/` con solo los ocho HTML, JavaScript, CSS, Service Worker, manifiesto e icono; excluye dependencias, pruebas y documentación del APK. Después compila `android/app/build/outputs/apk/debug/app-debug.apk` y lo publica como artefacto descargable. Es un APK debug firmado con la clave de depuración de Android, adecuado para pruebas controladas, no para distribución comercial. Una APK release requiere una clave de firma privada protegida como secreto del repositorio.

## Contrato de sincronización detectado

La web final contiene un cliente FL Core que usa:

- `POST /auth/login` con `username`, `password` y `device_label`.
- `GET /management/state` con `Authorization: Bearer <token>`.
- `PUT /management/state` con `{ revision, state }`.

La nueva aplicación guarda su espacio de datos en `state.flPwa`, preservando las demás propiedades del estado compartido. Antes de escribir, compara la copia remota con la última copia base; ante divergencia no sobrescribe: conserva los datos locales y muestra conflicto.

El Worker de producción permite CORS únicamente desde el origen oficial `https://flor-de-loto-d0q.pages.dev`. La aplicación desactiva deliberadamente el login y la sincronización en cualquier vista previa (`*.pages.dev` con alias de rama) para impedir que pruebas experimentales accedan a datos reales. La APK detecta el runtime nativo y usa el puente `CapacitorHttp` habilitado en su configuración; este transporte debe probarse en un Android físico antes de la puesta en producción.

## Límites de esta versión

- Las operaciones locales se guardan en IndexedDB; no necesitan Internet.
- La navegación separa las interfaces, pero la autorización real debe aplicarse en el servidor; no basta con ocultar enlaces o campos.
- La solicitud pública de cita usa el endpoint existente y queda pendiente de aprobación. El registro de cuenta VIP todavía requiere endpoints específicos de alta, verificación, inicio de sesión, recuperación y aprobación; la interfaz no guarda contraseñas.
- FL Equipo ya dispone de un registro local inicial de inicio de servicio; el endpoint de sincronización limitada por trabajadora y la asignación de citas deben implementarse antes de usarlo en producción.
- El almacenamiento local no equivale a un respaldo seguro: falta implementar exportación cifrada y restauración controlada.
- La PWA cachea sus ocho pantallas y recursos.
- La sincronización requiere sesión online válida y un Worker operativo.
- Los roles se registran para planificación, pero la autorización de servidor debe completarse y probarse antes de producción.
- No se ha habilitado el registro de cuentas VIP ni pagos de clientas.
- No se promete sincronización en segundo plano de Android; se ofrecen sincronización manual y al recuperar conexión.
- La caja no debe usarse como libro oficial hasta validar cierres, moneda, auditoría y concurrencia en FL Core.

## Simulaciones cubiertas

1. Carga del mes ficticio.
2. Persistencia después de recargar.
3. Registro de cobro offline.
4. Separación de CUP y USD.
5. Detección de cita confirmada en el mismo horario.
6. Detección de cambio remoto antes de sobrescribir.
