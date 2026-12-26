# Firma persistente de FL Gestión para Android

## Estado

La clave histórica con huella SHA-256 `749e6f8ee4c24b6de6e64b12425baf8b3290a33bfaab286af3ee93bceedefdc6` no se ha recuperado. La huella `18a022f19321a092fb8dae7a46a9276ae023518dae2288d70b04b31857418a4c` pertenece a una compilación posterior que el usuario reportó como fallida en su Samsung M12.

No generar una clave nueva en cada ejecución. La nueva clave debe ser permanente y conservarse fuera del repositorio.

## Secretos que espera GitHub Actions

En el repositorio, abrir **Settings → Secrets and variables → Actions → New repository secret** y crear exactamente estos cuatro secretos:

- `FL_ANDROID_KEYSTORE_BASE64`: contenido Base64 completo del archivo JKS/keystore.
- `FL_ANDROID_KEYSTORE_PASSWORD`: contraseña del almacén.
- `FL_ANDROID_KEY_ALIAS`: alias de la clave.
- `FL_ANDROID_KEY_PASSWORD`: contraseña de la clave privada.

No guardar el JKS, contraseñas ni contenido Base64 en Git, issues, artefactos, Notion/Confluence ni mensajes.

## Crear una clave nueva (solo si no se recupera la anterior)

En un equipo de confianza con Java instalado, generar una clave de larga duración. Ejemplo:

```bash
keytool -genkeypair -v -keystore fl-gestion-release.jks -alias fl-gestion -keyalg RSA -keysize 4096 -validity 10000
```

Conservar el archivo JKS y sus contraseñas en dos ubicaciones privadas y seguras. El archivo JKS debe convertirse a Base64 en una sola línea para el secreto `FL_ANDROID_KEYSTORE_BASE64`:

- Linux: `base64 -w 0 fl-gestion-release.jks`
- macOS: `base64 < fl-gestion-release.jks | tr -d '\n'`

La contraseña no debe incluirse en el mismo archivo o mensaje que el JKS.

## Comportamiento del flujo

- Si los cuatro secretos están configurados, la APK se firma con esa clave persistente y se verifica.
- Si falta alguno, el flujo conserva la compilación Debug de diagnóstico; **no** debe considerarse una APK de distribución estable.
- Todas las futuras compilaciones firmadas con la misma clave mantienen compatibilidad de actualización.
- La pérdida de la nueva clave impediría actualizar instalaciones firmadas con ella.

## Limitación conocida

La clave nueva no será compatible como actualización de una APK instalada previamente con otra firma. El usuario informó que actualmente no tiene FL Gestión instalada, pero la primera instalación con la nueva clave debe quedar identificada como el inicio de una nueva línea de firma.

La firma no corrige por sí misma el bloqueo del instalador del Samsung M12. Ese problema requiere capturar el error del Package Manager/ADB en el teléfono.
