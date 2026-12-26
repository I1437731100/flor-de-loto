# PDS Android APK Factory — piloto controlado

## Objetivo
Implementar una fábrica de APK con decisiones explícitas, firma verificable y procedencia auditable. Este piloto solo admite **FL Gestión**; FL Clientas tendrá su propia identidad, package ID, secretos y validaciones antes de incorporarse.

## Rama y alcance
- Rama: `factory/android-apk-safe-pipeline-2026-12-26`
- Base: `fix/fl-gestion-persistent-signing-2026-12-26`
- No modifica `main`, web pública, Worker, D1 ni producción.
- El pipeline nuevo es independiente del workflow histórico, que se conserva para comparación.

## Modos
- `diagnostic-debug`: construye APK Debug para STAGING. No es distribución estable.
- `release`: exige confirmación explícita, cuatro secretos completos, firma persistente y coincidencia exacta con el certificado esperado. Cualquier ausencia o discrepancia detiene el proceso; no existe fallback a Debug.

## Secretos requeridos para Release
- `FL_ANDROID_KEYSTORE_BASE64`
- `FL_ANDROID_KEYSTORE_PASSWORD`
- `FL_ANDROID_KEY_ALIAS`
- `FL_ANDROID_KEY_PASSWORD`

No introducir valores secretos en GitHub Actions logs, artefactos, issues, documentación o código. El workflow no imprime los valores y elimina el JKS temporal al finalizar la firma. Los secretos todavía no están configurados; por ello no se debe ejecutar el modo Release hasta resolverlo de forma segura.

## Controles del piloto
1. Producto, modo y rama explícitos.
2. Node 22, Java 21 y Android SDK 36.
3. Prueba del bundle offline existente.
4. Generación y sincronización de proyecto Capacitor.
5. Preflight de los cuatro secretos para Release.
6. Build separado Debug/Release.
7. Alineación ZIP y verificación de firma.
8. Comparación de certificado Release con huella aprobada.
9. Validación de package ID `cu.flordeloto.gestion`.
10. APK, SHA-256, metadatos y procedencia JSON en artefacto único.

## Limitaciones pendientes antes de estandarizar
- El piloto todavía no incluye FL Clientas.
- No se ejecuta emulador en este primer workflow; la infraestructura de emulación falló en pruebas anteriores. La validación física sigue siendo obligatoria.
- Falta probar actualización con misma firma y rechazo de firma diferente.
- No publicar GitHub Release automáticamente: primero se inspecciona el artefacto y se completa la prueba física.
- Las acciones de terceros están referenciadas por tag mayor; antes de convertirlo en estándar de cadena de suministro deben fijarse a SHA completo y revisarse.
- La clave histórica no se recuperó. La huella nueva inicia una línea de firma diferente; no se debe prometer actualización in-place de APK firmadas con certificados anteriores.

## Criterios de aceptación
- [ ] Pull request revisado sin tocar producción.
- [ ] Validación de sintaxis y controles estáticos correcta.
- [ ] Ejecución Debug produce APK verificable y procedencia completa.
- [ ] Descarga del artefacto y cotejo SHA-256.
- [ ] Instalación/arranque físico en dispositivo objetivo.
- [ ] Release probada solo cuando los secretos estén configurados y el certificado coincida.
- [ ] Evidencia de actualización compatible antes de declarar canal estable.

## Uso
El workflow se invoca manualmente desde la rama del piloto. Seleccionar `fl-gestion` y `diagnostic-debug` para la primera ejecución. No seleccionar Release mientras los secretos no estén configurados. La publicación de una APK a usuarios finales requiere revisión posterior y aprobación separada.
