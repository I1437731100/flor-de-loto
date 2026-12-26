# Backend — límites de API

El Worker existente se mantiene como punto de partida; no se sustituye en esta reorganización.

Separar contratos en:
- API pública: contenido publicado y solicitudes de reserva.
- API autenticada: sesión, identidad y datos autorizados.
- API de dirección: operaciones de propietaria y configuración.
- API operativa: endpoints limitados por permisos granulares.
- API de sincronización: lotes idempotentes, cursores, ACKs y conflictos.

El endpoint heredado `/management/state` se conserva temporalmente por compatibilidad; no debe convertirse en el contrato definitivo de APK/EXE. Migrar por dominio y retirar solo después de comprobar que no hay dependencias activas.

No desplegar este diseño ni modificar bindings, secretos, Workers o D1 desde esta carpeta.
