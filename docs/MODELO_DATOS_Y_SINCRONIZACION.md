# Flor de Loto — Modelo de datos y protocolo offline-first

**Estado:** diseño lógico propuesto; no constituye migración SQL ni esquema aprobado.  
**Fecha:** 26/12/2026.

## 1. Principios de diseño

1. La información se organiza por dominios y entidades, no como un único JSON global.
2. Los datos económicos y operativos tienen historial; no se sobrescriben sin rastro.
3. Cada operación móvil/escritorio recibe un identificador global único y es idempotente.
4. La base local es una réplica operativa acotada, no una copia completa de D1.
5. Los datos privados solo se descargan si el usuario/dispositivo los necesita y tiene permiso.
6. Los cambios de catálogo y configuración se versionan.
7. Los timestamps se almacenan en UTC en formato ISO-8601; la interfaz muestra la zona horaria configurada para el salón.
8. Los importes se guardan como enteros en unidades menores o decimal exacto definido por moneda; nunca usar coma flotante binaria para cálculos monetarios.
9. No asumir que dos monedas pueden sumarse sin una conversión explícita, fecha, tasa y fuente.
10. No ejecutar DDL ni cambiar tablas actuales con este documento.

## 2. Dominios y entidades

| Dominio | Entidades propuestas | Relaciones y notas |
|---|---|---|
| Identidad | users, roles, permissions, user_permissions, sessions, devices | Nivel de acceso y permisos granulares; nivel técnico separado |
| Clientas | clients, client_contacts, client_consents, client_notes | Minimización de datos y consentimiento |
| Catálogo | services, service_categories, service_publication, service_prices | Preservar la tabla legacy `services` y sus FK |
| Reservas | booking_requests, appointments, appointment_services, appointment_status_history | La solicitud pública no equivale a cita aprobada |
| Personal | staff_profiles, staff_shifts, staff_assignments | Separar perfil laboral de cuenta de acceso |
| Operaciones | service_orders, service_order_items, service_consumptions | Vincular servicio realizado, responsable e insumos |
| Inventario | inventory_items, stock_locations, stock_movements, stock_balances | Movimientos inmutables; balance derivado |
| Caja | cash_sessions, cash_movements, payment_allocations | Aperturas/cierres, ingresos/gastos y asignación de cobros |
| Finanzas | expenses, debts, debt_payments, refunds, cash_closures | Reversión y trazabilidad |
| Monedas | currencies, exchange_rates | Tasa, fecha efectiva y procedencia |
| Auditoría | audit_events | Actor, dispositivo, acción, entidad, resultado y correlación |
| Sincronización | sync_devices, sync_operations, sync_cursors, sync_conflicts | Idempotencia, estado y recuperación |

Estas entidades son un modelo conceptual. Antes de crear tablas hay que contrastarlas con cada columna, índice, trigger, clave foránea y dato existente en producción y staging.

## 3. Compatibilidad con el esquema existente

- Preservar `services` y las relaciones que apuntan a `services(id)`.
- Preservar `booking_requests.service_id` como INTEGER FK a `services(id)` con `ON DELETE RESTRICT`.
- Mantener la relación actual de catálogo `fl_services_catalog` mientras se migra progresivamente.
- No eliminar ni renombrar `management_state` en la primera fase. Mantenerlo temporalmente como compatibilidad para la interfaz existente, pero no extenderlo como modelo de datos definitivo.
- No resembrar los 71 servicios existentes en producción ni asumir que staging es clon estructural de producción.
- Inventariar tablas diferentes entre producción/staging antes de cualquier migración.

## 4. Contrato mínimo de una operación sincronizable

Cada operación enviada por un dispositivo debe contener:

| Campo | Propósito |
|---|---|
| operation_id | UUID global; clave idempotente |
| tenant_id | Identidad del salón/instancia, preparada para evitar mezcla de datos |
| device_id | Dispositivo registrado |
| actor_user_id | Usuario autenticado que originó la acción |
| entity_type | Tipo de entidad |
| entity_id | Identificador de entidad afectada |
| operation_type | create, update, approve, reverse, close, etc. |
| schema_version | Versión del contrato de datos |
| base_revision | Revisión que el dispositivo conocía |
| occurred_at | Fecha/hora local de origen con offset |
| recorded_at | Fecha UTC en que se guardó en el dispositivo |
| payload | Datos mínimos validados para la operación |
| payload_hash | Integridad y detección de repetición alterada |
| status | pending, accepted, rejected, conflict |
| server_revision | Revisión asignada por el servidor tras aceptar |

El servidor debe responder por cada `operation_id` con un resultado explícito: aceptada, ya procesada, rechazada o conflicto. Repetir el mismo identificador y contenido no puede duplicar efectos; repetir el mismo identificador con contenido distinto debe rechazarse y registrarse.

## 5. Estados de sincronización

