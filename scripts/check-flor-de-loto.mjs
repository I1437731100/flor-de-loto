import fs from "node:fs";
import assert from "node:assert/strict";

const worker = fs.readFileSync("worker/index.js", "utf8");
const html = fs.readFileSync("index.html", "utf8");
const management = fs.readFileSync("gestion/app.js", "utf8");
const managementIndex = fs.readFileSync("gestion/index.html", "utf8");
const migration = fs.readFileSync("worker/migrations/20261228_production_schema_reconciliation.sql", "utf8");

// Parse the Worker as a module-shaped function body without executing it.
assert.doesNotThrow(() => new Function(worker.replace("export default {", "return {")));
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
assert.ok(scripts.length > 0, "No inline scripts were found");
scripts.forEach((match, index) => {
  assert.doesNotThrow(() => new Function(match[1]), `Inline script ${index + 1} has a syntax error`);
});

const routes = [
  "/health", "/management/services", "/management/state",
  "/auth/login", "/auth/me", "/auth/change-password", "/auth/logout",
  "/owner/bootstrap", "/owner/verify", "/owner/me", "/users",
  "/public/services", "/public/site", "/public/gallery", "/public/booking-requests"
];
for (const route of routes) assert.ok(worker.includes(`path === "${route}"`), `Missing route: ${route}`);

assert.ok(worker.includes("c.active = 1 AND c.published = 1"), "Public services must require active and published catalog rows");
assert.ok(worker.includes("c.bookable = 1"), "Booking endpoint must require bookable catalog rows");
assert.ok(worker.includes('path === "/public/booking-requests" && req.method === "GET"'), "Management booking-request list route missing");
assert.ok(worker.includes('new RegExp("^/public/booking-requests/([0-9]+)/review$")'), "Booking-request review route missing");
assert.ok(worker.includes("reviewed_by = ?") && worker.includes("status = 'pending_approval'"), "Review must be attributable and only apply once");
assert.ok(worker.includes("booking_request.reviewed"), "Booking reviews must be audited");
assert.ok(worker.includes("clientRequestId") && worker.includes("ON CONFLICT(client_request_id) DO NOTHING"), "Public booking submissions must be idempotent by client request ID");
assert.ok(html.includes("data.client_request_id = pendingPublicBookingId"), "Public web form must reuse an idempotency key on retries");
assert.ok(html.includes("const isPagesPreview") && html.includes("https://flor-de-loto-api-staging.isnielbh88.workers.dev"), "Pages previews must use the staging API instead of production");
assert.ok(html.includes("Desarrollo digital por") && html.includes("Portela Digital Solutions"), "Public website footer must identify PDS as the technology developer");
assert.ok(management.includes("d.client_request_id=requestId"), "Clientas must send its stable booking request ID");
assert.ok(worker.includes("serviceOverride?.active === false"), "Booking must respect management deactivation overrides");
assert.ok(worker.includes("async function rateLimit"), "Rate limiter helper missing");
assert.ok(migration.includes("CREATE TABLE IF NOT EXISTS api_rate_limits"), "Production migration must create the rate-limit table");
assert.ok(migration.includes("ADD COLUMN client_request_id TEXT") && migration.includes("idx_booking_requests_client_request_id"), "Production migration must add the idempotency key and unique index");
assert.ok(worker.includes("RETURNING request_count, window_started_at"), "Rate limiter must use atomic upsert");
assert.ok(worker.includes('path === "/owner/verify"'), "Master verification route missing");
assert.ok(html.includes("x.bookable !== false"), "Public booking selector must hide non-bookable services");
assert.doesNotThrow(() => new Function(management), "FL Gestión PWA script has a syntax error");
assert.ok(management.includes('ownerFetch("/public/booking-requests")'), "FL Gestión must load public booking requests from the API");
assert.ok(management.includes("state.bookingQueue||[]).length>0"), "Client booking queue must be reflected in sync status");
assert.ok(management.includes('"Red disponible. No hay operaciones pendientes de sincronización."') && !management.includes('"Conexión activa. No hay operaciones pendientes de sincronización."'), "Network availability must not be misreported as a verified server connection");
assert.ok(management.includes("Aceptar solicitud"), "Booking review action must use clear acceptance language");
assert.ok(management.includes('const validationNotice=role==="client"?"":'), "Clientas must not see internal validation warnings");
assert.ok(management.includes('"Flor de Loto · Desarrollado por "+pdsLink'), "Clientas footer must credit Portela Digital Solutions");
assert.ok(management.includes('"Flor de Loto · Herramienta interna · Desarrollo digital por "+pdsLink'), "Management footer must identify PDS as developer");
const clientHome = management.slice(management.indexOf("function clientHome()"), management.indexOf("async function loadStaffWorkspace()"));
assert.ok(clientHome.includes("<h2>Sala VIP</h2>"), "Clientas must show the same non-operational VIP state as the public website");
assert.ok(!clientHome.includes('id="vip-register-form"') && !clientHome.includes('id="vip-login-form"'), "Unvalidated VIP access forms must not be exposed in Clientas");
assert.ok(worker.includes("Solicitud aceptada."), "Worker approval response must use consistent acceptance language");
assert.ok(management.includes('ownerFetch("/public/booking-requests/"+b.dataset.id+"/review"'), "FL Gestión must review requests through the API");
assert.ok(management.includes('hostname.endsWith(".flor-de-loto-d0q.pages.dev")'), "Preview builds must use the staging API");
assert.ok(management.includes('if(role==="owner"&&Number(session?.user?.access_level)===2){await loadBookingRequests()'), "Level-2 management must refresh booking requests without using owner-only central sync");
assert.ok(management.includes('!["home","agenda"].includes(x[3])'), "Level-2 management navigation must be limited to home and booking agenda");
assert.ok(management.includes('const appointmentForm=managerMode?"":'), "Level-2 management must not edit owner-only appointment records locally");
assert.ok(managementIndex.includes('noindex,nofollow'), "Private management entry must not be indexed");
assert.ok(!worker.includes("c.slug"), "Catalog query references a column not present in the checked D1 schema");

