# FL Gestión APK — Android

Destino de la aplicación Android offline-first.

**Base candidata existente:** `gestion/` en la rama `release/fl-gestion-offline-2026-12-23`, que contiene vistas, Service Worker, IndexedDB, Capacitor 8 y pruebas. Esa rama no está integrada en esta rama de arquitectura.

Antes de trasladar módulos:
1. auditar vistas, llamadas API, permisos y dependencias;
2. decidir e implementar SQLite nativo y cifrado (IndexedDB por sí solo no cumple el objetivo de base SQLite);
3. diseñar migraciones locales y backup/restauración;
4. implementar cola de operaciones idempotentes y ACKs;
5. validar modo avión y reinicio en dispositivos reales.

No incluir claves maestras ni permitir elevación de permisos offline. Esta carpeta todavía no contiene un APK compilado.
