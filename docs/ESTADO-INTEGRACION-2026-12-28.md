# Flor de Loto — Estado de integración y plan de aceptación
Fecha: 2026-12-28
Rama de referencia: fix/gestion-reservas-integracion-2026-12-28
PR de referencia: #22
Estado: QA; no autoriza publicación ni migración productiva.

## Hallazgos verificados en código
- El Worker implementa sesiones Bearer con token aleatorio, hash SHA-256 en D1, expiración y revocación.
- Los perfiles se representan como nivel 1 (personal), 2 (gestión), 3 (propietaria) y 0 (maestro técnico restringido).
- Las rutas de solicitudes públicas permiten listado/revisión a niveles 2 y 3; personal y anónimos reciben 403.
- La revisión actualiza únicamente el estado de booking_request y audita al actor. La aceptación no crea una cita confirmada: la agenda debe registrarse manualmente.
- La API pública expone servicios, información del sitio y galería; las reservas nuevas se guardan como pending_approval e incluyen client_request_id para idempotencia.
- FL Gestión PWA consume el Worker, conserva estado local y muestra el estado de sincronización. La rama de integración incluye pruebas de contrato simuladas del Worker.
- La APK nativa Clientas usa Jetpack Compose, consulta /public/services y envía /public/booking-requests hacia staging. La pantalla nativa actualmente ofrece un enlace externo a la web; no reproduce toda la experiencia web.
- La rama nativa Clientas no demuestra todavía una integración de extremo a extremo con Gestión.
- La búsqueda actual de ramas no encontró la rama previamente citada feature/pds-app-distribution-portal-2026-12-26. No se debe afirmar que el portal está publicado o que su almacenamiento está listo.

## Evidencia y límites
Las pruebas automatizadas del PR #22 usan un adaptador D1 simulado en memoria. Demuestran contratos y reglas codificadas, no autenticación real contra cuentas D1 de staging ni sincronización entre dispositivos.
Las compilaciones Android correctas demuestran que se generan APK; no sustituyen instalación, actualización y operación física.
La exportación de D1 staging mencionada en el PR no tiene restauración aislada demostrada; no se considera respaldo validado.
La migración productiva de client_request_id y la reconciliación de appointments siguen pendientes. Producción permanece sin cambios por esta rama.

## Matriz de aceptación obligatoria
| ID | Flujo | Evidencia requerida | Estado |
|---|---|---|---|
| INT-01 | Login propietaria nivel 3 | Sesión real staging, /auth/me, cierre y revocación | Pendiente |
| INT-02 | Login Gestión nivel 2 | Sesión real y módulos permitidos | Pendiente |
| INT-03 | Denegación personal nivel 1 | 403 en solicitudes y estado central | Simulado en CI; real pendiente |
| INT-04 | Edición de servicio en Gestión | D1 staging cambia; /public/services devuelve nuevo valor | Pendiente |
| INT-05 | Reflejo en web | Web obtiene valor del API tras recarga/sincronización | Pendiente |
| INT-06 | Reflejo en Clientas | APK obtiene el mismo catálogo desde staging | Parcial: consulta de catálogo implementada |
| INT-07 | Reserva desde Clientas | Registro único en D1 y estado pending_approval | Parcial: POST implementado; prueba real pendiente |
| INT-08 | Reserva visible en Gestión | Sesión nivel 2/3 lista la misma solicitud | Simulado en CI; real pendiente |
| INT-09 | Reintento idempotente | Misma clave devuelve el mismo ID sin duplicar | Simulado en CI; real pendiente |
| INT-10 | Revisión y auditoría | Actor/estado/fecha quedan registrados; segunda revisión 409 | Simulado en CI; real pendiente |
| INT-11 | Offline/online | Cola persiste tras reinicio, reintento y deduplicación | Parcial; físico pendiente |
| INT-12 | Migración y restauración | Backup fuera del origen, restore aislado, conteos/hash | Pendiente |
| INT-13 | APK Clientas y Gestión | Instalación/actualización y flujos en Android físico | Pendiente |
| INT-14 | Distribución PDS | Dominio PDS, almacenamiento persistente, SHA-256 y descarga probada | Pendiente |

## Secuencia de cierre
1. Mantener los PR #22 y #23 sin fusionar.
2. Crear/validar cuentas sintéticas de propietaria y Gestión en staging mediante procedimiento autorizado, sin exponer secretos.
3. Ejecutar INT-01 a INT-10 contra el Worker y D1 reales de staging; usar registros sintéticos identificables y eliminarlos al terminar, verificando cero coincidencias.
4. Completar INT-11 e INT-13 en dispositivos Android físicos.
5. Verificar copia externa y restauración aislada antes de cualquier cambio de esquema.
6. Reconciliar migraciones entre staging y producción con compatibilidad hacia atrás; no aplicar en producción sin respaldo verificado y autorización específica de despliegue.
7. Recuperar/crear el portal PDS en rama independiente. El alojamiento de APK requiere R2 u otro almacenamiento persistente; no incrustar APK grandes en Git ni enlazar artefactos temporales de Actions como descargas permanentes.

## Criterio de cierre
La integración solo se considera completa cuando INT-01 a INT-13 están aprobadas con evidencia reproducible, y la distribución se considera completa cuando INT-14 está aprobada. Los elementos pendientes no se convierten en aprobados por CI verde o compilación exitosa.
