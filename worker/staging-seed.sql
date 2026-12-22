-- SOLO PARA flor-de-loto-staging. NUNCA ejecutar en flor-de-loto-db.
-- Datos ficticios; no incluye clientes, usuarios reales, contraseñas, hashes ni sesiones.
-- Ejecutar después de importar el esquema exacto (schema-only).

INSERT OR IGNORE INTO access_levels (level, name, description) VALUES
(0, 'Propietario maestro', 'Acceso exclusivo'),
(1, 'Personal', 'Acceso operativo'),
(2, 'Gestion', 'Administracion'),
(3, 'Propietaria', 'Administracion general');

INSERT OR IGNORE INTO fl_services_catalog (
  id, category_key, category_name, category_order, name, description,
  price_type, price_amount_cents, price_min_cents, price_max_cents,
  currency, public_price, duration_minutes, bookable, active, published,
  sort_order, source_url, source_checked_at, created_at, updated_at
) VALUES
('stg-public-bookable', 'staging', 'Pruebas', 999, 'Servicio de prueba público', 'Registro ficticio para pruebas de integración.', 'fixed', 10000, NULL, NULL, 'CUP', '100 CUP', 30, 1, 1, 1, 999, NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('stg-unpublished', 'staging', 'Pruebas', 999, 'Servicio de prueba oculto', 'Registro ficticio no publicado.', 'fixed', 12000, NULL, NULL, 'CUP', '120 CUP', 40, 1, 1, 0, 1000, NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('stg-inactive', 'staging', 'Pruebas', 999, 'Servicio de prueba inactivo', 'Registro ficticio inactivo.', 'fixed', 13000, NULL, NULL, 'CUP', '130 CUP', 45, 1, 0, 1, 1001, NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('stg-not-bookable', 'staging', 'Pruebas', 999, 'Servicio de prueba no reservable', 'Registro ficticio publicado pero no reservable.', 'fixed', 14000, NULL, NULL, 'CUP', '140 CUP', 50, 0, 1, 1, 1002, NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO services (
  id, name, description, price, duration_minutes, active, catalog_id
) VALUES
(99001, 'Servicio de prueba público', 'Registro ficticio para pruebas de integración.', 100, 30, 1, 'stg-public-bookable'),
(99002, 'Servicio de prueba oculto', 'Registro ficticio no publicado.', 120, 40, 1, 'stg-unpublished'),
(99003, 'Servicio de prueba inactivo', 'Registro ficticio inactivo.', 130, 45, 1, 'stg-inactive'),
(99004, 'Servicio de prueba no reservable', 'Registro ficticio publicado pero no reservable.', 140, 50, 1, 'stg-not-bookable');
