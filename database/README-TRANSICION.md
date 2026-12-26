# Base de datos — reglas de transición

La base de datos central actual contiene estructuras heredadas que deben preservarse durante la migración gradual.

Reglas:
- no borrar/renombrar `services`;
- conservar `booking_requests.service_id` y su FK a `services(id)` con `ON DELETE RESTRICT`;
- conservar `fl_services_catalog` mientras se migra el catálogo;
- mantener temporalmente `management_state` para compatibilidad;
- no volver a sembrar los servicios existentes;
- no asumir paridad entre producción y staging;
- migraciones aditivas, numeradas, revisadas y probadas con restauración.

El modelo conceptual y los campos candidatos están en `docs/MODELO_DATOS_Y_SINCRONIZACION.md`. Este archivo no contiene DDL ejecutable ni autoriza migraciones.
