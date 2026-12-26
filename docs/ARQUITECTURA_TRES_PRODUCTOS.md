# Flor de Loto — Arquitectura de tres productos

**Estado:** propuesta técnica de transición, rama aislada.  
**Fecha:** 26/12/2026.  
**No es autorización de despliegue ni de migración de datos.**

## 1. Decisión de producto

Flor de Loto se organizará como tres productos instalables/publicables que comparten dominio, reglas y backend, pero tienen superficies y credenciales separadas:

1. **Web pública:** sitio de presentación, catálogo publicado, galería autorizada, contacto y solicitudes de reserva. No ofrece enlaces, botones, formularios ni rutas de entrada a Gestión.
2. **FL Gestión APK:** aplicación Android para operación cotidiana. Debe registrar y consultar los datos autorizados sin Internet, persistirlos en SQLite y sincronizar operaciones posteriormente.
3. **FL Dirección EXE:** aplicación de escritorio Windows para la propietaria. Proporciona dirección y control integral, con almacenamiento local, funcionamiento sin conexión y sincronización.

La web pública no se convierte en un cliente administrativo. Los clientes Android/Windows se autentican por separado y sus autorizaciones se verifican en backend.

## 2. Diagrama lógico

```text
VISITANTES
   |
   v
WEB PÚBLICA (Cloudflare Pages)
   |  API pública de lista blanca
   v
WORKER API CENTRAL ---- D1 CENTRAL
   ^                         ^
   | API autenticada         | operaciones validadas
   |                         |
FL GESTIÓN APK          FL DIRECCIÓN EXE
SQLite local            SQLite local
cola de operaciones     cola de operaciones
   <---- LAN opcional ---->
```

La comunicación LAN es un canal de transporte opcional entre equipos de confianza, no una autoridad de permisos. Toda operación recibida se valida y audita; cuando sea posible, el servidor central conserva la autoridad final sobre conflictos y autorizaciones.

## 3. Responsabilidades

### Web pública
- Mostrar solo servicios y contenido marcados como activos y publicados.
- Enviar solicitudes públicas con identificador idempotente.
- No consultar `/management/state`, endpoints de dirección, usuarios internos, caja, clientas privadas, inventario ni auditoría.
- No incluir credenciales administrativas ni código de acceso a FL Gestión.
- No depender de que una ruta privada esté oculta: la API debe rechazarla igualmente.

### APK
- Operaciones diarias permitidas por identidad, rol y permisos granulares.
- SQLite local; cifrado de datos sensibles y credenciales/sesiones protegidas por mecanismos nativos.
- Registro transaccional local antes de confirmar visualmente una operación al usuario.
- Bandeja de salida duradera, reintentos y estado por operación.
- No concede permisos ni altera las reglas de autorización mientras está offline.

### EXE
- Administración integral de la propietaria.
- SQLite local para continuidad de trabajo y lectura/escritura local autorizada.
- Panel de sincronización, conflictos, copias y restauración.
- Herramientas de administración, informes y auditoría.
- Instalador y actualizador que preservan datos locales y permiten recuperación.

### Backend
- Autenticación, sesiones revocables, permisos por usuario/módulo/acción.
- API pública y API privada separadas.
- Validación de negocio, control de concurrencia, idempotencia, auditoría y sincronización.
- No aceptar escrituras arbitrarias de snapshots globales como contrato definitivo.
- Migraciones aditivas, versionadas y verificadas.

## 4. Tecnologías propuestas

| Componente | Base tecnológica | Observaciones |
|---|---|---|
| Web | HTML/CSS/JS existente + Cloudflare Pages | Mantener carga ligera y sin dependencia administrativa |
| APK | Capacitor + Android + SQLite | Reutilizar la línea Capacitor existente; verificar SQLite nativo y cifrado antes de adoptarlo |
| EXE | Tauri + SQLite | Aplicación Windows de escritorio, menor superficie que empaquetar un navegador completo |
| Dominio compartido | TypeScript/JavaScript | Validaciones, modelos, reglas e identificadores comunes |
| API | Cloudflare Workers | Mantener D1 como autoridad central online |
| Persistencia central | Cloudflare D1 | Separar entornos y aplicar migraciones controladas |

Las tecnologías son la decisión objetivo. La viabilidad de cada dependencia, instalación y compilación debe verificarse en el entorno real de desarrollo y en Cuba antes de adoptarla definitivamente.

## 5. Estructura objetivo del repositorio

La estructura se introduce gradualmente. No mover el `index.html` raíz ni cambiar la raíz de Pages en esta fase: Pages publica actualmente desde la raíz y moverlo sin cambiar y probar el despliegue podría romper la web pública.

```text
apps/
  web-publica/
  gestion-android/
  direccion-windows/
shared/
  domain/
  business-rules/
  permissions/
  validation/
  synchronization/
backend/
  worker/
  routes/
  authentication/
  public-api/
  management-api/
database/
  schema/
  migrations/
  seeds/
tests/
  web/
  android/
  windows/
  api/
  offline/
  synchronization/
docs/
  architecture/
  security/
  installation/
  synchronization/
```

Durante la transición se conservan las rutas existentes `index.html`, `worker/`, `database/`, `backend/` y `gestion/`. Se documenta su destino; no se hacen movimientos masivos ni se duplican implementaciones como si ya fueran módulos consolidados.

## 6. Reglas de seguridad

- Nivel 0 técnico: bootstrap/mantenimiento técnico estrictamente delimitado; no es propietaria y no tiene acceso operativo permanente.
- Nivel 1 personal operativo: permisos individuales y explícitos.
- Nivel 2 gestión: funciones delegadas.
- Nivel 3 propietaria: autoridad operativa final.
- Denegar por defecto; validar permisos en cada endpoint, no solo en la interfaz.
- La app offline conserva la identidad/alcance conocido, pero las acciones que requieren autorización central quedan pendientes de validación.
- La revocación y los cambios de permisos se propagan al reconectar. Las sesiones locales tienen expiración y bloqueo.
- Los movimientos económicos confirmados no se borran; se corrigen mediante reversión o ajuste auditado.
- No guardar contraseñas en claro ni secretos de servidor en APK/EXE.

## 7. Protección de los entornos

- No alterar producción durante esta reorganización.
- Mantener producción y staging separados y documentar diferencias reales de esquema.
- No ejecutar migraciones hasta contar con backup verificable, restauración probada, revisión de compatibilidad y aprobación específica.
- No fusionar ramas de release en bloque; seleccionar y revisar cambios por archivo/módulo.
- Mantener Pages con su ruta raíz actual hasta tener un cambio de publicación probado en preview.

## 8. Criterios de aceptación arquitectónica

1. La web no contiene punto de entrada a Gestión y la API pública no expone datos privados.
2. APK y EXE trabajan sin Internet, guardan transacciones localmente y sobreviven a reinicios.
3. La sincronización reintenta sin duplicar operaciones.
4. La sincronización LAN no requiere Cloudflare ni Internet, y no elude los permisos.
5. Conflictos y fallos quedan visibles y recuperables.
6. Backup y restauración se prueban en un entorno separado.
7. El instalador EXE y las actualizaciones conservan la base local.
8. Existe trazabilidad de usuario, dispositivo, operación y resultado.
9. CI ejecuta pruebas específicas de los tres productos y backend.

## 9. Fuera del alcance de esta fase

No se han creado APK/EXE, no se ha cambiado el HTML público, no se ha movido código, no se ha creado ni ejecutado una migración SQL, no se ha desplegado ningún Worker/Pages y no se han modificado datos de D1.
