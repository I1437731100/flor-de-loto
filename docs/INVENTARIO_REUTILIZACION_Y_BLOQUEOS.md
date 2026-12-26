# Inventario de reutilización y bloqueos de la app existente — Flor de Loto

**Fecha:** 26/12/2026  
**Fuente inspeccionada:** rama `release/fl-gestion-offline-2026-12-23`.  
**Método:** lectura de árbol y archivos de GitHub; no se modificó esa rama ni se ejecutaron pruebas ni llamadas de escritura contra servicios.

## 1. Inventario de repositorio

La rama release contiene 47 rutas en total: `.github/`, `backend/`, `gestion/`, `index.html` y README.

Dentro de `gestion/` hay 38 rutas: interfaces HTML por perfil, un `app.js` común (~62,7 KB), CSS, Service Worker, cuatro manifiestos, scripts de preparación, simulación y API, configuración Capacitor y una suite Playwright. El backend tiene `backend/flor-de-loto-api.js` (~60,3 KB) y una migración SQL `0001-vip-staff.sql`.

**No se encontraron en esa rama:**
- `gestion/package-lock.json` ni otro lockfile.
- Proyecto nativo `gestion/android/` ni Gradle wrapper.
- Código de aplicación Windows/Tauri/EXE.
- Workflow de compilación APK dentro del workflow dedicado de Gestión.

La configuración Capacitor declara `appId: cu.flordeloto.gestion`, `appName: FL Gestión`, `webDir: www`; el script `android:debug` espera que exista `gestion/android/gradlew`, pero esa carpeta no está versionada.

## 2. Componentes que pueden reutilizarse, sujetos a pruebas

| Componente | Ubicación | Evidencia actual | Condición antes de reutilizar |
| --- | --- | --- | --- |
| UI compartida por perfiles | `gestion/*.html`, `app.js`, `styles.css` | Tres perfiles: clientas, equipo y dirección; módulos de agenda, clientes, caja, servicios, inventario, equipo e informes | Separar paquetes/entradas de producto sin romper rutas ni permisos |
| Persistencia local | `gestion/app.js` | IndexedDB con bases separadas por perfil | No es SQLite. Diseñar migración de almacenamiento y probar exportación/restauración antes de sustituir |
| Offline shell | `gestion/sw.js` | Cache-first de recursos estáticos y fallback de navegación | Corregir lista de precache y probar instalación/actualización offline |
| Credenciales offline | `gestion/app.js` | Token serializado cifrado AES-GCM con clave derivada PBKDF2 | Revisar expiración, revocación, cambio de contraseña y datos personales en IndexedDB |
| API y reglas | `backend/flor-de-loto-api.js` | Auth, roles, catálogo público, reservas, VIP, workspace y lotes de operaciones | Verificar correspondencia con Worker realmente desplegado; fuente de esta rama no demuestra paridad con producción |
| Tests navegador | `gestion/tests/app.spec.mjs` | Pruebas de login, demo, caja offline, roles y operaciones de equipo | Ejecutar desde checkout limpio; añadir casos de reinicio, actualización, conflicto y pérdida de respuesta |
| Tests API | `gestion/scripts/test-api.mjs` | Pruebas de staging: health, CORS, VIP, reservas y duplicados | Aislar datos de prueba, ejecutar solo contra staging y comprobar limpieza/retención de datos QA |

## 3. Bloqueos críticos detectados

### B1 — El bundle Android omite páginas necesarias

`gestion/scripts/prepare-web.mjs` copia solo:
`index.html`, `agenda.html`, `clientes.html`, `caja.html`, `servicios.html`, `inventario.html`, `equipo.html`, `informes.html`, `app.js`, `styles.css`, `sw.js` y `manifest.webmanifest`.

Pero `gestion/sw.js` incluye en su precache otros archivos que sí existen en el repositorio y no se copian al bundle:
- `clientas.html`, `app-equipo.html`, `direccion.html`, `operaciones.html`;
- `equipo-operaciones.html`, `equipo-agenda.html`, `equipo-clientas.html`, `equipo-inventario.html`;
- `manifest-clientas.webmanifest`, `manifest-equipo.webmanifest`, `manifest-direccion.webmanifest`.

El Service Worker usa `cache.addAll(CORE)`; si esos recursos faltan en `www`, la instalación del precache puede fallar. **No generar APK antes de corregir el bundle y probar todos los perfiles offline.**

### B2 — La APK nativa apuntaría a producción por defecto

En `gestion/app.js`, `API_BASE` elige la API de producción cuando `IS_NATIVE` es true. Por tanto, una APK de prueba generada sin una estrategia explícita de entorno podría realizar login/operaciones contra producción. **Bloqueo:** crear selección de entorno explícita y segura; los builds QA deben usar staging y fallar cerrados si el entorno no está declarado. Nunca probar con datos reales por accidente.

### B3 — No hay entrega APK reproducible

