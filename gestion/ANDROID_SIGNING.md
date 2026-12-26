# Firma persistente de FL Gestión para Android

## Estado
La clave histórica con huella SHA-256 `749e6f8ee4c24b6de6e64b12425baf8b3290a33bfaab286af3ee93bceedefdc6` no se ha recuperado. La huella `18a022f19321a092fb8dae7a46a9276ae023518dae2288d70b04b31857418a4c` pertenece a una compilación posterior que el usuario reportó como fallida en su Samsung M12.

Se ha generado un almacén JKS persistente local para iniciar una nueva línea de firma:
- Alias: `flgestionrelease`
- Certificado SHA-256 esperado: `5821ea19393eb59c3d7b94d86fb44ff035685e23f7755a1b22f3efcceceb9062`

El archivo privado JKS y sus contraseñas no se guardan en este repositorio. Conservar el JKS y sus credenciales en ubicaciones privadas y seguras. No generar otra clave para cada ejecución.

## Secretos que espera GitHub Actions
En el repositorio, abrir **Settings → Secrets and variables → Actions → New repository secret** y crear exactamente estos cuatro secretos:

- `FL_ANDROID_KEYSTORE_BASE64`: contenido Base64 completo del archivo JKS.
- `FL_ANDROID_KEYSTORE_PASSWORD`: contraseña del almacén.
- `FL_ANDROID_KEY_ALIAS`: alias de la clave.
- `FL_ANDROID_KEY_PASSWORD`: contraseña de la clave privada.

No guardar el JKS, contraseñas ni contenido Base64 en Git, issues, artefactos, Notion/Confluence ni mensajes.

## Comportamiento del flujo
- Si los cuatro secretos están configurados, el flujo compila la variante **Release**, alinea el APK con `zipalign`, la firma con la clave persistente y verifica la firma con `apksigner`.
- Si falta alguno, el flujo genera únicamente una variante **Debug de diagnóstico**. No debe considerarse una APK de distribución estable.
- El artefacto indica claramente `release` o `diagnostic-debug`; no se debe confundir una compilación Debug firmada con una compilación Release.
- Todas las futuras compilaciones Release firmadas con la misma clave mantienen compatibilidad de actualización.
- La pérdida de la nueva clave impediría actualizar instalaciones firmadas con ella.

## Limitación conocida
La clave nueva no será compatible como actualización de una APK instalada previamente con otra firma. El usuario informó que actualmente no tiene FL Gestión instalada, pero la primera instalación con la nueva clave debe quedar identificada como el inicio de una nueva línea de firma.

La firma no corrige por sí misma el bloqueo del instalador del Samsung M12. Ese problema requiere capturar el error del Package Manager/ADB en el teléfono. Además, una compilación correcta en CI no sustituye la prueba de instalación y apertura en el dispositivo físico.
