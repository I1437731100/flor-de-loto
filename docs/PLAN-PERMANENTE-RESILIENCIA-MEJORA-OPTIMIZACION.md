# Flor de Loto — Plan permanente de resiliencia, mejora y optimización

**Estado:** política operativa vigente  
**Alcance:** web pública, Clientas, Gestión, Worker/API, D1, PWA y APK Android existentes.  
**Regla de alcance:** estabilizar, corregir, consolidar y optimizar lo existente. No añadir módulos, productos ni funciones nuevas.

## 1. Objetivo y criterio de cierre

Mantener el servicio disponible, íntegro, seguro, recuperable y coherente entre web, Clientas, Gestión y backend. El cierre técnico integral exige evidencia verificable de los flujos críticos, recuperación, seguridad, compatibilidad y despliegue controlado. Una compilación correcta o CI verde no sustituye pruebas autenticadas ni pruebas físicas.

## 2. Ciclo permanente de trabajo

Cada ciclo sigue el orden: observar → medir → priorizar riesgo → corregir → probar → desplegar al entorno permitido → verificar → documentar → revisar regresiones. Los defectos de seguridad, pérdida/corrupción de datos, permisos incorrectos y fallos de reserva tienen prioridad sobre mejoras visuales.

## 3. Resiliencia y continuidad

- Mantener repositorio Git como fuente de verdad y conservar historial, tags/releases y artefactos identificados por commit.
- Inventariar Workers, bindings, D1, Pages, dominios, entornos y responsables. Nunca copiar secretos a documentación, APK, repositorio o logs.
- Separar DEMO/QA/staging de producción. No reutilizar datos personales reales para pruebas.
- Antes de cualquier migración o despliegue productivo: exportación D1 íntegra, comprobación de tamaño/fecha/hash, copia fuera del entorno de origen, plan de reversión y verificación de compatibilidad.
- Mantener copias periódicas del código y recursos; generar paquete de continuidad con configuración no secreta, inventario, migraciones, procedimientos y hashes.
- Probar restauración en entorno aislado. Una exportación sin prueba de restauración no se considera respaldo validado.
- Registrar RPO/RTO medidos cuando existan pruebas; no prometer tiempos que no hayan sido demostrados.

## 4. Cadencia mínima

| Frecuencia | Actividad | Evidencia |
|---|---|---|
| Cada cambio | revisión de diff, sintaxis, pruebas pertinentes, CI y verificación del entorno | commit, resultados y entorno |
| Diaria durante operación activa | comprobar disponibilidad/API, errores y estado de reservas; exportación D1 cuando exista mecanismo automatizado seguro | registro de ejecución y archivo |
| Semanal | respaldo de repositorio/código/recursos; revisar fallos, dependencias y cambios de infraestructura | inventario y reporte |
| Mensual | paquete de continuidad, revisión de accesos/roles, dependencias, cuotas y configuración | paquete fechado y lista de hallazgos |
| Trimestral | restauración aislada, recuperación de servicio, revisión de seguridad y continuidad | acta de simulacro y tiempos medidos |

Si un mecanismo de exportación/monitorización no está disponible, se registra como brecha con responsable y alternativa manual segura; nunca se marca como completado.

## 5. Calidad funcional y de datos

- Verificar envío de solicitud desde web y Clientas, persistencia única, reintentos idempotentes y estado real de sincronización.
- Verificar lectura y revisión autorizada por Gestión nivel 2 y Propietaria nivel 3; denegar Personal y usuarios anónimos.
- Verificar que Gestión nivel 2 no acceda a estado central, clientas, caja, inventario ni funciones reservadas.
- Aprobación/rechazo no crea ni confirma una cita automáticamente; la coordinación y anotación en agenda oficial siguen siendo explícitas.
- Comprobar auditoría, atribución de actor, protección frente a doble revisión y consistencia de estados.
- Validar offline/online, cola pendiente, recuperación de conexión, conflictos y ausencia de duplicados.
- Usar solo datos sintéticos identificables y eliminables en QA.

## 6. Seguridad

- Mínimo privilegio, sesiones expirables, validación de entrada, CORS explícito, rate limiting, idempotencia y auditoría.
- Revisar secretos y bindings sin leer, imprimir ni trasladar valores.
- No dejar llaves de bootstrap activas innecesariamente; su retirada requiere verificar el mecanismo y no bloquear recuperación legítima.
- No introducir datos personales en logs, capturas, documentación o reportes.
- Revisar dependencias y vulnerabilidades antes de releases; fijar versiones y conservar lockfiles.
- Producción: solo cambios aprobados y con respaldo, migración compatible, ventana controlada, smoke tests y reversión preparada.

## 7. Rendimiento, accesibilidad y experiencia

Optimizar carga inicial, imágenes, caché, consultas, tamaño de bundles y consumo móvil; mantener legibilidad, contraste, navegación táctil, mensajes de error accionables y estados online/offline veraces. Toda optimización debe preservar las reglas de negocio y probarse en dispositivos reales cuando afecte Android o experiencia móvil.

## 8. Puertas de despliegue

1. **Local/CI:** sintaxis, lint/checks existentes, pruebas de contrato, SQLite/migraciones y análisis de dependencias.
2. **Staging:** prueba autenticada con roles reales de QA, flujos de reserva, auditoría, idempotencia, offline/online y smoke tests HTTP.
3. **Android QA:** compilar Clientas y Gestión desde el mismo commit aceptado; comprobar API de staging, IDs, iconos, instalación, actualización y operación física.
4. **Producción:** requiere respaldo verificable, reconciliación de esquema, autorización específica, despliegue gradual, pruebas de humo y observación posterior.
5. **Cierre:** evidencias, inventario final, hashes/versiones, deuda residual explícita, manual de operación/recuperación y aceptación funcional.

## 9. Salvaguardas y autoridad

Las tareas ordinarias, reversibles y no sensibles se ejecutan autónomamente. Se detiene el trabajo antes de acciones que afecten producción, datos reales, secretos, permisos, costes, firma/keystore, cambios irreversibles o publicación final que requieran autorización específica. No se fusiona ni publica una entrega que no haya superado las puertas de aceptación.

## 10. Registro de mejora continua

Cada ciclo debe registrar: fecha, commit, entorno, riesgo observado, cambio aplicado, pruebas ejecutadas, resultado, evidencia, efecto secundario/regresión, rollback disponible y siguiente acción. Los elementos no comprobados se etiquetan **pendientes**, nunca como aprobados.

## 11. Estado inicial al adoptar el plan

- Worker staging v32 y binding al D1 staging: verificados en inspección previa.
- Código principal de integración y candidato Android: ocho archivos compartidos comparados; sincronización confirmada en la última revisión.
- Pruebas automatizadas anteriores: 3/3 jobs PASS en CI #261; no representa aceptación E2E.
- D1 staging: 28 solicitudes sintéticas; solo estaba identificada la cuenta maestra. Se requiere habilitar y validar identidades QA de nivel 2/3 mediante procedimiento seguro.
- Migración productiva de reconciliación: documentada, no aplicada.
- Pruebas autenticadas E2E, APK candidatas instaladas físicamente, restauración aislada y publicación productiva: pendientes.
- No se ha afirmado ni ejecutado respaldo diario automatizado: debe confirmarse una vía técnica y conservar evidencia antes de declararlo operativo.

**Principio permanente:** resiliencia demostrada mediante recuperación probada; calidad demostrada mediante pruebas; mejora demostrada mediante cambios medidos; cierre declarado solo con evidencia integral.