assert.ok(html.includes("<title>Flor de Loto · Salón de belleza</title>"), "Public title must use the approved business name");
assert.ok(!html.includes('id="fl-management-open"'), "Public website must not expose a management entry point");
assert.ok(!html.includes('id="fl-management-modal"'), "Public website must not embed the management panel");
assert.ok(!html.includes("Yanet R.") && !html.includes("María L.") && !html.includes("Daniela P."), "Unverified testimonials must not be published");
assert.ok(html.includes("Próximamente"), "Non-operational VIP area must be labelled as coming soon");
assert.ok(html.includes("no representan trabajos realizados por el salón"), "Illustrative gallery images must be clearly labelled as references");
assert.ok(!html.includes('id="fl-vip-app"') && !html.includes("fl-vip-demo-form"), "Non-operational VIP mockup and disabled registration form must not be shipped");
assert.ok(html.includes("El programa de fidelidad está en preparación"), "Non-operational loyalty program must be described honestly");
assert.ok(!html.includes("Al completar diez") && !html.includes("indolora y apta para todo tipo de piel"), "Unverified loyalty and treatment outcome claims must not be published");
assert.ok(!html.includes("Atelier"), "The obsolete Atelier label must not appear in the public page");
assert.ok(!html.includes("mejorar la circulación"), "Unverified therapeutic massage claims must not be published");
assert.ok(html.includes("Área privada en preparación"), "VIP section must be clearly marked as non-operational");
assert.ok(!html.includes('class="nav-cta nav-account"'), "Public navigation must not open a non-operational VIP login");
assert.ok(!html.includes('href="https://instagram.com"'), "Social image placeholders must not link to the generic Instagram homepage");

console.log(`PASS: Worker syntax; ${scripts.length} public inline scripts; FL Gestión PWA syntax and booking API contract; ${routes.length} API routes; catalog, booking and rate-limit guards.`);
