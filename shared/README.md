# Lógica compartida

Este espacio alojará contratos y reglas de negocio reutilizables por APK, EXE y backend.

Separación prevista:
- `domain/`: entidades y tipos independientes de interfaz.
- `business-rules/`: validaciones de reservas, caja, inventario y operaciones.
- `permissions/`: políticas de autorización y matriz por usuario/módulo/acción.
- `validation/`: validación de payloads y versiones.
- `synchronization/`: identificadores, contratos, ACKs y resolución de conflictos.

Las reglas sensibles deben volver a validarse en backend. La lógica compartida no sustituye autorización del servidor.
