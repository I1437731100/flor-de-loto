-- Flor de Loto — booking request idempotency
-- Apply ONLY to a database where PRAGMA table_info(booking_requests)
-- confirms that client_request_id does not exist.
-- The current staging database already has this column and index.
-- Production rollout requires a verified D1 backup and explicit release approval.

ALTER TABLE booking_requests
  ADD COLUMN client_request_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_booking_requests_client_request_id
  ON booking_requests(client_request_id);
