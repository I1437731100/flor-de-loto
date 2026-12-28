import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import worker from "../worker/index.js";

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const tokenOwner = "fl-staging-owner-test-token";
const tokenStaff = "fl-staging-staff-test-token";
const tokenManager = "fl-staging-manager-test-token";
const hash = async value => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)))]
  .map(x => x.toString(16).padStart(2, "0")).join("");
const sessions = new Map([
  [await hash(tokenOwner), { id: 30, username: "qa-owner", access_level: 3, active: 1, must_change_password: 0 }],
  [await hash(tokenStaff), { id: 31, username: "qa-staff", access_level: 1, active: 1, must_change_password: 0 }],
  [await hash(tokenManager), { id: 32, username: "qa-manager", access_level: 2, active: 1, must_change_password: 0 }]
]);
const requests = new Map([
  [701, { id: 701, customer_name: "QA Cliente Uno", phone: "+53500000001", email: null, service_id: 1, service_name: "Servicio sintético", preferred_date: "2099-01-10", preferred_time: "10:00", notes: "Prueba automatizada", status: "pending_approval", created_at: "2026-12-28 10:00:00" }],
  [702, { id: 702, customer_name: "QA Cliente Dos", phone: "+53500000002", email: null, service_id: 1, service_name: "Servicio sintético", preferred_date: "2099-01-11", preferred_time: "11:00", notes: "", status: "pending_approval", created_at: "2026-12-28 10:01:00" }]
]);
const auditRows = [];
const rateBuckets = new Map();

const DB = {
  prepare(sql) {
    let params = [];
    const normalized = sql.replace(/\s+/g, " ").trim();
    return {
      bind(...values) { params = values; return this; },
      async first() {
        if (normalized.includes("INSERT INTO api_rate_limits")) {
          const bucket = params[0];
          const row = rateBuckets.get(bucket) || { request_count: 0, window_started_at: "2026-12-28 10:03:00" };
          row.request_count += 1;
          rateBuckets.set(bucket, row);
          return { ...row };
        }
        if (normalized.includes("FROM sessions s JOIN users u")) {
          const user = sessions.get(params[0]);
          return user ? { ...user, session_id: "qa-session", user_id: user.id, expires_at: "2099-01-01 00:00:00" } : null;
        }
        if (normalized.includes("FROM services s") && normalized.includes("catalog_id")) return { id: 1 };
        if (normalized.includes("FROM management_state")) return { payload: "{}" };
        if (normalized.includes("FROM booking_requests WHERE client_request_id")) {
          return [...requests.values()].find(x => x.client_request_id === params[0]) || null;
        }
        throw new Error("Unexpected first() SQL in booking API test: " + normalized);
      },
      async all() {
        if (normalized.includes("FROM booking_requests br") && normalized.includes("pending_approval")) {
          const rows = [...requests.values()].filter(x => x.status === "pending_approval")
            .sort((a,b) => a.created_at.localeCompare(b.created_at)).slice(0,200);
          return { results: rows };
        }
        throw new Error("Unexpected all() SQL in booking API test: " + normalized);
      },
      async run() {
        if (normalized.startsWith("UPDATE booking_requests")) {
          const [status, reviewedBy, reviewNotes, requestId] = params;
          const item = requests.get(requestId);
          if (!item || item.status !== "pending_approval") return { meta: { changes: 0 } };
          Object.assign(item, { status, reviewed_by: reviewedBy, reviewed_at: "2026-12-28 10:02:00", review_notes: reviewNotes });
          return { meta: { changes: 1 } };
        }
        if (normalized.startsWith("INSERT INTO booking_requests")) {
          const [customerName, phone, email, serviceId, preferredDate, preferredTime, notes, clientRequestId] = params;
          if (clientRequestId && [...requests.values()].some(x => x.client_request_id === clientRequestId))
            return { meta: { changes: 0, last_row_id: 0 } };
          const id = Math.max(...requests.keys()) + 1;
          requests.set(id, { id, customer_name: customerName, phone, email, service_id: Number(serviceId),
            service_name: "Servicio sintético", preferred_date: preferredDate, preferred_time: preferredTime,
            notes, status: "pending_approval", client_request_id: clientRequestId || null,
            created_at: "2026-12-28 10:03:00" });
          return { meta: { changes: 1, last_row_id: id } };
        }
        if (normalized.startsWith("INSERT INTO audit_log")) {
          auditRows.push({ user_id: params[0], action: params[1], details: params[2] });
          return { meta: { changes: 1 } };
        }
        throw new Error("Unexpected run() SQL in booking API test: " + normalized);
      }
    };
  }
};
const env = { DB, ALLOWED_ORIGINS: "https://preview.flor-de-loto.test" };
async function call(path, { method = "GET", token = tokenOwner, body, ip } = {}) {
  const headers = { Origin: "https://preview.flor-de-loto.test" };
  if (ip) headers["CF-Connecting-IP"] = ip;
  if (token) headers.Authorization = "Bearer " + token;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const req = new Request("https://api.flor-de-loto.test" + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body)
  });
  const response = await worker.fetch(req, env);
  return { status: response.status, data: await response.json(), headers: response.headers };
}

