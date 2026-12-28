# Informe técnico de ensayo previo error y metodología de compilación nativa — Flor de Loto Android

**Fecha:** 28/12/2026  
**Rama:** `native/android-compose-foundation-2026-12-28`  
**Estado:** diagnóstico documentado; reconstrucción nativa y aceptación física pendientes.  
**Ámbito:** FL Clientas y FL Gestión. No autoriza cambios en Worker/D1/Pages de producción.

## 1. Dictamen ejecutivo

Las APK producidas por los workflows basados en Capacitor son aplicaciones híbridas: Android contiene un runtime nativo, pero la interfaz y parte esencial de la aplicación se ejecutan dentro de un WebView a partir de HTML/CSS/JavaScript. Este resultado no cumple el requisito de entrega acordado para este ciclo: aplicaciones Android nativas completas, no simples envoltorios de la web.

La ejecución `52339906853` (commit `b77589d0070cc14dc18a39e01e6367e2b5e5b2fb`) finalizó con éxito técnico de Gradle, firma y zipalign, pero el APK Clientas contiene `assets/public/index.html`, `assets/public/app.js`, `assets/public/styles.css` y `assets/native-bridge.js`. Por tanto, se clasifica **construcción híbrida verificada, producto nativo no aceptado**. No distribuir como solución.

## 2. Antecedentes documentales y fallos que deben evitarse

### 2.1 Firma y actualización

`gestion/ANDROID_SIGNING.md` registra:
- Huella histórica reportada: `749e6f8ee4c24b6de6e64b12425baf8b3290a33bfaab286af3ee93bceedefdc6`.
- Otra huella de compilación reportada como fallida en Samsung Galaxy M12: `18a022f19321a092fb8dae7a46a9276ae023518dae2288d70b04b31857418a4c`.
- Línea de firma posterior documentada: `5821ea19393eb59c3d7b94d86fb44ff035685e23f7755a1b22f3efcceceb9062`.
- La clave histórica no fue recuperada. No asumir que un APK firmado con una huella distinta puede actualizar una instalación existente.

Regla: antes de atribuir el fallo al tamaño o a Android, extraer el certificado real del APK y compararlo con la app instalada. Registrar el mensaje literal de Package Manager/ADB. No borrar una instalación ni sus datos como primer intento.

### 2.2 Ensayos de emulador anteriores

`docs/PDS-ANDROID-APK-FACTORY.md` y `docs/PROTOCOLO_ANTI_FRACASO.md` registran ensayos que no completaron aceptación:
- Runner Ubuntu 24.04 sin permisos de lectura/escritura en `/dev/kvm`: el emulador x86_64 no pudo iniciar.
- Una corrección permitió iniciar Android API 34, pero el script falló por usar `set -o pipefail` con `/bin/sh` (`Illegal option`).
- Se cambió a `set -eu`; aun así, la instalación inicial, actualización A→A, rechazo B y arranque posterior quedaron pendientes de repetición.
- El workflow histórico de Gestión también tuvo una etapa de emulador sin log recuperable por `BlobNotFound`. Eso no demuestra éxito ni defecto de la APK.

Regla: scripts explícitos en Bash (`shell: bash`) si usan `pipefail`; en scripts POSIX usar solo opciones POSIX. Validar acceso KVM antes de lanzar emulador y hacer fallar el job si la prueba de instalación no se ejecuta.

### 2.3 Inventario y arquitectura anteriores

`docs/INVENTARIO_REUTILIZACION_Y_BLOQUEOS.md` identificó en la app previa:
- UI web en `gestion/*.html`, `app.js`, `styles.css`.
- Persistencia IndexedDB; no SQLite.
- Service Worker con precache de recursos que no estaban todos incluidos en el bundle.
- Selección de API que podía apuntar a producción en builds nativos.
- Sin proyecto Android reproducible ni lockfile en la fuente auditada entonces.
- Sin prueba física de almacenamiento, reinicio, offline o sincronización.

`docs/ARQUITECTURA_TRES_PRODUCTOS.md` propuso una ruta híbrida Capacitor/SQLite, pero condicionó su adopción a verificar plugins, SQLite y cifrado. Esa propuesta no equivale a una aprobación de WebView como producto final. La instrucción vigente del usuario exige aplicaciones nativas completas; por ello esta rama adopta Kotlin + Jetpack Compose y no empaqueta la UI web.

## 3. Hipótesis del fallo de instalación: cómo aislarlas

No se ha recuperado el texto literal del error del instalador del Samsung M12. Por tanto, no se atribuye todavía una causa única. Registrar salida completa de `adb install -r <apk>` y clasificar:

