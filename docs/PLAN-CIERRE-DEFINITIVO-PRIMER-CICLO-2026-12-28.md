# Flor de Loto — Plan definitivo de cierre del primer ciclo
Fecha: 28/12/2026
Estado: cierre controlado en QA; producción preservada.
Rama documental: fix/gestion-reservas-integracion-2026-12-28

## Decisión ejecutiva
Se congela el alcance funcional del primer ciclo. No se incorporan módulos, rediseños ni nuevas líneas de desarrollo. El objetivo es entregar un dictamen verificable, conservar los avances y cerrar el trabajo activo con una lista corta de bloqueos. Una segunda actualización será una decisión separada y no forma parte de este ciclo.

No se declara integración completa mientras falten pruebas autenticadas reales, sincronización cruzada, restauración demostrada y validación de distribución.

## Arquitectura objetivo que se conserva
- Web pública, FL Clientas y FL Gestión consumen un único Worker/API.
- D1 es la fuente de verdad para los datos compartidos.
- Autenticación, sesiones, roles y auditoría residen en el backend.
- Staging y QA permanecen aislados de producción.
- Los canales no deben mantener reglas de negocio divergentes ni confirmar reservas automáticamente.

## Estado comprobado al corte
- Worker staging responde `/health` con base D1 conectada y `/public/services` devuelve catálogo de QA.
- CI del PR #22 pasa los contratos y pruebas automatizadas, pero utiliza D1 simulado; no demuestra login real ni sincronización entre dispositivos.
- Web/Worker/Gestión cuentan con trabajo consolidado en PR #22, abierto y sin fusionar.
- La base nativa Clientas está en PR #23, draft y sin fusionar. La APK nativa QA se instala/abre según reporte del usuario, pero no equivale a la experiencia completa de la web.
- PR #14 contiene un piloto de fábrica de APK para Gestión; continúa draft. Release depende de firma persistente configurada y verificada. No se publica automáticamente.
- En staging hay datos preexistentes (28 solicitudes pendientes y 52 registros VIP, entre otros). No se alteran durante el cierre.
- La restauración aislada de un backup no está demostrada.
- El portal persistente de distribución PDS no está terminado ni verificado.
- Producción no debe recibir migraciones ni despliegues como parte de esta fase de cierre.

## Plan de acción final — orden obligatorio
1. **Congelar y preservar:** mantener PR #22, #23 y #14 separados y sin merge automático; guardar referencias de commits, APK, hashes y ejecuciones CI.
2. **Cerrar el expediente de integración:** mantener la matriz INT-01 a INT-14 como fuente de aceptación. Marcar cada prueba únicamente con evidencia reproducible; distinguir aprobado, parcial, pendiente y bloqueado.
3. **Autenticación staging:** validar de forma segura las cuentas de QA propietaria (nivel 3) y Gestión (nivel 2). El Worker expone `/owner/verify` para el acceso técnico y `POST /users` para crear la primera propietaria desde sesión nivel 0; después la propietaria puede crear Gestión. La credencial maestra no se lee, imprime, copia ni revela. Si no existe un mecanismo seguro de invocarla desde el entorno de ejecución, registrar el bloqueo y no intentar eludirlo.
4. **Prueba cruzada mínima:** con cuentas y datos sintéticos aislados, ejecutar: login y permisos; editar un servicio desde Gestión; comprobar el mismo valor en API, web y Clientas; crear una solicitud de prueba; verificar que Gestión la recibe; comprobar idempotencia y auditoría. No usar ni modificar los registros preexistentes.
5. **Validación Android:** conservar la APK Clientas como QA; probar FL Gestión y Clientas en dispositivo físico si el entorno y los artefactos disponibles lo permiten. No declarar actualización estable sin firma persistente compatible.
6. **Resiliencia:** verificar exportación fuera del origen y restauración en una base aislada con conteos y comprobaciones de integridad. No ejecutar migraciones productivas antes de esta evidencia.
7. **Distribución PDS:** evaluar el piloto de fábrica y el almacenamiento persistente. No usar artefactos temporales de Actions como descargas permanentes ni alojar APK grandes en Git. Si no hay R2/almacenamiento configurado, entregar el diseño y dejar el portal como pendiente, sin simular que existe.
8. **Dictamen y cierre:** emitir una única matriz final, riesgos residuales, artefactos identificados, decisión de aceptación y recomendación de congelación. Cualquier trabajo restante pasa a backlog de un eventual segundo ciclo.

## Criterios de aceptación
- INT-01 a INT-03: autenticación y autorización real por niveles.
- INT-04 a INT-06: edición desde Gestión y propagación a API, web y Clientas.
- INT-07 a INT-10: solicitud real de QA, visibilidad, idempotencia, revisión y auditoría.
- INT-11: recuperación offline/online comprobada.
- INT-12: copia externa y restauración aislada verificadas.
- INT-13: instalación y actualización Android probadas.
- INT-14: descarga persistente bajo identidad PDS con SHA-256 y procedencia verificables.

## Condiciones de parada
Se detiene únicamente la operación que requiera revelar/recuperar secretos, cambiar permisos o configuración sensible, incurrir en costes, alterar datos reales, migrar o desplegar producción, o ejecutar una acción irreversible sin salvaguardas. El resto del trabajo ordinario y reversible continúa sin consultas de autorización.

## Estimación y compromiso de cierre
La consolidación documental y el dictamen de alcance se pueden cerrar en esta sesión. La integración técnica completa no tiene una estimación horaria fiable mientras no estén resueltos los accesos de QA y las pruebas físicas/backup/distribución. No se prometerá un plazo ficticio. Si esas dependencias no pueden completarse dentro del bloque final de trabajo, se cierra el primer ciclo como **integración parcial, no apta para declarar producción**, con pendientes explícitos y sin prolongar el desarrollo indefinidamente.

## Decisión recomendada
**Cerrar el primer ciclo con aceptación condicionada**, conservar los tres PR y los artefactos QA, mantener producción intacta y transferir únicamente los bloqueos críticos a un backlog de segundo ciclo. No expandir el alcance de Flor de Loto hasta que PDS haya concluido sus otros proyectos prioritarios.
