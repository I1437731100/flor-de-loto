# Flor de Loto — Plan de entrega comercial y aceptación

**Documento de trabajo:** 22 de diciembre de 2026  
**Proyecto:** Flor de Loto · Atelier de Belleza  
**Entorno público:** https://flor-de-loto-d0q.pages.dev/  
**API de producción:** https://flor-de-loto-api.isnielbh88.workers.dev  
**Repositorio:** https://github.com/I1437731100/flor-de-loto

> Este documento separa lo que ya está desplegado de lo que aún necesita pruebas. No constituye una certificación de seguridad, contabilidad ni disponibilidad permanente.

## 1. Objetivo de la entrega

Entregar a la propietaria una solución digital para presentar el salón, gestionar operaciones y disponer de una base técnica mantenible. La entrega debe acompañarse de demostración, capacitación, registro de aceptación y un acuerdo de soporte.

## 2. Estado conocido del proyecto

### Disponible o realizado

- Web FL publicada en Cloudflare Pages.
- API de producción desplegada en Cloudflare Workers.
- Base de datos D1 de producción vinculada a la API.
- Se confirmó previamente el funcionamiento de la web y del acceso a Sala VIP tras resolver el origen CORS.
- Repositorio GitHub con el código del proyecto.
- Rama de auditoría `audit/flor-de-loto-2026-12-22` y PR #3 abierta como borrador; no fusionar hasta cerrar validaciones.
- Worker de staging guardado como `worker/FLOR_DE_LOTO_WORKER_STAGING.js`.
- Base D1 de staging y Worker de staging creados y vinculados.
- La ruta `/health` del Worker staging respondió correctamente con la base de datos conectada.

### Pendiente de aceptación técnica

- Bootstrap del usuario maestro en staging: completado; el endpoint respondió que la inicialización ya existía.
- Autenticación del usuario maestro y verificación de sesión en staging: completadas según confirmación del usuario (HTTP 200 y acceso correcto).
- Pendiente: verificar cambio de contraseña, cierre de sesión y permisos por nivel.
- Ejecutar pruebas funcionales de usuarios, servicios, estado de gestión y solicitudes de reserva.
- Confirmar CORS del entorno de staging sin autorizar innecesariamente el dominio de producción.
- Realizar y verificar una copia de seguridad de D1 de producción y documentar restauración antes de cualquier cambio de producción.
- Revisar el flujo offline/sincronización en dispositivos reales y condiciones de conectividad limitada.
- Cerrar la revisión de PR #3; no fusionar por el mero hecho de que staging responda en `/health`.

## 3. Separación de entornos y protección

| Entorno | Uso | Regla |
|---|---|---|
| Producción | Operación real del salón | No modificar durante las pruebas de staging. |
| Staging | Pruebas con datos sintéticos | No introducir datos personales reales de clientas. |
| GitHub, rama audit | Revisión y trazabilidad | No fusionar la PR hasta completar aceptación y backup. |

**Credenciales:** las claves `OWNER_MASTER_KEY` y `OWNER_BOOTSTRAP_KEY` deben permanecer como secretos de Cloudflare. Nunca escribirlas en el repositorio, mensajes, capturas ni documentación. `OWNER_BOOTSTRAP_KEY` es temporal y debe retirarse del Worker de staging inmediatamente después de un bootstrap exitoso.

## 4. Pruebas de aceptación antes de declarar la entrega técnica

- [ ] `GET /health` devuelve `ok: true` y `database: connected` en staging.
- [x] Usuario maestro ya inicializado en staging (bootstrap previo confirmado por la API).
- [ ] Se retira el secreto temporal de bootstrap y se confirma su retirada.
- [x] Acceso maestro se autentica y la sesión queda verificada (HTTP 200 confirmado por el usuario).
- [ ] Los niveles de acceso 0, 1, 2 y 3 respetan los permisos definidos.
- [ ] Un usuario sin permiso no puede acceder a funciones restringidas.
- [ ] Cambio de contraseña y cierre/revocación de sesión funcionan.
- [ ] Catálogo y servicios se leen y actualizan según permisos.
- [ ] Solicitudes de reserva se reciben y quedan sujetas a aprobación manual.
- [ ] Se verifica el comportamiento ante pérdida y recuperación de conexión.
- [ ] Existe backup de producción y evidencia de que puede restaurarse.
- [ ] La propietaria realiza una demostración guiada y firma/acepta el alcance entregado.