const bookingPayload = {
  customer_name: "QA Cliente Tres", phone: "+53500000003", email: "qa3@example.test",
  service_id: "1", preferred_date: "2099-01-12", preferred_time: "12:00",
  notes: "Prueba idempotente", consent: true, client_request_id: "qa-booking-idempotency-001"
};
const createdBooking = await call("/public/booking-requests", { method: "POST", token: null, body: bookingPayload, ip: "203.0.113.10" });
assert.equal(createdBooking.status, 201);
assert.equal(createdBooking.data.status, "pending_approval");
assert.equal(requests.size, 3);
const repeatedBooking = await call("/public/booking-requests", { method: "POST", token: null, body: bookingPayload, ip: "203.0.113.10" });
assert.equal(repeatedBooking.status, 200);
assert.equal(repeatedBooking.data.duplicate, true);
assert.equal(repeatedBooking.data.request_id, createdBooking.data.request_id);
assert.equal(requests.size, 3, "A retry with the same client_request_id must not create another booking request");
assert.equal(rateBuckets.size, 1, "Requests with a client IP must exercise the atomic rate-limit binding");
assert.equal([...rateBuckets.values()][0].request_count, 2);

const listed = await call("/public/booking-requests");
assert.equal(listed.status, 200);
assert.equal(listed.data.requests.length, 3);
assert.equal(listed.data.requests[0].id, 701);
assert.equal(listed.headers.get("Access-Control-Allow-Origin"), "https://preview.flor-de-loto.test");

const staffList = await call("/public/booking-requests", { token: tokenStaff });
assert.equal(staffList.status, 403, "Staff level 1 must not list management booking requests");

const managerList = await call("/public/booking-requests", { token: tokenManager });
assert.equal(managerList.status, 200, "Management level 2 must list booking requests");
assert.equal(managerList.data.requests.length, 3);
const managerCentralState = await call("/management/state", { token: tokenManager });
assert.equal(managerCentralState.status, 403, "Management level 2 must not access the owner central snapshot");

const approved = await call("/public/booking-requests/701/review", {
  method: "POST", body: { status: "approved", review_notes: "Cita registrada manualmente" }
});
assert.equal(approved.status, 200);
assert.equal(approved.data.status, "approved");
assert.equal(requests.get(701).reviewed_by, 30);

const duplicate = await call("/public/booking-requests/701/review", {
  method: "POST", body: { status: "rejected", review_notes: "Duplicada" }
});
assert.equal(duplicate.status, 409, "A reviewed request cannot be reviewed a second time");

const rejected = await call("/public/booking-requests/702/review", {
  method: "POST", body: { status: "rejected", review_notes: "No hay disponibilidad" }
});
assert.equal(rejected.status, 200);
assert.equal(requests.get(702).status, "rejected");

requests.set(703, { id: 703, customer_name: "QA Cliente Tres", phone: "+53500000004", email: null, service_id: 1, service_name: "Servicio sintético", preferred_date: "2099-01-12", preferred_time: "12:00", notes: "Revisión por Gestión", status: "pending_approval", created_at: "2026-12-28 10:02:30" });

const managerRejected = await call("/public/booking-requests/703/review", {
  method: "POST", token: tokenManager,
  body: { status: "rejected", review_notes: "Revisión de Gestión nivel 2" }
});
assert.equal(managerRejected.status, 200);
assert.equal(requests.get(703).status, "rejected");
assert.equal(auditRows.length, 3);
assert.deepEqual(auditRows.map(x => x.user_id), [30, 30, 32]);
assert.ok(auditRows.every(x => x.action === "booking_request.reviewed"));

const anonymous = await call("/public/booking-requests", { token: null });
assert.equal(anonymous.status, 403);
console.log("PASS: Worker handler contract — owner and manager listing/review, staff and anonymous denial, central-state isolation, attribution, audit, idempotency and CORS.");
