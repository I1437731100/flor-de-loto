# Flor de Loto — aplicaciones Android

Se mantienen dos aplicaciones independientes, con identificadores Android separados:

- **Flor de Loto Clientas** — `cu.flordeloto.clientas`
- **Flor de Loto Gestión** — `cu.flordeloto.gestion`

Ambas se construyen con Capacitor 8 y empaquetan las pantallas web existentes como aplicaciones híbridas locales. Las operaciones se conectan al mismo backend HTTPS; los datos locales no se confunden con los registros centrales.

## Entornos

El build de validación apunta por defecto a:

`https://flor-de-loto-api-staging.isnielbh88.workers.dev`

La URL se inyecta mediante `FL_API_BASE`. No se cambia a producción hasta que el Worker productivo tenga la misma API, se complete la aceptación funcional y se autorice la publicación.

## Generar

Desde la raíz del repositorio:

```bash
node mobile/prepare.mjs
cd mobile/clientas && npm install && npx cap add android && npx capacitor-assets generate --android --assetPath assets --androidProject android && npx cap sync android && cd android && ./gradlew assembleDebug
```

Repetir con `mobile/gestion`.

## Alcance de esta entrega

Los APK de depuración sirven para pruebas controladas y no son versiones firmadas para distribución. La firma de producción requiere una clave privada de publicación que no se almacena en el repositorio ni se genera automáticamente.

## Requisitos

Node.js 22+, Java 21 y Android SDK API 36. Capacitor Android soporta desde Android 7 (API 24); la validación final debe realizarse en dispositivos físicos.
