# Flor de Loto — Plan de transición a tres productos

**Estado:** plan de ejecución por etapas. No autoriza despliegues ni cambios en datos de producción.

## Punto de partida verificado

- `main` contiene la web pública en `index.html` y configuración de Pages desde la raíz.
- La rama `fix/worker-contract-2026-12-26` contiene el Worker corregido y documentación de auditoría.
- La rama `release/fl-gestion-offline-2026-12-23` contiene `gestion/` con páginas, IndexedDB/Service Worker, Capacitor 8 y pruebas Playwright, además de `backend/flor-de-loto-api.js` y una migración VIP/personal.
- No se ha verificado un proyecto Tauri/Windows existente.
- La documentación de Gestión de la rama release describe IndexedDB/PWA y Capacitor, no demuestra por sí sola que exista SQLite cifrado ni un APK probado en dispositivos reales.
- Producción y staging D1 no tienen paridad de esquema. No desplegar migraciones en producción como parte de la reorganización.
- El PR #7 sigue abierto/borrador y no está fusionado.

## Etapa 0 — Congelación segura y fuente de verdad

1. Mantener producción, Pages, Worker y D1 sin cambios.
2. Usar rama aislada para documentación y estructura objetivo.
3. Identificar commit, origen y alcance de cada módulo existente.
4. Comparar los cambios de PRs existentes por archivo antes de integrar código.
5. Definir un inventario de producción/staging y backups verificables.
6. Añadir CI que valide la estructura y ejecute los tests correspondientes al producto que cambió.

**Salida:** inventario trazable, rama de arquitectura y documentación aprobable.

## Etapa 1 — Extracción gradual de la web pública

1. Mantener `index.html` raíz como punto de publicación actual.
2. Crear una copia de trabajo de la web en `apps/web-publica/` sin cambiar Pages.
3. Comparar ambos artefactos y automatizar verificación de equivalencia.
4. Retirar acceso de Gestión de la web y revisar enlaces, botones, scripts, rutas y llamadas API.
5. Confirmar que la API pública solo entrega contenido aprobado.
6. Cambiar la raíz de Pages únicamente en un PR separado, después de probar preview y rollback.

**No hacer:** mover o renombrar el HTML raíz en esta fase.

## Etapa 2 — Consolidación de dominio y backend

1. Definir contratos API por dominio.
2. Introducir permisos por usuario/módulo/acción con migraciones aditivas.
3. Crear operaciones idempotentes y auditoría de sincronización.
4. Mantener `management_state` como compatibilidad temporal; migrar módulos uno a uno.
5. Preservar `services`, `booking_requests.service_id` y la relación con `fl_services_catalog`.
6. Alinear staging con migraciones revisadas sin copiar ni borrar datos reales.
7. Añadir tests de 401, 403, revocación, idempotencia, conflictos y compatibilidad.

## Etapa 3 — FL Dirección EXE

1. Crear aplicación Tauri para Windows.
2. Integrar SQLite local y migraciones locales versionadas.
3. Construir módulos de dirección y control integral.
4. Implementar almacenamiento cifrado y respaldo/restauración.
5. Integrar autenticación y sincronización.
6. Crear instalador firmado cuando sea viable, actualizador seguro y política de versiones.
7. Validar en una computadora real, con usuario estándar y sin privilegios de administrador cuando sea posible.

## Etapa 4 — FL Gestión APK

1. Reutilizar las vistas y lógica que pasen auditoría.
2. Mantener Capacitor como contenedor si las pruebas nativas lo respaldan.
3. Implementar SQLite local real, cifrado y migraciones locales.
4. Implementar colas duraderas, lotes idempotentes y recuperación.
5. Probar modo avión, reinicio, almacenamiento lleno y cambios simultáneos.
6. Generar APK debug para pruebas; solo generar release después de definir firma y custodia de claves.

## Etapa 5 — LAN y sincronización completa

1. Definir descubrimiento de dispositivos y emparejamiento.
2. Implementar transferencia cifrada de operaciones pendientes.
3. Mantener la autoridad de permisos en backend; los cambios LAN no elevan permisos.
4. Probar hotspot Android, Wi-Fi y aislamiento de clientes.
5. Verificar reconciliación al recuperar Internet.

## Etapa 6 — Piloto y aceptación

- Mes simulado completo con datos ficticios.
- Pruebas de reservas, servicios, clientas, caja, gastos, pagos, deudas, inventario y cierres.
- Dos o más dispositivos simultáneos.
- Desconexión prolongada y recuperación.
- Backup y restauración en un equipo diferente.
- Informe de defectos y aceptación explícita de la propietaria.

## Puertas de control

| Puerta | Condición |
|---|---|
| G0 | Arquitectura y contratos revisados |
| G1 | Web pública aislada y probada |
| G2 | Backend, permisos y migraciones probados en staging |
| G3 | EXE probado con datos ficticios |
| G4 | APK probado físicamente offline |
| G5 | LAN, recuperación y conflictos probados |
| G6 | Aceptación de propietaria y autorización de despliegue |

Ninguna puerta implica autorización automática para la siguiente. Producción requiere autorización explícita por separado.
