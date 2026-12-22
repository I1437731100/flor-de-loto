from pathlib import Path
import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE access_levels (
  level INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, description TEXT
);
CREATE TABLE api_rate_limits (
  bucket_key TEXT PRIMARY KEY, window_started_at TEXT NOT NULL,
  request_count INTEGER DEFAULT 0
);
CREATE TABLE services (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, description TEXT,
  price NUMERIC NOT NULL DEFAULT 0, duration_minutes INTEGER NOT NULL DEFAULT 30,
  active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  catalog_id TEXT
);
CREATE TABLE fl_services_catalog (
  id TEXT PRIMARY KEY, category_key TEXT NOT NULL, category_name TEXT NOT NULL,
  category_order INTEGER NOT NULL DEFAULT 0, name TEXT NOT NULL, description TEXT,
  price_type TEXT NOT NULL DEFAULT 'fixed', price_amount_cents INTEGER,
  price_min_cents INTEGER, price_max_cents INTEGER,
  currency TEXT NOT NULL DEFAULT 'USD', public_price TEXT NOT NULL,
  duration_minutes INTEGER, bookable INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1, published INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0, source_url TEXT,
  source_checked_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
""")

# Execute the exact staging seed committed to the repository.
seed = Path("worker/staging-seed.sql").read_text(encoding="utf-8")
db.executescript(seed)
assert db.execute("SELECT COUNT(*) FROM access_levels").fetchone()[0] == 4
assert db.execute("SELECT COUNT(*) FROM fl_services_catalog").fetchone()[0] == 4
assert db.execute("SELECT COUNT(*) FROM services").fetchone()[0] == 4

public_sql = """
SELECT s.id, s.name, s.description, s.duration_minutes, s.price,
  COALESCE(NULLIF(c.public_price, ''), CAST(s.price AS TEXT)) AS public_price,
  s.active, c.published, c.bookable, c.category_key, c.category_name
FROM services s
INNER JOIN fl_services_catalog c ON c.id = s.catalog_id
WHERE s.active = 1 AND c.active = 1 AND c.published = 1
ORDER BY COALESCE(c.sort_order, 999999), s.name COLLATE NOCASE
"""
public_ids = [row[0] for row in db.execute(public_sql).fetchall()]
assert public_ids == [99001, 99004], public_ids

booking_sql = """
SELECT s.id FROM services s
INNER JOIN fl_services_catalog c ON c.id = s.catalog_id
WHERE (CAST(s.id AS TEXT) = ? OR s.name = ? COLLATE NOCASE)
  AND s.active = 1 AND c.active = 1 AND c.published = 1 AND c.bookable = 1
LIMIT 1
"""
assert db.execute(booking_sql, ("99001", "99001")).fetchone()[0] == 99001
for service_id in ("99002", "99003", "99004"):
    assert db.execute(booking_sql, (service_id, service_id)).fetchone() is None

rate_sql = """
INSERT INTO api_rate_limits (bucket_key, window_started_at, request_count)
VALUES (?, datetime('now'), 1)
ON CONFLICT(bucket_key) DO UPDATE SET
  request_count = CASE WHEN window_started_at <= datetime('now', ?) THEN 1 ELSE request_count + 1 END,
  window_started_at = CASE WHEN window_started_at <= datetime('now', ?) THEN datetime('now') ELSE window_started_at END
RETURNING request_count, window_started_at
"""
counts = [
    db.execute(rate_sql, ("login-ip", "-900 seconds", "-900 seconds")).fetchone()[0]
    for _ in range(21)
]
assert counts[-1] == 21, counts
db.execute("UPDATE api_rate_limits SET window_started_at = datetime('now', '-20 minutes') WHERE bucket_key = 'login-ip'")
reset_count = db.execute(rate_sql, ("login-ip", "-900 seconds", "-900 seconds")).fetchone()[0]
assert reset_count == 1, reset_count

print("PASS: staging seed, published catalog, active state, bookable reservations, atomic rate limit and window reset.")
