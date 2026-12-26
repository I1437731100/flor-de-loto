# Protocolo de prevención de regresiones y fracaso de integración — Flor de Loto

**Fecha:** 26/12/2026  
**Estado:** obligatorio para la transición a Web pública + FL Gestión APK + FL Dirección EXE.  
**Ámbito:** repositorio, CI, aplicaciones, API, D1, Cloudflare, datos y publicación.

## 1. Antecedentes que no deben repetirse

1. **CITY MÓVIL — intento anterior de APK (fracaso documentado por el usuario):** se preparó código Capacitor/React y un workflow Android, pero el resultado quedó como ZIP dentro de un repositorio público que no correspondía. No existía APK compilada, instalación ni pruebas. El workflow estaba dentro del ZIP y no en `.github/workflows` de la raíz; faltaba `package-lock.json`; y no había autenticación, API, sincronización ni repositorio independiente. **Lección:** un ZIP de fuentes no es una APK, un workflow archivado no es CI activo y una interfaz sin backend/autenticación/sincronización no es una aplicación operativa.
2. **Integración offline-first anterior de Flor de Loto (PR #5):** GitHub informó `mergeable=false` y `mergeable_state=dirty`. No se debía fusionar sin resolver conflictos y repetir pruebas.
3. **CI apuntando a una ruta inexistente:** el job web intentó ejecutar `npm install` en `gestion/`, carpeta ausente en el checkout evaluado. Playwright y las simulaciones no llegaron a ejecutarse. Un job que no ejecuta pruebas no equivale a una prueba aprobada.
4. **Divergencia entre entornos:** producción y staging D1 tienen tablas y estructuras distintas. Staging no es una copia estructural fiable de producción.
5. **Fuente desplegada no consolidada:** la fuente del Worker no estaba alineada con la rama principal. No se puede reconstruir o sustituir un Worker sin identificar primero la versión exacta desplegada y sus bindings.
6. **Falsa señal de éxito parcial:** en PR #7, Pages generó una vista previa, pero el build/deploy del Worker falló y quedó como `Not deployed`. El log de Cloudflare confirmó que `npx wrangler preview` falló porque la configuración efectiva de Wrangler no contenía el bloque `previews`. El éxito de Pages no valida el Worker ni la aplicación completa. No añadir ese bloque a una ubicación supuesta: primero identificar la configuración efectiva y su ruta.
7. **Riesgo histórico de Git:** retirar un recurso de la rama actual no elimina necesariamente copias sensibles del historial. No subir datos reales, credenciales, fotos privadas ni exportaciones de clientas al repositorio.

## 2. Regla principal: conservar antes de reorganizar

- No borrar, mover, renombrar ni reemplazar código existente hasta inventariarlo, identificar consumidores, registrar su hash/commit de origen y comprobar una copia recuperable.
- No fusionar ramas completas por comodidad. Integrar módulos selectivos, con comparación de archivos y pruebas de regresión.
- No reemplazar el Worker actual, Pages, D1, dominios, bindings ni secretos durante una tarea de arquitectura.
- No mover el `index.html` de la raíz mientras Pages dependa de esa ruta.
- No duplicar Workers, proyectos Pages, bases D1, catálogos ni productos para simular progreso.
- Mantener `services`, `booking_requests.service_id` y su FK `ON DELETE RESTRICT`, `fl_services_catalog` y `management_state` compatibles durante la transición hasta que exista una migración aprobada y verificada.

## 3. Puertas de control obligatorias (no se salta ninguna)

### G0 — Línea base y recuperación
- Registrar commit exacto de producción, ramas, PR abiertos, despliegues, Worker activo, bindings y esquema de cada D1.
- Obtener backup verificable de producción y restaurarlo en un entorno aislado.
- Registrar hashes de artefactos y archivos críticos.
- **Bloqueo:** sin backup restaurado y línea base verificable, no se hacen cambios estructurales ni migraciones.

### G1 — Inventario de reutilización
- Inspeccionar completamente la app existente en la rama release y la fuente real del Worker.
- Mapear cada módulo, ruta API, tabla, permiso, recurso, dependencia y prueba a su destino nuevo.
- Clasificar cada elemento: reutilizar, adaptar, reemplazar con equivalencia demostrada, retirar con autorización.
- **Bloqueo:** ningún módulo se copia, reescribe o elimina si no tiene origen, destino, dependencias y criterio de aceptación documentados.

### G2 — Integración reproducible
- Cada PR debe partir de una base explícita y no depender silenciosamente de otro PR borrador.
- Revisar diff completo, archivos añadidos/eliminados/renombrados y conflictos.
- CI debe ejecutar en rutas existentes; los filtros deben incluir todos los directorios afectados (incluido `backend/**` cuando corresponda).
- Un job omitido, bloqueado, no aplicable o que no llegó a ejecutar tests se reporta como **no probado**, nunca como aprobado.
- Los checks del Worker y los tests de FL Gestión deben vivir en workflows separados: el workflow de Worker no debe ejecutar comandos desde `gestion/` cuando ese directorio no está en el checkout. El workflow de Gestión debe activarse por cambios reales bajo `gestion/**` y verificar que sus pruebas se ejecutan.
- **Bloqueo:** `dirty`, conflictos, checks requeridos fallidos o no ejecutados impiden fusionar.

### G3 — Contratos y compatibilidad de datos
- Mantener contratos API versionados y pruebas de compatibilidad para Web, APK y EXE.
- Comparar esquemas de producción y staging tabla por tabla antes de diseñar migraciones.
- Migraciones solo aditivas y numeradas inicialmente; prohibidos `DROP`, truncados, recargas masivas o cambios destructivos sin plan de reversión y aprobación expresa.
- Toda operación económica debe ser idempotente, auditable y conservar actor, dispositivo, hora, moneda, importe, referencia y estado.
- **Bloqueo:** no ejecutar SQL en producción si no existe backup restaurado, prueba en staging equivalente, revisión del diff SQL y plan de rollback.

### G4 — Prueba funcional real
- Distinguir estático, unitario, integración, API remota, navegador, Android físico y Windows empaquetado.
- Probar Android en modo avión, cierre forzado, reinicio, actualización, almacenamiento lleno, reconexión, duplicados, conflictos y restauración.
- Probar EXE en Windows limpio, sin Internet, con reinicio, backup/restauración y actualización.
- Probar un mes simulado completo con datos ficticios: agenda, reservas, servicios, inventario, compras, caja, cobros, gastos, pagos, deudas, cierres, monedas e informes.
- Verificar permisos en servidor, no solo ocultando botones en interfaz.
- **Bloqueo:** no declarar APK/EXE funcionales ni listas para uso real con pruebas de escritorio o capturas solamente.

### G5 — Separación y aceptación de los tres productos
- Web pública: solo endpoints de lista blanca; sin enlaces, rutas, formularios ni credenciales de Gestión.
- APK: datos locales duraderos y cifrados; cola de sincronización recuperable.
- EXE: control de propietaria y copia local recuperable; permisos y auditoría completos.
- Verificar que un fallo de sincronización no borre datos locales ni duplique cobros.
- **Bloqueo:** no publicar hasta probar aislamiento de la Web y flujos completos de APK/EXE.

### G6 — Publicación controlada
- Desplegar primero en preview/staging y probar cada producto por separado.
- Un despliegue Pages exitoso no valida Worker, D1, APK ni EXE.
- Comparar commit previsto con commit realmente desplegado; ejecutar smoke tests posteriores.
- Requiere aceptación explícita antes de producción, migraciones, cambios de secretos/bindings o publicación de instaladores.

## 4. Condiciones mínimas para considerar entregado un producto

### FL Gestión APK
- Proyecto Android real con manifiesto, dependencias fijadas y lockfile reproducible.
- Workflow CI activo ubicado en `.github/workflows/` en la raíz del repositorio, nunca dentro de un ZIP.
- APK Debug compilada como artefacto descargable; instalarla en un dispositivo Android físico y registrar versión/commit.
- Probar arranque, login, permisos, persistencia tras cierre forzado y reinicio, cámara cuando aplique, modo avión, recuperación de cola al reconectar, duplicados/conflictos y restauración.
- Mostrar claramente estados: guardado local, pendiente de sincronizar, aceptado por servidor, rechazado/conflicto.
- Sin autenticación, API y sincronización verificadas, no se acepta como aplicación de gestión real.

### FL Dirección EXE
- Proyecto Windows real con dependencias fijadas y proceso reproducible de compilación.
- EXE/instalador generado como artefacto CI desde la raíz correcta del repositorio.
- Instalar y ejecutar en Windows; verificar login de propietaria, permisos, base local, persistencia tras reinicio, modo sin Internet, backup/restauración y sincronización.
- No declarar terminado por existir un scaffold Tauri, código fuente o ZIP.

### Repositorio y entrega
- Confirmar repositorio de destino, visibilidad y estructura antes de publicar código.
- Los workflows deben residir en `.github/workflows/` en el nivel raíz reconocido por GitHub Actions.
- Incluir lockfile compatible con el gestor de paquetes y probar instalación reproducible desde checkout limpio.
- No entregar solo un ZIP de fuentes ni guardar el único workflow dentro del ZIP.
- El repositorio debe contener el código fuente trazable; los ZIP/APK/EXE son artefactos de salida, no sustitutos del proyecto fuente.

## 5. Matriz de evidencia: cómo informar el estado

Usar solo estos estados:
- **Aprobado:** prueba ejecutada, resultado registrado y criterio cumplido.
- **Fallido:** prueba ejecutada y criterio incumplido.
- **Bloqueado:** no pudo ejecutarse por dependencia, configuración o entorno.
- **No probado:** no se ejecutó.
- **No aplicable:** justificación documentada.

Nunca usar “terminado”, “funciona”, “seguro”, “offline” o “sincronizado” basándose solo en existencia de código, documentación, interfaz, build parcial o preview.

## 6. Orden de trabajo seguro para esta transición

1. Cerrar la evaluación del PR #7: el log de Cloudflare identifica el requisito `previews` ausente en la configuración efectiva de Wrangler. Determinar la ubicación/configuración real antes de corregirlo; no tocar producción ni repetir deploys a ciegas.
2. Separar los workflows: `flor-de-loto-checks.yml` queda dedicado a validación estática del Worker/SQLite; los tests de Gestión se ejecutan desde su workflow específico cuando hay código `gestion/` presente.
3. Verificar que la corrección del workflow no se interpreta como aprobación de Playwright/Android: esas suites siguen pendientes hasta ejecutarse en una rama que contenga la app.
4. Inspeccionar la app existente en `release/fl-gestion-offline-2026-12-23` y la fuente del Worker; producir un mapa de reutilización antes de copiar código.
5. Resolver la estrategia de base de PR para que arquitectura y cambios de Worker no se mezclen ni dependan de borradores sin validar.
6. Construir primero una prueba vertical mínima y real por producto, con datos ficticios y contratos compartidos.
7. Probar persistencia offline, sincronización, conflictos, permisos y restauración antes de ampliar módulos.
8. Solo después ampliar al mes simulado y solicitar aceptación para cualquier paso que afecte producción.

## 7. Límites de autorización

Esta política no concede permiso para fusionar PR, cambiar la rama base, modificar `main`, desplegar, cambiar DNS/Pages/Workers, editar secretos o bindings, ejecutar DDL/migraciones, escribir datos reales, purgar historial Git ni publicar APK/EXE. Cada acción de impacto requiere autorización explícita independiente.

**Criterio de éxito:** conservar todas las capacidades útiles existentes, demostrar cada flujo con pruebas reproducibles, poder recuperar datos y versiones, y no afectar la web ni las operaciones actuales durante la transición.
