# Comparación técnica: Gestión validada históricamente y Clientas nativa

Fecha: 2026-12-28  
Repositorio: I1437731100/flor-de-loto  
Ramas de análisis: android/close-candidate-2026-12-28 y native/android-compose-foundation-2026-12-28.

## 1. Hallazgo sobre la app Gestión que abrió correctamente

La implementación Android histórica del proyecto mobile-apk-build que permitió abrir Gestión usa Java Activity como punto de entrada y android.webkit.WebView como contenedor de interfaz. Habilita JavaScript y DOM Storage, restringe navegación a los hosts esperados y abre externamente otros enlaces HTTPS. Usa applicationId com.flordeloto.gestion, minSdk 23, compileSdk 35, Java 17 y START_URL compartido con Clientas: la web publicada en GitHub Pages.

Esto explica que esa APK pudiera instalarse y abrir la interfaz, pero no demuestra que tuviera UI Android nativa. Por la decisión vigente de no entregar envoltorios WebView, se reutilizan como referencia únicamente los parámetros de paquete/SDK y las precauciones de navegación; no se copia WebView como base del producto final.

## 2. Arquitectura funcional de Gestión web existente

El código gestion/app.js conserva una aplicación web multiperfil: persistencia local IndexedDB, almacenes separados para Dirección, Equipo y Clientas; estado local con citas, clientas, transacciones, servicios, inventario, movimientos, personal, auditoría, órdenes de trabajo y colas. Distingue rol de Dirección, nivel de gestión, equipo y clienta.

Clientas crea solicitudes con client_request_id y las envía a /public/booking-requests; offline las guarda en bookingQueue. Equipo guarda pendingStaffOperations y envía lotes con batch_id, revision y operation_id a /staff/operations/sync. Dirección lee /management/state y envía un PUT del estado con revision; antes compara la copia remota con baseSnapshot para evitar sobrescribir cambios concurrentes detectados.

Riesgo detectado: el mecanismo de Dirección compara un snapshot agregado y puede rechazar la sincronización completa cuando detecta cualquier diferencia. Protege frente a una sobrescritura ciega, pero no resuelve conflictos por campo ni aporta una cola de aprobación explícita para cambios incompatibles. No debe convertirse en la regla común de las tres superficies.

## 3. Arquitectura Clientas nativa en construcción

La rama native/android-compose-foundation-2026-12-28 introduce Kotlin + Jetpack Compose; no incluye WebView ni bundle HTML. Usa Room/SQLite para servicios públicos y solicitudes locales, Android Keystore + AES/GCM para cifrar el payload, WorkManager condicionado a conectividad para enviar la cola, UUID client_request_id estable para idempotencia y API staging fijada en build config. La solicitud se presenta como pendiente y no como cita confirmada.

La app actual de Clientas es una primera porción del flujo de solicitudes; no se debe confundir con la portabilidad completa de todas las funciones de la web pública o de las áreas de Clientas existentes.

## 4. Diferencias que se deben corregir para integrar

| Área | Gestión web histórica | Clientas nativa actual | Objetivo integrado |
|---|---|---|---|
| Interfaz | HTML/JS | Compose | Web pública + dos apps Android nativas |
| Persistencia | IndexedDB | Room | Modelo compartido en servidor; cache/cola local independiente por app |
| Cola | pendingStaffOperations / bookingQueue | Room + WorkManager | Envelope común, UUID idempotente y ACK explícito |
| Concurrencia | Snapshot global / revisión por lote | Sin revisión para solicitudes nuevas | Revisión por entidad/campo y conflictos explícitos |
| Permisos | Rol comprobado en backend y UI | Solicitud pública limitada | Autoridad del servidor en las tres superficies |
| Aprobación | Estado de solicitud y roles existentes | No confirma cita | Cola de aprobación para cambios reservados y conflictos |
| Auditoría | Estado local y API para lotes | Estado local de solicitud | Registro central de actor, origen, revisión, decisión y resultado |

## 5. Secuencia de integración

1. Mantener las solicitudes de Clientas como operaciones append-only con UUID, sin editar citas confirmadas.
2. Recuperar y verificar en staging el contrato real de /public/booking-requests, /staff/operations/sync y /management/state, incluyendo esquema, autorización, idempotencia, revisión y auditoría.
3. Definir y probar la resolución común de conflictos en backend antes de cambiar los clientes.
4. Portar los flujos existentes de Gestión a Kotlin + Compose conservando roles y restricciones reales; no ampliar funciones.
5. Conectar web, Clientas y Gestión al mismo contrato de API; la web puede conservar IndexedDB solo como almacenamiento local/cola, nunca como autoridad paralela.
6. Probar sincronización offline y conflictos desde las tres superficies con staging y datos sintéticos.
7. No publicar ni tocar producción hasta pruebas completas y autorización específica.

## 6. Bloqueos de evidencia

- La referencia Android histórica confirma apertura de una interfaz WebView, no una app nativa de Gestión.
- El workflow nativo de Clientas ha compilado y validado el APK en los pasos de build/paquete; al redactar este informe, la instalación y prueba de UI en emulador Android 13 seguían ejecutándose.
- Aún no se ha inspeccionado ni validado el código del Worker que implementa los tres endpoints de sincronización. No inventar contrato ni declarar integración completa hasta recuperar y probar esa fuente.
- No hay evidencia de instalación física de la app nativa Clientas en Samsung Galaxy M12.