No hay lockfile, proyecto Android ni Gradle wrapper en la rama. El workflow dedicado `.github/workflows/fl-gestion-ci.yml` ejecuta instalación, Playwright, simulación y API, pero no compila ni adjunta una APK. La configuración Capacitor por sí sola no es un proyecto instalable. **Bloqueo:** lockfile, Android project generado/versionado o reproducible, CI root-level y artefacto APK Debug; luego instalación física.

### B4 — Riesgo de reintento no idempotente en sincronización del personal

El cliente genera `batchId=id()` dentro de cada intento de `syncStaffNow()` y no persiste ese ID junto a la cola local. El servidor deduplica por `batch_id` en `staff_operation_batches`. Si el servidor aplica el lote pero la respuesta se pierde, el reintento del cliente puede crear otro ID; el servidor ya no reconocerá el lote anterior. La lógica de órdenes puede evitar algunos duplicados por ID de orden, pero el cierre/consumo puede quedar en conflicto y las operaciones pendientes permanecer retenidas. **Bloqueo:** persistir un ID estable por lote antes del primer envío, devolver estado de lote y probar pérdida de respuesta/reintento en staging.

### B5 — Persistencia local no es SQLite y debe proteger datos personales

La aplicación usa IndexedDB. La base del personal contiene nombres/teléfonos de clientas, citas, órdenes y existencias. El cifrado AES-GCM observado protege el token offline, no demuestra cifrado de todo el workspace. **Bloqueo:** modelo de amenaza, cifrado de datos locales, retención, bloqueo, revocación y backup cifrado antes de uso real.

### B6 — Modelo de sincronización de Dirección es snapshot global

Dirección sincroniza `flPwa` dentro de `management_state` como JSON y compara snapshots/revisión; no es aún una sincronización por entidades de caja, reservas, deudas, inventario, cierres y auditoría. **Bloqueo:** no convertir el snapshot en esquema definitivo ni ejecutar migración destructiva. Diseñar transición aditiva con compatibilidad hacia atrás.

### B7 — Validación Android/Windows incompleta

La suite Playwright cubre flujos de navegador simulados. No demuestra instalación APK, almacenamiento nativo, cámara, reinicio físico, ni operación en Windows. No hay proyecto EXE. **Bloqueo:** pruebas de dispositivo y Windows reales como condición de aceptación.

## 4. Mapa de transición recomendado

| Origen actual | Destino objetivo | Acción |
| --- | --- | --- |
| `gestion/*.html`, `app.js`, `styles.css` | `apps/gestion-android/` y `apps/direccion-windows/` | Reutilizar módulos por dominio, separar shell y permisos; no copiar como bloque único |
| IndexedDB y Service Worker | almacenamiento local de cada producto | Diseñar migración a SQLite cifrado y cache de recursos; preservar datos locales exportables |
| `backend/flor-de-loto-api.js` | `backend/` | Comparar con Worker desplegado; mantener API y rutas actuales compatibles hasta migración aprobada |
| `backend/migrations/0001-vip-staff.sql` | `database/migrations/` | Auditar contra producción y staging; no aplicar |
| Playwright y scripts | `tests/` por producto + CI | Separar browser, API, Android y Windows; lockfile y rutas de workflow reproducibles |
| No existe | `apps/direccion-windows/` | Crear después de cerrar contratos compartidos y pruebas verticales |

## 5. Orden seguro de corrección

1. No fusionar todavía PR #5 ni copiar la rama release completa.
2. Crear una rama de integración basada en la fuente acordada y conservar la rama release como referencia intacta.
3. Corregir B1 y probar el bundle generado: todos los recursos de `CORE` deben existir y el Service Worker debe instalarse.
4. Corregir B2 antes de cualquier build nativo: entorno QA/staging explícito y sin fallback a producción.
5. Añadir lockfile y pipeline que compile y adjunte APK; ejecutar Playwright/API desde checkout limpio.
6. Persistir el batch ID y probar sincronización con pérdida de respuesta, duplicados, concurrencia y conflictos.
7. Definir cifrado/backup/restauración de workspace; no aceptar solo cifrado de credenciales.
8. Después crear FL Dirección EXE con contratos compartidos y pruebas Windows equivalentes.
9. No tocar producción/D1 hasta tener backup restaurado, migración compatible y autorización independiente.

## 6. Estado de esta auditoría

- **Comprobado por lectura:** estructura, ausencia de lockfile/proyecto Android/EXE, contenido de Capacitor, workflow, lista de archivos del bundle, precache del Service Worker, selección de API para nativo, estrategia local de persistencia y generación de ID de lote.
- **No ejecutado:** instalación npm, Playwright, simulación, test API, build APK, instalación Android, test físico, build EXE o sincronización contra staging.
- **No demostrado:** cifrado completo de datos locales, paridad del Worker con producción, restauración de backups, operación offline física y ausencia de pérdida/duplicación en todos los escenarios.

**Conclusión:** existe una base funcional reutilizable, pero no es una APK terminada ni una arquitectura lista para migrar. Los bloqueos B1–B7 deben resolverse y probarse antes de empaquetar o publicar.