```text
LOCAL_DRAFT
    |
    v
PENDING
    |------ sin red ------> PENDING (persistente)
    |
    v
SENDING
    |------ timeout ------> RETRY_WAIT
    |------ rechazo ------> REJECTED (visible)
    |------ conflicto ----> CONFLICT (requiere resolución)
    |
    v
ACCEPTED
    |
    v
ACKNOWLEDGED + server_revision
```

No borrar de la cola los registros rechazados o en conflicto. Permitir inspección, corrección controlada y reenvío con un nuevo operation_id cuando se trate de una nueva operación de negocio.

## 6. Resolución por tipo de dato

| Tipo | Estrategia |
|---|---|
| Solicitud pública de reserva | Idempotencia por request ID; aprobación manual en Dirección |
| Agenda | Control de revisión; cambios incompatibles a revisión |
| Ficha de clienta | Actualización por campos permitidos; detectar conflictos de campos sensibles |
| Catálogo y precios | Solo autoridad autorizada; publicación con versión y vigencia |
| Inventario | Registrar movimientos; no sincronizar solo un saldo sobrescrito |
| Cobros y caja | Eventos inmutables, idempotencia y reversión auditada |
| Deudas y pagos | Aplicaciones explícitas a deuda; no inferir ni sobrescribir saldo |
| Cierres | Bloqueo lógico y reapertura solo mediante autorización y evento auditado |
| Permisos | Requiere autoridad central; no se elevan permisos offline |
| Informes | Calcular sobre datos consolidados y definir claramente si el reporte local es provisional |

No usar “última escritura gana” para caja, inventario, deudas, permisos ni cierres.

## 7. Secuencia de sincronización

1. La app abre una transacción SQLite local.
2. Guarda la operación y actualiza la proyección local dentro de la misma transacción.
3. Confirma al usuario que el registro quedó guardado localmente; muestra si está pendiente de sincronización.
4. Al detectar red, autentica dispositivo y usuario.
5. Envía un lote limitado con cursor, versión y operación idempotente.
6. El backend valida sesión, permiso actual, versión de esquema, integridad, reglas de negocio y duplicados.
7. Procesa cada operación con resultado individual; no asumir que el lote completo fue aceptado.
8. La app conserva fallos y conflictos y aplica ACKs aceptados.
9. Descarga cambios autorizados desde el último cursor confirmado.
10. Actualiza el cursor solo después de persistir los cambios descargados localmente.

## 8. Sincronización LAN sin Internet

La LAN es una mejora opcional, no requisito para que el sistema sea seguro:

- Un dispositivo autorizado puede actuar como relé temporal, no como servidor maestro de permisos.
- Descubrir pares de forma explícita y autenticada; no aceptar conexiones anónimas.
- Usar TLS local o un canal autenticado equivalente y claves/dispositivos registrados.
- Intercambiar paquetes firmados/cifrados y limitados por tamaño.
- Replicar operaciones pendientes, no copiar archivos SQLite activos.
- El receptor mantiene el estado “pendiente de validación central” hasta que la autoridad central confirme permisos y reglas.
- Si no hay autoridad central, no autorizar aprobaciones finales ni cierres irreversibles; registrar el evento local con su nivel de riesgo.

La viabilidad de un relé local en la red compartida por hotspot Android/Windows debe probarse con los teléfonos y computadoras reales del salón.

## 9. Seguridad y privacidad

- Cifrado de base local y copias; claves protegidas por almacén seguro del sistema operativo.
- No guardar contraseñas ni claves de API en claro.
- Bloqueo local, expiración de sesión, revocación al reconectar y registro de dispositivo.
- Minimizar clientas/datos descargados a cada perfil.
- No poner datos personales en logs ni query strings.
- Validar permisos en backend por endpoint, entidad y acción.
- Retención y eliminación documentadas según las obligaciones aplicables y la política del salón.

## 10. Pruebas obligatorias

- Modo avión, cierre forzado, reinicio y batería agotada durante una escritura.
- Reintento después de timeout sin duplicar cobros ni reservas.
- Dos dispositivos modificando la misma cita/registro.
- Cambio/revocación de permisos mientras un dispositivo está offline.
- Reloj del dispositivo incorrecto y cambio de zona horaria.
- Paquete corrupto, operación repetida o UUID repetido con payload distinto.
- Pérdida de Internet durante envío y durante descarga.
- Copia de seguridad, restauración y actualización de versión de base local.
- Sincronización LAN con hotspot y Wi-Fi real.
- Restauración de D1 en entorno separado y repetición de sincronización desde cursores.

## 11. Decisiones aún por aprobar

- Campos exactos de cada entidad y política de retención.
- Lista de monedas, precisión decimal y reglas de tasa de cambio.
- Qué operaciones se permiten provisionalmente offline y cuáles requieren aprobación central.
- Quién puede autorizar reversos, reaperturas y ajustes de caja.
- Si la propietaria quiere sincronización LAN directa APK↔EXE en la primera entrega o solo como fase posterior.
- Frecuencia de backup local/central y destino gratuito accesible desde Cuba.
