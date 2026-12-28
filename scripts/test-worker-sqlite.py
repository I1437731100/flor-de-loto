from pathlib import Path
import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE access_levels (
  level INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, description TEXT
);
CREATE TABLE services (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, description TEXT,
  price NUMERIC NOT NULL DEFAULT 0, duration_minutes INTEGER NOT NULL DEFAULT 30,
  active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  catalog_id TEXT
);
CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT NOT NULL);
CREATE TABLE booking_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT, customer_name TEXT NOT NULL, phone TEXT NOT NULL,
  email TEXT, service_id INTEGER NOT NULL, preferred_date TEXT NOT NULL, preferred_time TEXT,
  notes TEXT, consent INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending_approval',
  reviewed_by INTEGER, reviewed_at TEXT, review_notes TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, action TEXT NOT NULL, details TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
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

# Apply the additive production reconciliation against the pre-migration schema.
migration = Path("worker/migrations/20261228_production_schema_reconciliation.sql").read_text(encoding="utf-8")
db.executescript(migration)
booking_columns = {row[1] for row in db.execute("PRAGMA table_info(booking_requests)")}
assert "client_request_id" in booking_columns
assert db.execute("SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='api_rate_limits'").fetchone()[0] == 1
rate_columns = {row[1] for row in db.execute("PRAGMA table_info(api_rate_limits)")}
assert rate_columns == {"bucket_key", "window_started_at", "request_count"}
indexes = db.execute("PRAGMA index_list(booking_requests)").fetchall()
assert any(row[1] == "idx_booking_requests_client_request_id" and row[2] == 1 for row in indexes)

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

# Management review contract: list pending only and allow a single terminal review.
db.execute("INSERT INTO users (id, username) VALUES (7, 'manager')")
db.execute("""INSERT INTO booking_requests
(customer_name, phone, service_id, preferred_date, preferred_time, consent, status)
VALUES ('Cliente de prueba', '+5350000000', 99001, '2099-01-01', '10:00', 1, 'pending_approval')""")
listed = db.execute("""
SELECT br.id, br.customer_name, s.name AS service_name, br.status
FROM booking_requests br INNER JOIN services s ON s.id = br.service_id
WHERE br.status = 'pending_approval'
ORDER BY br.created_at ASC, br.id ASC LIMIT 200
""").fetchall()
assert len(listed) == 1 and listed[0][1] == "Cliente de prueba"
request_id = listed[0][0]
review = db.execute("""
UPDATE booking_requests
SET status = ?, reviewed_by = ?, reviewed_at = datetime('now'), review_notes = ?
WHERE id = ? AND status = 'pending_approval'
""", ("approved", 7, "Cita registrada manualmente", request_id))
assert review.rowcount == 1
repeat = db.execute("""
UPDATE booking_requests SET status = ?, reviewed_by = ?, reviewed_at = datetime('now')
WHERE id = ? AND status = 'pending_approval'
""", ("rejected", 7, request_id))
assert repeat.rowcount == 0
stored = db.execute("SELECT status, reviewed_by, review_notes FROM booking_requests WHERE id = ?", (request_id,)).fetchone()
assert stored == ("approved", 7, "Cita registrada manualmente")
# A retry with the same client request ID must not create a second row.
db.execute("""
INSERT INTO booking_requests
(customer_name, phone, service_id, preferred_date, preferred_time, consent, status, client_request_id)
VALUES ('QA Idempotency', '+15555550100', 99001, '2099-01-02', '11:00', 1, 'pending_approval', 'qa-sqlite-idempotency-001')
ON CONFLICT(client_request_id) DO NOTHING
""")
first_insert_changes = db.execute("SELECT COUNT(*) FROM booking_requests WHERE client_request_id = 'qa-sqlite-idempotency-001'").fetchone()[0]
db.execute("""
INSERT INTO booking_requests
(customer_name, phone, service_id, preferred_date, preferred_time, consent, status, client_request_id)
VALUES ('QA Idempotency', '+15555550100', 99001, '2099-01-02', '11:00', 1, 'pending_approval', 'qa-sqlite-idempotency-001')
ON CONFLICT(client_request_id) DO NOTHING
""")
assert first_insert_changes == 1
assert db.execute("SELECT COUNT(*) FROM booking_requests WHERE client_request_id = 'qa-sqlite-idempotency-001'").fetchone()[0] == 1

print("PASS: production migration, rate-limit schema, booking idempotency, staging seed, published catalog, atomic rate limit, and one-time booking review.")
