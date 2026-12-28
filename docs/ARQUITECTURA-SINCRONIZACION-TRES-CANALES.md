# Arquitectura de integración Flor de Loto: web, Clientas y Gestión

Estado: diseño técnico vinculante para la rama nativa; pendiente de implementación y pruebas de extremo a extremo.
Fecha: 2026-12-28.

## 1. Objetivo y límites

Las tres superficies —web pública, Android Clientas y Android Gestión— comparten un único backend como autoridad de datos. Las aplicaciones Android son nativas; no se adopta WebView como arquitectura final. La web puede conservar su presentación actual, pero todas las escrituras deben pasar por la API autenticada y las mismas reglas de dominio.

No se modifica producción, la D1 productiva, secretos, ni permisos reales durante la implementación. El desarrollo y la validación usan exclusivamente staging y datos sintéticos. No se añaden módulos funcionales: se integran y estabilizan los flujos ya existentes.

## 2. Ley de precedencia y no sobrescritura

La prioridad no es «gana el último cambio». Se aplica esta jerarquía:

1. **Invariantes de seguridad y autorización:** siempre prevalecen; ninguna sincronización puede ampliar permisos ni saltarse validaciones.
2. **Decisiones explícitas aprobadas por la propietaria:** prevalecen en el ámbito y campos que la aprobación identifique.
3. **Datos operativos confirmados por Gestión:** prevalecen sobre propuestas no confirmadas, dentro del permiso del usuario.
4. **Cambios enviados desde la web o Clientas:** se aceptan únicamente para los campos y operaciones permitidos a ese actor. Una solicitud de cita nunca equivale a una cita confirmada.

Esta jerarquía no autoriza a Gestión ni a la web a modificar unilateralmente decisiones reservadas a la propietaria. Los cambios de seguridad, roles, permisos, credenciales, configuración crítica y cualquier operación destructiva o incompatible requieren aprobación expresa de la propietaria. La aprobación debe quedar registrada y vinculada a la versión concreta que se aprueba.

## 3. Registro de cambios

Cada operación sincronizable debe llevar, como mínimo:

- `operation_id`: UUID idempotente generado en el dispositivo.
- `entity_type`, `entity_id` y `operation`.
- `base_revision`: versión del registro que el dispositivo leyó antes de editar.
- `payload`: únicamente los campos modificados, nunca un reemplazo ciego del registro completo.
- `actor_id`, `actor_role`, `source` (web/clientas/gestion) y `device_id`.
- `client_created_at` informativo; el servidor asigna `server_received_at` y la secuencia autoritativa.
- `approval_status` y referencia de aprobación cuando corresponda.

El servidor valida identidad, rol, permiso por campo, versión base y reglas de negocio antes de aplicar. Repetir el mismo `operation_id` no puede duplicar el efecto.

## 4. Resolución de concurrencia

- Si `base_revision` coincide con la revisión vigente, validar y aplicar la operación; incrementar la revisión.
- Si el cambio afecta campos distintos y la combinación es segura, permitir una fusión de campos explícita, validada por reglas de dominio.
- Si dos cambios modifican el mismo campo, si una eliminación compite con una edición, si cambió el estado de una cita o si hay cualquier ambigüedad, no aplicar automáticamente ninguno de los cambios en conflicto.
- Crear un conflicto auditable con las dos versiones y mantener visible el valor vigente.
- Resolver mediante aprobación de la propietaria cuando el conflicto afecte decisiones reservadas, datos críticos o no exista una regla inequívoca. La resolución identifica qué versión o combinación se acepta y deja una nueva revisión.
- Nunca utilizar «última escritura gana» como política general.

## 5. Trabajo sin conexión

- La app guarda localmente una operación pendiente, con su UUID y revisión base; muestra claramente «Pendiente de sincronización».
- La cola local se conserva ante cierres y reinicios. Se reintenta al recuperar conectividad con backoff y restricciones de red.
- Al reconectar, el servidor vuelve a validar permisos, versión y estado actual. La copia local no reemplaza automáticamente la versión del servidor.
- Resultado de cada operación: `applied`, `already_applied`, `needs_approval`, `conflict` o `rejected`. El cliente actualiza su estado local según esa respuesta.
- Una operación pendiente o en conflicto no se presenta como confirmada.

## 6. Autoridad por tipo de dato

| Dato / operación | Autoridad de escritura | Regla |
|---|---|---|
| Solicitud de cita de Clientas | Clientas | Crear solicitud; no confirmar disponibilidad ni cita. |
| Confirmación, rechazo y estado de cita | Gestión según rol; propietaria según permisos | Validar estado y versión; auditar transición. |
| Perfil y datos de contacto de una clienta | Clienta sobre su propio perfil; Gestión según permiso | No permitir que una edición offline antigua restaure datos obsoletos. |
| Servicios, precios, horarios y configuración comercial | Gestión autorizada; aprobación de propietaria en cambios reservados | Versionado y aprobación donde corresponda. |
| Usuarios, roles, permisos y accesos | Propietaria / nivel expresamente autorizado | Aprobación explícita; jamás aceptar cambios desde Clientas o web pública. |
| Historial y auditoría | Backend | Inmutable desde los clientes. |

La matriz debe ajustarse a los roles reales ya definidos en el backend; no se inventan permisos ni se amplía el alcance.

## 7. Contrato de sincronización

La API compartida debe ofrecer operaciones autenticadas de lectura incremental y envío de cambios, con cursor de servidor y revisión por entidad. Las respuestas deben incluir revisión vigente, estado de cada operación, conflictos y solicitudes de aprobación. Las rutas y nombres definitivos se implementarán después de inspeccionar el Worker y el esquema D1 de staging; este documento no presupone endpoints que aún no existan.

La web y ambas apps deben usar el mismo contrato. No se permite que una app escriba directamente en D1 ni que la web mantenga un conjunto paralelo de datos autoritativos.

## 8. Auditoría y protección

El backend registra actor, rol, origen, dispositivo, operación, valores/campos afectados, revisión anterior y nueva, resultado y aprobación. No registrar contraseñas, tokens, claves ni secretos. Los datos personales se minimizan y se cifran en reposo en el dispositivo cuando corresponda. Las operaciones privilegiadas requieren autenticación vigente y autorización comprobada en servidor.

## 9. Criterios de aceptación

1. La web, Clientas y Gestión leen el mismo estado del backend de staging.
2. Un cambio offline se conserva localmente y se sincroniza al reconectar.
3. La repetición de una operación no duplica registros ni efectos.
4. Un cambio basado en una revisión obsoleta no sobrescribe silenciosamente la revisión actual.
5. Conflictos y cambios reservados quedan pendientes hasta la aprobación autorizada.
6. Las solicitudes de Clientas no se convierten automáticamente en citas confirmadas.
7. Se prueba el ciclo completo desde las tres superficies con cuentas y datos sintéticos.
8. Se ejecutan pruebas de permisos, desconexión, reconexión, duplicados, conflictos, reinicio del dispositivo y regresión.
9. No se publica ni modifica producción hasta completar pruebas y obtener autorización específica.

## 10. Referencia Android previa

La variante Android histórica de Gestión del proyecto `mobile-apk-build` usaba Java `Activity`, Android `WebView` y un `START_URL` compartido. Es evidencia de una configuración que abrió la web empaquetada, no una arquitectura nativa. Solo se reutilizarán sus parámetros Android comprobados cuando sean pertinentes; Clientas y Gestión finales se implementarán con UI nativa y un contrato backend común.