Una casilla sin evidencia debe permanecer pendiente. Un `/health` correcto confirma conectividad API-D1, no certifica por sí solo los demás módulos.

## 5. Alcance de la entrega a la propietaria

La propuesta de entrega puede incluir, una vez verificadas las funciones correspondientes:

1. Web pública del salón y presentación de servicios.
2. Acceso privado de gestión.
3. Administración de usuarios y permisos.
4. Catálogo y servicios publicables.
5. Gestión de reservas y aprobación manual.
6. Registro y control de operaciones del salón según los módulos habilitados.
7. Informes y trazabilidad disponibles en la versión aceptada.
8. Capacitación inicial y guía de operación.
9. Entrega de inventario técnico: dominios, proyecto Cloudflare, base de datos, repositorio y responsables de acceso.

No anunciar como terminadas funciones que no hayan sido probadas en el entorno real correspondiente.

## 6. Modelo comercial recomendado

Separar el trabajo en conceptos visibles y medibles. Así el valor no depende de una única cuota anual ni de prometer soporte ilimitado.

### A. Implementación y puesta en marcha
Pago por configuración, adaptación, pruebas, carga inicial acordada, capacitación y entrega formal. Puede dividirse en hitos: inicio, demostración funcional y aceptación.

### B. Servicio mensual de gestión tecnológica
Cuota periódica por soporte acordado, revisión de funcionamiento, asistencia a la propietaria, pequeñas actualizaciones y seguimiento. Definir horario, canales, tiempo de respuesta y límite de horas o solicitudes.

### C. Mejoras y trabajos extraordinarios
Presupuesto independiente para nuevos módulos, campañas, cambios de diseño, automatizaciones, integraciones, informes especiales o ampliaciones.

### D. Servicios de marketing digital
Plan separado para calendario de publicaciones, diseño de piezas, campañas, seguimiento de métricas y optimización de presencia en Facebook e Instagram. La inversión publicitaria, si existiera y fuera viable, no se confunde con los honorarios del servicio.

### Registro de pagos
Cada cobro presencial debe registrarse en FL Gestión tan pronto como sea posible, con fecha, concepto, importe, moneda, método y estado. Emitir comprobante o constancia acordada con la clienta y conciliar los cobros en los cierres. Las monedas, tasas y obligaciones fiscales deben acordarse conforme a las reglas aplicables en Cuba; este documento no sustituye asesoría contable o legal.

## 7. Hoja de aceptación comercial

Antes de iniciar el servicio, completar por escrito:

- Cliente/negocio: Flor de Loto · Atelier de Belleza.
- Proveedor del servicio: ______________________________
- Fecha de inicio: ______________________________
- Alcance incluido: ______________________________
- Entregables e hitos: ______________________________
- Importe y moneda por cada hito: ______________________________
- Cuota de mantenimiento y qué incluye: ______________________________
- Servicios excluidos y tarifas extraordinarias: ______________________________
- Responsables de cuentas, claves y copias de seguridad: ______________________________
- Aceptación de la propietaria: ______________________________

## 8. Presentación comercial preparada

- Presentación ejecutiva para la propietaria: `docs/PRESENTACION_FLOR_DE_LOTO_PROPIETARIA.md`.
- Propuesta de servicios profesionales: `docs/PROPUESTA_SERVICIOS_PROFESIONALES_FL.md`.
- Guion de demostración, límites de lo que puede prometerse y reglas para usar datos ficticios incluidos en la presentación.

La presentación comercial está preparada. La entrega funcional definitiva se cerrará durante la demostración y la corrección de defectos que se detecten, sin detener el avance por pruebas preventivas adicionales que no sean imprescindibles para operar con seguridad.

## 9. Condición para declarar el proyecto entregado

La entrega comercial se considera aceptada cuando la propietaria ha visto una demostración de los módulos incluidos, se han documentado las limitaciones conocidas, ha recibido la capacitación y ambas partes han acordado por escrito el alcance, los pagos y el soporte.

**Estado actual (22-12-2026):** proyecto publicado; staging conectado; tablas `api_rate_limits` y `audit_log` reparadas; autenticación maestra y sesión de staging confirmadas por el usuario. Siguen pendientes las pruebas de permisos y módulos, la revisión de seguridad, backup/restauración y la aceptación técnica/comercial formal.