| Resultado | Causa probable | Acción diagnóstica |
|---|---|---|
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` | Firma/certificado distinto al instalado | Comparar SHA-256 del certificado; preservar datos; acordar migración antes de desinstalar |
| `INSTALL_FAILED_VERSION_DOWNGRADE` | `versionCode` inferior | Incrementar versionCode; no forzar downgrade |
| `INSTALL_FAILED_OLDER_SDK` | minSdk mayor que API del dispositivo | Verificar SDK real del teléfono y reducir minSdk solo si las dependencias lo permiten |
| `INSTALL_FAILED_NO_MATCHING_ABIS` | ABI no incluida en el APK | Preferir Kotlin/JVM sin librerías nativas o empaquetar ABI compatible; comprobar arm64-v8a/armeabi-v7a |
| `INSTALL_PARSE_FAILED_*` / `INVALID_APK` | APK corrupto, incompleto o mal empaquetado | Verificar ZIP, manifest, assinatura, zipalign y hash tras descarga |
| `INSTALL_FAILED_INSUFFICIENT_STORAGE` | Almacenamiento insuficiente | Revisar espacio sin borrar datos de la app |
| `INSTALL_FAILED_USER_RESTRICTED` | Restricción del instalador/dispositivo | Revisar permiso de instalación y política del dispositivo |
| Instala pero no abre | Crash de arranque o configuración | `adb logcat`, crash buffer, Activity/Compose startup y migraciones |

No inferir que “APK pequeña” sea la causa por sí sola. El tamaño solo es indicio para inspeccionar contenido y arquitectura.

## 4. Arquitectura nativa objetivo

### Stack recomendado

- Kotlin como lenguaje principal.
- Jetpack Compose + Material 3 para toda la interfaz Android; ninguna pantalla principal basada en WebView.
- Arquitectura por capas: UI → ViewModel/estado de pantalla → casos de uso/repositorios → fuentes local/remota.
- Room sobre SQLite para datos estructurados locales y migraciones versionadas.
- WorkManager para sincronización diferible y recuperable después de cierre/reinicio.
- Kotlin Coroutines/Flow para concurrencia y estado reactivo.
- Android Keystore para proteger claves; no incrustar secretos de servidor en APK.
- Cliente HTTP nativo para API existente, con TLS, timeouts, manejo de errores, autenticación y política de reintentos.
- Navigation Compose para navegación y enlaces internos.
- AndroidX Test, Compose UI Test y UI Automator para pruebas instrumentadas.

### Separación de productos

- `cu.flordeloto.clientas`: solo flujos ya existentes para clientas, sin módulos administrativos.
- `cu.flordeloto.gestion`: solo flujos y permisos ya existentes de Gestión.
- Cada producto mantiene su propio package ID, datos locales, preferencias, sesiones y configuración de entorno.
- QA apunta explícitamente a staging. Una compilación QA debe fallar si detecta el host de API productivo.
- Producción no se usa en pruebas ni se altera como parte de esta reconstrucción.

### Persistencia y sincronización

- Room como base local estructurada; no IndexedDB.
- Transacción local confirmada antes de mostrar una operación como guardada.
- Cola duradera con UUID estable generado una sola vez por operación/lote.
- WorkManager procesa operaciones pendientes con backoff; el backend aplica idempotencia y devuelve ACK/estado.
- Separar estados: local, pendiente, sincronizado, rechazado y conflicto.
- Cifrar datos sensibles en reposo con claves protegidas por Android Keystore; revisar backup/restore para no exportar claves.
- No replicar ni alterar reglas de autorización: backend sigue siendo autoridad de permisos y validación.

## 5. Método reproducible de compilación

### Fase A — Base y herramientas
1. Proyecto Gradle Android real en la raíz del producto nativo.
2. Gradle Wrapper versionado y checksum de distribución verificado.
3. Versiones de AGP, Kotlin, Compose BOM, JDK y Android SDK fijadas y compatibles.
4. Dependencias con versiones exactas y catálogo `libs.versions.toml`; no `+` ni versiones flotantes.
5. CI desde checkout limpio; cachés no deben ocultar dependencias ausentes.
6. Compilar APK universal para el parque de dispositivos objetivo, evitando filtros ABI innecesarios.

### Fase B — Compilación QA
1. `./gradlew --no-daemon clean testDebugUnitTest assembleDebug`.
2. `./gradlew --no-daemon lintDebug`.
3. Verificar `applicationId`, `versionCode`, `minSdk`, `targetSdk`, permisos y ausencia de WebView como shell de la app.
4. Verificar `classes.dex`, recursos nativos, base de datos/migraciones y pantallas Compose en el APK Analyzer.
5. Ejecutar `apksigner verify --verbose --print-certs`, `zipalign -c -v 4`, SHA-256 y `aapt dump badging`.
6. Adjuntar APK independiente, manifiesto de build, hash, huella de certificado y commit fuente.

### Fase C — Prueba automática en dispositivo
1. Emulador API 33 (Android 13) como mínimo de compatibilidad de referencia, más API reciente.
2. Confirmar KVM/permisos y estado `adb get-state`; si no hay emulador, marcar bloqueado, nunca aprobado.
3. `adb install` sin flags de bypass; comprobar package manager.
4. Abrir Activity con UI Automator/monkey y comprobar pantalla inicial Compose visible.
5. Ejecutar instrumented tests: navegación, formularios, API staging, errores de red, persistencia Room, cierre forzado y reinicio.
6. Prueba de actualización: A v1 → A v2 con el mismo certificado; B v2 con certificado distinto debe rechazarse; verificar que A sigue abriendo.
7. Guardar logs, test reports y salida de Package Manager.

### Fase D — Prueba física
- Samsung Galaxy M12 como dispositivo prioritario de aceptación, si es el equipo objetivo disponible.
- Registrar versión Android/API, ABI, espacio libre, versión anterior instalada, package ID, versionCode y huella del certificado instalado.
- Probar descarga íntegra, instalación, primer arranque, cierre/reapertura, reinicio, actualización y recuperación offline.
- No borrar datos de una instalación existente para ocultar un conflicto de firma.
- Probar flujo funcional completo con cuenta sintética de staging, nunca credenciales reales ni producción.
- Si el CI no tiene el teléfono conectado, declarar la prueba física **pendiente** y no afirmar compatibilidad total.

## 6. Puertas de aceptación

| Puerta | Evidencia requerida | Estado inicial |
|---|---|---|
| N0 — arquitectura | Pantallas Android Compose, sin WebView como UI de producto | Pendiente |
| N1 — compilación limpia | Build desde checkout limpio y dependencias fijadas | Pendiente |
| N2 — integridad | package ID, SDK, firma, zipalign, SHA-256 | Pendiente |
| N3 — instalación | adb/emulador instala y Package Manager confirma | Pendiente |
| N4 — arranque | Activity abre, UI Compose responde, sin crash | Pendiente |
| N5 — funciones | Flujos existentes de Clientas/ Gestión conectan a staging | Pendiente |
| N6 — persistencia | Room sobrevive cierre forzado y reinicio | Pendiente |
| N7 — offline/sync | Cola duradera, idempotencia, ACK, conflicto y reconexión | Pendiente |
| N8 — actualización | Misma firma actualiza; firma distinta se rechaza sin pérdida de datos | Pendiente |
| N9 — dispositivo real | Instalación y prueba física en M12 u objetivo equivalente | Pendiente |

Una APK solo se entrega como **funcional** cuando N0–N8 estén aprobadas y la limitación de N9 se declare expresamente; no se puede afirmar aceptación física sin dispositivo real.

## 7. Criterio de alcance

Esta reconstrucción no añade módulos al producto. Porta y adapta las funciones ya acordadas, una por una, al shell nativo. No se modifican producción, Worker, D1, Pages, secretos ni permisos. No se fusiona el PR #22 ni se publica instalador final sin las puertas de autorización correspondientes.

## 8. Fuentes técnicas oficiales consultadas

- Android Developers — Android es Compose-first: https://developer.android.com/develop/ui/compose/first
- Android Developers — Recomendaciones de arquitectura: https://developer.android.com/topic/architecture/recommendations
- Android Developers — Room/SQLite: https://developer.android.com/training/data-storage/room
- Android Developers — WorkManager: https://developer.android.com/develop/background-work/background-tasks/persistent
- Android Developers — Pruebas instrumentadas: https://developer.android.com/training/testing/instrumented-tests
- Android Developers — Compilar e instalar APK por línea de comandos: https://developer.android.com/build/building-cmdline
- Capacitor — Documentación Android: https://capacitorjs.com/docs/android (consultada solo para identificar que Capacitor ejecuta contenido web mediante Android WebView y puente nativo; no es el stack objetivo de esta entrega).

## 9. Conclusión

El ensayo previo confirma que el proceso anterior optimizó el empaquetado híbrido y la firma, pero no produjo el tipo de aplicación requerido. La reconstrucción correcta debe ser nativa desde la interfaz y persistencia hasta las pruebas de instalación y operación. La causa exacta del fallo reportado en el teléfono permanece sin aislar porque falta el mensaje literal del Package Manager; no se inventa un diagnóstico. Este informe fija el método para evitar repetir los errores conocidos.
