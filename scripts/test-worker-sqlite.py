import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE api_rate_limits (
  bucket_key TEXT PRIMARY KEY,
  window_started_at TEXT NOT NULL,
  request_count INTEGER DEFAULT 0
);
CREATE TABLE services (
  id INTEGER PRIMARY KEY, name TEXT, description TEXT, price NUMERIC,
  duration_minutes INTEGER, active INTEGER, created_at TEXT, catalog_id TEXT
);
CREATE TABLE fl_services_catalog (
  id TEXT PRIMARY KEY, category_key TEXT, category_name TEXT, category_order INTEGER,
  name TEXT, description TEXT, price_type TEXT, price_amount_cents INTEGER,
  price_min_cents INTEGER, price_max_cents INTEGER, currency TEXT, public_price TEXT,
  duration_minutes INTEGER, bookable INTEGER, active INTEGER, published INTEGER,
  sort_order INTEGER, source_url TEXT, source_checked_at TEXT, created_at TEXT, updated_at TEXT
);
INSERT INTO fl_services_catalog(id,category_key,category_name,name,public_price,duration_minutes,bookable,active,published,sort_order)
VALUES
 ('a','x','X','Visible','$10',30,1,1,1,1),
 ('b','x','X','Hidden','$20',45,1,1,0,2),
 ('c','x','X','Inactive','$30',60,1,0,1,3),
 ('d','x','X','Not bookable','$40',60,0,1,1,4);
INSERT INTO services(id,name,description,price,duration_minutes,active,catalog_id)
VALUES
 (1,'Visible','',10,30,1,'a'),
 (2,'Hidden','',20,45,1,'b'),
 (3,'Inactive','',30,60,1,'c'),
 (4,'Not bookable','',40,60,1,'d');
""")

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
assert public_ids == [1, 4], public_ids

booking_sql = """
SELECT s.id FROM services s
INNER JOIN fl_services_catalog c ON c.id = s.catalog_id
WHERE (CAST(s.id AS TEXT) = ? OR s.name = ? COLLATE NOCASE)
  AND s.active = 1 AND c.active = 1 AND c.published = 1 AND c.bookable = 1
LIMIT 1
"""
assert db.execute(booking_sql, ("1", "1")).fetchone()[0] == 1
for service_id in ("2", "3", "4"):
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

print("PASS: SQLite smoke tests — published catalog, active state, bookable reservations, atomic rate limit and window reset.")
