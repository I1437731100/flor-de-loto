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


## Anexo de control de cierre — verificación de repositorio
Corte de verificación: 28/12/2026.

### Estado real de las propuestas
- PR #22: abierto, no fusionado, no draft; rama `fix/gestion-reservas-integracion-2026-12-28`, commit `cefd912023bc84907cc2b6b27af075a4cb6a7f84`. Contiene el cierre web/Worker/Gestión y evidencia CI/Android adicional descrita en su cuerpo. Sus propias condiciones pendientes impiden declararlo como integración aceptada.
- PR #23: abierto, draft, no fusionado; rama `native/android-compose-foundation-2026-12-28`, commit `e3c413d644c3639da050622a7a4fa03c31b6de73`. Es base nativa QA; no release.
- PR #14: abierto, draft, no fusionado; rama `factory/pds-apk-pipeline-pr-2026-12-26`, commit `de4923a8bd3b55c373f71b3c89f6578f9e0ce5e8`. Es piloto de fábrica de APK para Gestión; firma persistente no configurada y Release bloqueado.
- Los tres PR son mergeable según metadatos de GitHub, pero no se fusionan por ese solo hecho. La posibilidad técnica de merge no equivale a aceptación funcional ni de seguridad.

### Cierre ejecutivo actualizado
La entrega que puede considerarse terminada en este primer ciclo es el expediente técnico, la consolidación de cambios en ramas/PR aislados y la evidencia automatizada disponible. **No está demostrada la integración operativa completa de los tres canales.** Quedan como bloqueos de aceptación: cuentas QA autenticadas de niveles 3 y 2; prueba de escritura/lectura cruzada real entre Gestión, API, web y Clientas; prueba de reserva e idempotencia real en staging; recuperación offline/online en dispositivo; backup externo restaurado en aislamiento; y distribución persistente PDS con firma/huellas verificadas.

### Decisión final recomendada para el primer ciclo
**CERRAR DESARROLLO ACTIVO CON ACEPTACIÓN CONDICIONADA; NO CERTIFICAR INTEGRACIÓN COMPLETA NI PRODUCCIÓN.** Preservar PR y artefactos, mantener producción intacta y transferir los bloqueos enumerados a backlog. No abrir un segundo ciclo hasta priorizar los demás proyectos PDS y reevaluar este backlog con evidencias. Esta decisión evita consumir más jornadas sin convertir pendientes de seguridad o integración en falsas aprobaciones.


### Evidencia adicional de CI verificada por ejecución y jobs
Consulta directa de ejecuciones asociadas a los HEAD de los tres PR:

- PR #22 / commit `cefd912023bc84907cc2b6b27af075a4cb6a7f84`: run [52369206928](https://github.com/I1437731100/flor-de-loto/actions/runs/52369206928), conclusión `success`; jobs `workflow-contract`, `worker-checks` y `web-tests` completados correctamente. Las pruebas de Worker/D1 usan SQLite compatible/simulado; no equivalen a una prueba live autenticada contra D1.
- PR #23 / commit `e3c413d644c3639da050622a7a4fa03c31b6de73`: run [52351493468](https://github.com/I1437731100/flor-de-loto/actions/runs/52351493468), conclusión `success`; pruebas unitarias, lint, build y validación de paquete/firma/contenido completadas. El paso de emulador Android fue `skipped`; el artefacto QA se subió correctamente. Run complementario de Worker/PWA [52351493451](https://github.com/I1437731100/flor-de-loto/actions/runs/52351493451), todos los jobs `success`.
- PR #14 / commit `de4923a8bd3b55c373f71b3c89f6578f9e0ce5e8`: run de build Android [52036756354](https://github.com/I1437731100/flor-de-loto/actions/runs/52036756354), `success`; build, firma de APK y lanzamiento en emulador completados. Run de la fábrica [52036756319](https://github.com/I1437731100/flor-de-loto/actions/runs/52036756319), `success` para lint de workflow, pero el job de generación de APK fue `skipped`. Por tanto, el piloto de fábrica no demuestra una Release firmada persistente ni distribución final.

### Delimitación de lo entregable al cierre
Se consideran demostrados: compilación/validación automatizada de web y Worker, compilación de Clientas nativa QA, compilación y ejecución de una APK Gestión en emulador mediante su workflow, y lint del piloto de fábrica. No se consideran demostrados: interoperabilidad autenticada en D1 live, pruebas cruzadas reales de los tres canales, ejecución de Clientas en emulador (job omitido) o prueba física integral, backup/restauración completa, ni distribución persistente con firma de release.

**Estado de cierre operativo:** la propuesta técnica y su expediente quedan consolidados; el producto integrado completo no queda aceptado para producción. El primer ciclo se da por cerrado en desarrollo activo, bajo aceptación condicionada, con los bloqueos anteriores explícitos. No se programan más jornadas de trabajo de este ciclo; una eventual segunda fase requiere priorización futura independiente.
