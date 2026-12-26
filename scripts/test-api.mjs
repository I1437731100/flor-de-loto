import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const API = "https://flor-de-loto-api-staging.isnielbh88.workers.dev";
const ORIGIN = "https://release-fl-gestion-offline-2.flor-de-loto-d0q.pages.dev";
const headers = () => ({ "Content-Type": "application/json", "Accept": "application/json", "Origin": ORIGIN });

const healthResponse = await fetch(API + "/health", { headers: { Origin: ORIGIN } });
assert.equal(healthResponse.status, 200, "health endpoint should respond 200");
assert.equal((await healthResponse.json()).ok, true, "D1 staging should be connected");

const preflight = await fetch(API + "/vip/register", {
  method: "OPTIONS",
  headers: { Origin: ORIGIN, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type" }
});
assert.equal(preflight.status, 204, "VIP registration CORS preflight should pass");
assert.equal(preflight.headers.get("access-control-allow-origin"), ORIGIN);

for (const [path, expected] of [["/management/state",403],["/staff/workspace",403],["/public/booking-requests",403],["/vip/me",401]]) {
  const response = await fetch(API + path);
  assert.equal(response.status, expected, path + " must reject unauthenticated access");
}

const stamp = Date.now();
const email = "vip-test-" + stamp + "-" + randomUUID().slice(0,8) + "@example.test";
const phone = "+535" + String(stamp).slice(-7);
const password = "FL-VIP-Test-" + randomUUID().slice(0,8) + "!";
const registration = { full_name:"Clienta de prueba automatizada", phone, email, password, consent:true };

const createdResponse = await fetch(API + "/vip/register", { method:"POST", headers:headers(), body:JSON.stringify(registration) });
assert.equal(createdResponse.status,201,"valid VIP request should be created");
assert.equal((await createdResponse.json()).status,"pending_approval");

const pendingLogin = await fetch(API + "/vip/login", { method:"POST", headers:headers(), body:JSON.stringify({identifier:email,password}) });
assert.equal(pendingLogin.status,403,"unapproved VIP account must not log in");

const duplicate = await fetch(API + "/vip/register", { method:"POST", headers:headers(), body:JSON.stringify(registration) });
assert.equal(duplicate.status,409,"duplicate VIP email/phone must be rejected");


const serviceResponse = await fetch(API + "/public/services", { headers: { Origin: ORIGIN } });
assert.equal(serviceResponse.status, 200, "public service catalog should be available");
const serviceData = await serviceResponse.json();
assert.ok(serviceData.services?.length, "staging should contain at least one active service");
const bookingDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0,10);
const bookingPayload = { client_request_id:"booking-qa-" + randomUUID(),
    customer_name: "Clienta de reserva QA",
    phone: "+535" + String(Date.now()).slice(-7),
    email: "booking-test-" + Date.now() + "@example.test",
    service_id: serviceData.services[0].id,
    preferred_date: bookingDate,
    preferred_time: "10:30",
    notes: "Solicitud de prueba de integración",
    consent: true
};
const bookingResponse = await fetch(API + "/public/booking-requests", { method:"POST", headers:headers(), body:JSON.stringify(bookingPayload) });
assert.equal(bookingResponse.status,201,"public booking request should be stored for manual review");
const bookingCreated=await bookingResponse.json();
assert.equal(bookingCreated.status,"pending_approval");
const bookingRetry=await fetch(API + "/public/booking-requests",{method:"POST",headers:headers(),body:JSON.stringify(bookingPayload)});
assert.equal(bookingRetry.status,200,"offline retry with the same id must not create a duplicate");
const bookingDuplicate=await bookingRetry.json();
assert.equal(bookingDuplicate.duplicate,true);
assert.equal(bookingDuplicate.request_id,bookingCreated.request_id);

console.log("FL staging API checks passed: health, CORS, role gates, VIP registration, approval gate and duplicate protection.");
