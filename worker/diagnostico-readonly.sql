-- FLOR DE LOTO — Diagnóstico de compatibilidad D1
-- SOLO LECTURA. Ejecutar cada consulta por separado en Cloudflare D1.
-- No muestra contraseñas, hashes, tokens, teléfonos, correos ni valores de configuración.

-- 1) ¿Cuántos servicios operativos están enlazados a un registro real del catálogo?
SELECT
  COUNT(*) AS servicios,
  SUM(CASE WHEN s.catalog_id IS NOT NULL THEN 1 ELSE 0 END) AS con_catalog_id,
  SUM(CASE WHEN c.id IS NOT NULL THEN 1 ELSE 0 END) AS enlace_valido
FROM services s
LEFT JOIN fl_services_catalog c ON c.id = s.catalog_id;

-- 2) Detectar enlaces nulos o rotos (máximo 20 filas).
SELECT s.id, s.name, s.catalog_id
FROM services s
LEFT JOIN fl_services_catalog c ON c.id = s.catalog_id
WHERE s.catalog_id IS NULL OR c.id IS NULL
LIMIT 20;

-- 3) Distribución del catálogo por actividad, publicación y reserva.
SELECT
  active,
  published,
  bookable,
  COUNT(*) AS cantidad
FROM fl_services_catalog
GROUP BY active, published, bookable
ORDER BY active DESC, published DESC, bookable DESC;

-- 4) Comparación de servicios y catálogo (muestra máxima de 20; no contiene datos personales).
SELECT
  s.id,
  s.name,
  s.active AS servicio_activo,
  c.active AS catalogo_activo,
  c.published,
  c.bookable
FROM services s
LEFT JOIN fl_services_catalog c ON c.id = s.catalog_id
ORDER BY s.id
LIMIT 20;

-- 5) Estado real de sesiones: distingue revocadas, vigentes y vencidas.
SELECT
  COUNT(*) AS total,
  SUM(CASE WHEN revoked = 1 THEN 1 ELSE 0 END) AS revocadas,
  SUM(CASE WHEN revoked = 0 AND expires_at > datetime('now') THEN 1 ELSE 0 END) AS vigentes,
  SUM(CASE WHEN revoked = 0 AND expires_at <= datetime('now') THEN 1 ELSE 0 END) AS vencidas_no_revocadas
FROM sessions;

-- 6) Estado agregado de la tabla de límites de frecuencia (si ya hay registros).
SELECT COUNT(*) AS buckets_registrados
FROM api_rate_limits;
