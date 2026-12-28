-- Flor de Loto — production schema reconciliation for booking reliability
-- Apply ONLY to a database where PRAGMA table_info(booking_requests)
-- confirms that client_request_id does not exist.
-- Current staging already has this column, its unique index and api_rate_limits.
-- Production rollout requires a verified D1 backup and explicit release approval.

CREATE TABLE IF NOT EXISTS api_rate_limits (
  bucket_key TEXT PRIMARY KEY,
  window_started_at TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;

ALTER TABLE booking_requests
  ADD COLUMN client_request_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_booking_requests_client_request_id
  ON booking_requests(client_request_id);
