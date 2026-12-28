/**
 * FLOR DE LOTO — Cloudflare Workers + D1
 * Binding: DB
 * Secrets: OWNER_MASTER_KEY, OWNER_BOOTSTRAP_KEY (solo inicialización; retirar después).
 *
 * Compatibilidad preservada:
 * - PBKDF2-SHA256: pbkdf2$iterations$salt$hash
 * - sessions.token_hash = SHA-256 del token aleatorio
 * - management_state como snapshot JSON con revisión optimista
 *
 * Esta versión incorpora validación del catálogo en publicación/reservas y rate limiting.
 * No ejecutar en producción sin backup D1 y pruebas en entorno aislado.
 */
const DAYS = 7;
const ITERATIONS = 100000;
const enc = new TextEncoder();

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }
  });
}
function cors(req, env) {
  const origin = req.headers.get("Origin");
  const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean);
  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, Accept",
    "Vary": "Origin"
  };
  if (origin && allowed.includes(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}
function reply(req, env, data, status = 200, extraHeaders = {}) {
  return json(data, status, { ...cors(req, env), ...extraHeaders });
}
function randomToken(size = 32) {
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}
async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(value));
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
}
async function passwordHash(password) {
  const salt = randomToken(16);
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2", salt: enc.encode(salt), iterations: ITERATIONS, hash: "SHA-256"
  }, key, 256);
  const hash = btoa(String.fromCharCode(...new Uint8Array(bits))).replace(/=+$/g, "");
  return `pbkdf2$${ITERATIONS}$${salt}$${hash}`;
}
async function verifyPassword(password, stored) {
  try {
    const [scheme, rounds, salt, expected] = String(stored || "").split("$");
    const iterations = Number(rounds);
    if (scheme !== "pbkdf2" || !salt || !expected ||
        !Number.isInteger(iterations) || iterations < 100000 || iterations > 1000000) return false;
    const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({
      name: "PBKDF2", salt: enc.encode(salt), iterations, hash: "SHA-256"
    }, key, 256);
    const actual = btoa(String.fromCharCode(...new Uint8Array(bits))).replace(/=+$/g, "");
    if (actual.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < actual.length; i++) diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
    return diff === 0;
  } catch { return false; }
}
function safeEqual(a, b) {
  const x = enc.encode(String(a || "")), y = enc.encode(String(b || ""));
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
function bearer(req) {
  const value = req.headers.get("Authorization") || "";
  return value.startsWith("Bearer ") ? value.slice(7).trim() : "";
}
function roleFor(level) {
  return ({ 1: "staff", 2: "manager", 3: "owner" })[Number(level)] || null;
}
function publicUser(user) {
  return {
    id: user.id, username: user.username, email: user.email || null,
    role: roleFor(user.access_level), access_level: Number(user.access_level),
    active: Number(user.active) === 1,
    must_change_password: Number(user.must_change_password) === 1
  };
}
async function readBody(req) {
  try { return await req.json(); } catch { return null; }
}
function validUsername(value) {
  return typeof value === "string" && /^[A-Za-z0-9._-]{3,40}$/.test(value.trim());
}
function validEmail(value) {
  if (value === null || value === undefined || value === "") return true;
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
function validPassword(value) {
  return typeof value === "string" && value.length >= 10 && value.length <= 1024;
}
function validFutureDate(value) {
  if (typeof value !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value &&
    value >= new Date().toISOString().slice(0, 10);
}

/**
 * Atomic fixed-window limiter. Only a SHA-256 digest of route + Cloudflare IP is stored.
 * Cloudflare supplies CF-Connecting-IP at the edge; when absent (local tests), limiter is skipped.
 */
async function rateLimit(req, env, route, maxRequests, windowSeconds) {
  const ip = req.headers.get("CF-Connecting-IP");
  if (!ip) return { limited: false, skipped: true };
  const bucket = await sha256(`fl-rate|${route}|${ip}`);
  const row = await env.DB.prepare(`
    INSERT INTO api_rate_limits (bucket_key, window_started_at, request_count)
    VALUES (?, datetime('now'), 1)
    ON CONFLICT(bucket_key) DO UPDATE SET
      request_count = CASE
        WHEN window_started_at <= datetime('now', ?) THEN 1
        ELSE request_count + 1
      END,
      window_started_at = CASE
        WHEN window_started_at <= datetime('now', ?) THEN datetime('now')
        ELSE window_started_at
      END
    RETURNING request_count, window_started_at
  `).bind(bucket, `-${windowSeconds} seconds`, `-${windowSeconds} seconds`).first();
  const count = Number(row?.request_count || 0);
  if (count <= maxRequests) return { limited: false, count };
  const started = Date.parse(String(row.window_started_at || "").replace(" ", "T") + "Z");
  const retry = Number.isFinite(started)
    ? Math.max(1, Math.ceil((started + windowSeconds * 1000 - Date.now()) / 1000))
    : windowSeconds;
  return { limited: true, retryAfter: retry };
}
function limitedReply(req, env, result, message) {
  return reply(req, env, { error: message || "Demasiadas solicitudes. Inténtalo de nuevo más tarde." },
    429, { "Retry-After": String(result.retryAfter || 60) });
}
async function findSession(req, env) {
  const token = bearer(req);
  if (!token) return null;
  const hash = await sha256(token);
  return await env.DB.prepare(`
    SELECT s.id AS session_id, s.user_id, s.expires_at,
      u.id, u.username, u.email, u.access_level, u.active, u.must_change_password
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.revoked = 0
      AND s.expires_at > datetime('now') AND u.active = 1
    LIMIT 1
  `).bind(hash).first();
}
async function createSession(userId, env) {
  const token = randomToken(32), hash = await sha256(token), id = randomToken(16);
  const expiration = await env.DB.prepare("SELECT datetime('now', ?) AS expiration")
    .bind(`+${DAYS} days`).first();
  await env.DB.prepare(`
    INSERT INTO sessions (id, user_id, token_hash, expires_at, revoked, created_at)
    VALUES (?, ?, ?, ?, 0, datetime('now'))
  `).bind(id, userId, hash, expiration.expiration).run();
  return { access_token: token, expires_at: expiration.expiration };
}
async function audit(env, userId, action, details = "") {
  await env.DB.prepare(`
    INSERT INTO audit_log (user_id, action, details, created_at)
    VALUES (?, ?, ?, datetime('now'))
  `).bind(userId, action, String(details).slice(0, 500)).run();
}
async function requireSession(req, env) { return await findSession(req, env); }
function canManageTarget(actor, targetLevel) {
  const a = Number(actor.access_level), t = Number(targetLevel);
  // Level 0 is break-glass technical access, never personnel/business administration.
  // Only the business owner (level 3) manages staff and management accounts.
  return a === 3 && [1, 2].includes(t);
}
function canCreateLevel(actor, targetLevel) {
  const a = Number(actor.access_level), t = Number(targetLevel);
  // Technical bootstrap may provision only the first owner account.
  if (a === 0) return t === 3;
  // The owner may create operational staff and management accounts, not another owner.
  if (a === 3) return [1, 2].includes(t);
  return false;
}
async function getUserById(env, id) {
  return await env.DB.prepare(`
    SELECT id, username, email, access_level, active, must_change_password
    FROM users WHERE id = ? LIMIT 1
  `).bind(id).first();
}
async function usernameOrEmailExists(env, username, email, exceptId = null) {
  const row = await env.DB.prepare(`
    SELECT id FROM users
    WHERE (username = ? COLLATE NOCASE OR (? IS NOT NULL AND email = ? COLLATE NOCASE))
      AND (? IS NULL OR id <> ?)
    LIMIT 1
  `).bind(username, email || null, email || null, exceptId, exceptId).first();
  return !!row;
}
async function publicServices(env) {
  const rows = await env.DB.prepare(`
    SELECT s.id, s.name, s.description, s.duration_minutes, s.price,
      COALESCE(NULLIF(c.public_price, ''), CAST(s.price AS TEXT)) AS public_price,
      s.active, c.published, c.bookable, c.category_key, c.category_name
    FROM services s
    INNER JOIN fl_services_catalog c ON c.id = s.catalog_id
    WHERE s.active = 1 AND c.active = 1 AND c.published = 1
    ORDER BY COALESCE(c.sort_order, 999999), s.name COLLATE NOCASE
  `).all();
  const managed = await env.DB.prepare("SELECT payload FROM management_state WHERE id = 1").first().catch(() => null);
  let overrides = [];
  try { overrides = JSON.parse(managed?.payload || "{}").services || []; } catch { overrides = []; }
  const byId = new Map((Array.isArray(overrides) ? overrides : []).map(x => [String(x.id), x]));
  return (rows.results || []).map(row => {
    const edit = byId.get(String(row.id));
    const merged = edit ? {
      ...row,
      name: String(edit.name || row.name),
      description: String(edit.description ?? row.description ?? ""),
      duration_minutes: Number(edit.duration_minutes || row.duration_minutes || 0),
      price: String(edit.price ?? row.price ?? ""),
      public_price: String(edit.price ?? row.public_price ?? ""),
      image_url: String(edit.image_url || "")
    } : row;
    return {
      ...merged,
      active: Number(edit?.active === false ? 0 : row.active) === 1,
      published: Number(row.published) === 1,
      bookable: Number(row.bookable) === 1
    };
  }).filter(row => row.active && row.published);
}
async function handle(req, env) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (!env.DB) return reply(req, env, { error: "Servicio no disponible." }, 500);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req, env) });

  if (path === "/health" && req.method === "GET") {
    try {
      const result = await env.DB.prepare("SELECT 1 AS ok").first();
      return reply(req, env, { ok: result?.ok === 1, service: "flor-de-loto-api", database: "connected" });
    } catch { return reply(req, env, { ok: false, database: "error" }, 503); }
  }

  if (path === "/management/services" && req.method === "GET") {
    const actor = await requireSession(req, env);
    if (!actor || ![2, 3].includes(Number(actor.access_level)) || Number(actor.must_change_password) === 1)
      return reply(req, env, { error: "No tienes permiso para editar los servicios." }, 403);
    const rows = await env.DB.prepare(`
      SELECT s.id, s.name, s.description, s.duration_minutes, s.price,
        s.price AS public_price, s.active, s.catalog_id,
        c.published, c.bookable, c.category_key, c.category_name
      FROM services s LEFT JOIN fl_services_catalog c ON c.id = s.catalog_id
      ORDER BY s.name COLLATE NOCASE
    `).all();
    const managed = await env.DB.prepare("SELECT payload FROM management_state WHERE id = 1").first().catch(() => null);
    let overrides = [];
    try { overrides = JSON.parse(managed?.payload || "{}").services || []; } catch { overrides = []; }
    const byId = new Map((Array.isArray(overrides) ? overrides : []).map(x => [String(x.id), x]));
    const services = (rows.results || []).map(row => {
      const edit = byId.get(String(row.id));
      const merged = edit ? {
        ...row,
        name: String(edit.name || row.name),
        description: String(edit.description ?? row.description ?? ""),
        duration_minutes: Number(edit.duration_minutes || row.duration_minutes || 0),
        price: String(edit.price ?? row.price ?? ""),
        public_price: String(edit.price ?? row.price ?? ""),
        image_url: String(edit.image_url || ""),
        active: edit.active === false ? 0 : row.active
      } : row;
      return {
        ...merged,
        active: Number(merged.active) === 1 ? 1 : 0,
        published: Number(row.published) === 1,
        bookable: Number(row.bookable) === 1
      };
    });
    return reply(req, env, { services });
  }

  if (path === "/management/state" && ["GET", "PUT"].includes(req.method)) {
    const actor = await requireSession(req, env);
    if (!actor || Number(actor.access_level) !== 3 || Number(actor.must_change_password) === 1)
      return reply(req, env, { error: "No tienes permiso para acceder a la gestión central." }, 403);
    await env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS management_state (
        id INTEGER PRIMARY KEY CHECK (id = 1), revision INTEGER NOT NULL DEFAULT 0,
        payload TEXT NOT NULL DEFAULT '{}', updated_by INTEGER,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `).run();
    await env.DB.prepare(`
      INSERT OR IGNORE INTO management_state (id, revision, payload, updated_by)
      VALUES (1, 0, '{}', ?)
    `).bind(actor.id).run();
    if (req.method === "GET") {
      const row = await env.DB.prepare("SELECT revision, payload, updated_at FROM management_state WHERE id = 1").first();
      let state = {};
      try { state = JSON.parse(row?.payload || "{}"); } catch { state = {}; }
      return reply(req, env, { revision: Number(row?.revision || 0), state, updated_at: row?.updated_at || null });
    }
    const body = await readBody(req);
    if (!body || !body.state || typeof body.state !== "object" || Array.isArray(body.state))
      return reply(req, env, { error: "Estado de gestión no válido." }, 400);
    const expected = Number(body.revision);
    if (!Number.isInteger(expected) || expected < 0)
      return reply(req, env, { error: "Revisión de datos no válida." }, 400);
    const payload = JSON.stringify(body.state);
    if (payload.length > 700000)
      return reply(req, env, { error: "El estado supera el tamaño permitido. Reduce el contenido adjunto." }, 413);
    const result = await env.DB.prepare(`
      UPDATE management_state SET payload = ?, revision = revision + 1,
        updated_by = ?, updated_at = datetime('now')
      WHERE id = 1 AND revision = ?
    `).bind(payload, actor.id, expected).run();
    if (Number(result.meta?.changes || 0) !== 1)
      return reply(req, env, { error: "Los datos cambiaron desde otra sesión. Recarga la gestión para evitar sobrescribir información." }, 409);
    await audit(env, actor.id, "management.state_saved", `Revisión ${expected + 1}; tamaño ${payload.length} bytes`);
    return reply(req, env, { ok: true, revision: expected + 1 });
  }

  if (path === "/auth/login" && req.method === "POST") {
    const limit = await rateLimit(req, env, "auth-login", 20, 900);
    if (limit.limited) return limitedReply(req, env, limit, "Demasiados intentos de acceso. Espera antes de volver a intentarlo.");
    const body = await readBody(req);
    if (!body) return reply(req, env, { error: "JSON inválido." }, 400);
    const username = String(body.username || "").trim(), password = String(body.password || "");
    if (!username || !password || password.length > 1024)
      return reply(req, env, { error: "Usuario y contraseña obligatorios." }, 400);
    const user = await env.DB.prepare(`
      SELECT id, username, email, password_hash, access_level, active, must_change_password
      FROM users WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE LIMIT 1
    `).bind(username, username).first();
    if (!user || Number(user.active) !== 1 || !(await verifyPassword(password, user.password_hash)))
      return reply(req, env, { error: "Credenciales incorrectas." }, 401);
    if (!roleFor(user.access_level))
      return reply(req, env, { error: "Este perfil utiliza el acceso maestro." }, 403);
    const session = await createSession(user.id, env);
    await audit(env, user.id, "auth.login", String(body.device_label || "").slice(0, 120));
    return reply(req, env, { ...session, user: publicUser(user) });
  }

  if (path === "/auth/me" && req.method === "GET") {
    const session = await requireSession(req, env);
    if (!session || !roleFor(session.access_level))
      return reply(req, env, { error: "Sesión inválida o vencida." }, 401);
    return reply(req, env, { user: publicUser(session), expires_at: session.expires_at });
  }

  if (path === "/auth/change-password" && req.method === "POST") {
    const session = await requireSession(req, env);
    if (!session || !roleFor(session.access_level))
      return reply(req, env, { error: "Sesión inválida o vencida." }, 401);
    const body = await readBody(req);
    if (!body) return reply(req, env, { error: "JSON inválido." }, 400);
    const currentPassword = String(body.current_password || ""), newPassword = body.new_password;
    if (!validPassword(newPassword))
      return reply(req, env, { error: "La nueva contraseña debe tener entre 10 y 1024 caracteres." }, 400);
    const stored = await env.DB.prepare("SELECT password_hash FROM users WHERE id = ?").bind(session.id).first();
    if (!stored || !(await verifyPassword(currentPassword, stored.password_hash)))
      return reply(req, env, { error: "La contraseña actual no es correcta." }, 401);
    if (currentPassword === newPassword)
      return reply(req, env, { error: "La nueva contraseña debe ser diferente." }, 400);
    const hash = await passwordHash(newPassword);
    await env.DB.prepare(`
      UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = datetime('now')
      WHERE id = ?
    `).bind(hash, session.id).run();
    await env.DB.prepare(`
      UPDATE sessions SET revoked = 1 WHERE user_id = ? AND id <> ? AND revoked = 0
    `).bind(session.id, session.session_id).run();
    await audit(env, session.id, "auth.password_changed");
    return reply(req, env, { ok: true, message: "Contraseña actualizada." });
  }

  if (path === "/auth/logout" && req.method === "POST") {
    const token = bearer(req);
    if (token) {
      const hash = await sha256(token);
      await env.DB.prepare("UPDATE sessions SET revoked = 1 WHERE token_hash = ?").bind(hash).run();
    }
    return reply(req, env, { ok: true });
  }

  if (path === "/owner/bootstrap" && req.method === "POST") {
    const body = await readBody(req);
    if (!body) return reply(req, env, { error: "JSON inválido." }, 400);
    if (!env.OWNER_BOOTSTRAP_KEY || !env.OWNER_MASTER_KEY ||
        !safeEqual(body.bootstrap_key, env.OWNER_BOOTSTRAP_KEY) ||
        !safeEqual(body.master_key, env.OWNER_MASTER_KEY))
      return reply(req, env, { error: "Autorización inválida." }, 403);
    const existing = await env.DB.prepare("SELECT id FROM users WHERE access_level = 0 LIMIT 1").first();
    if (existing) return reply(req, env, { error: "El acceso maestro ya fue inicializado." }, 409);
    await env.DB.prepare(`
      CREATE UNIQUE INDEX IF NOT EXISTS one_level_zero_user
      ON users(access_level) WHERE access_level = 0
    `).run();
    const username = "owner-master", unusablePassword = randomToken(48);
    const hash = await passwordHash(unusablePassword);
    try {
      await env.DB.prepare(`
        INSERT INTO users (username, email, password_hash, access_level, active, created_at, updated_at)
        VALUES (?, NULL, ?, 0, 1, datetime('now'), datetime('now'))
      `).bind(username, hash).run();
    } catch {
      return reply(req, env, { error: "No se pudo crear el acceso maestro." }, 409);
    }
    const owner = await env.DB.prepare("SELECT id FROM users WHERE username = ?").bind(username).first();
    if (!owner) return reply(req, env, { error: "No se pudo completar la inicialización." }, 500);
    await audit(env, owner.id, "owner.bootstrap", "Acceso maestro inicializado");
    return reply(req, env, {
      ok: true, message: "Acceso maestro creado. Retira OWNER_BOOTSTRAP_KEY de los secretos."
    }, 201);
  }

  if (path === "/owner/verify" && req.method === "POST") {
    const limit = await rateLimit(req, env, "owner-verify", 12, 900);
    if (limit.limited) return limitedReply(req, env, limit, "Demasiados intentos de verificación. Espera antes de volver a intentarlo.");
    const body = await readBody(req);
    if (!body) return reply(req, env, { error: "JSON inválido." }, 400);
    if (!env.OWNER_MASTER_KEY || !safeEqual(body.master_key, env.OWNER_MASTER_KEY))
      return reply(req, env, { error: "Clave maestra incorrecta." }, 401);
    const owner = await env.DB.prepare(`
      SELECT id, username, email, access_level, active, must_change_password
      FROM users WHERE access_level = 0 AND active = 1 LIMIT 1
    `).first();
    if (!owner) return reply(req, env, { error: "El acceso maestro todavía no ha sido inicializado." }, 404);
    const session = await createSession(owner.id, env);
    await audit(env, owner.id, "owner.verify", "Acceso maestro verificado");
    return reply(req, env, { ...session, user: { id: owner.id, username: owner.username, role: "master" } });
  }

  if (path === "/owner/me" && req.method === "GET") {
    const session = await requireSession(req, env);
    if (!session || Number(session.access_level) !== 0)
      return reply(req, env, { error: "Sesión maestra inválida o vencida." }, 401);
    return reply(req, env, { user: { id: session.id, username: session.username, role: "master" }, expires_at: session.expires_at });
  }

  if (path === "/users" && req.method === "GET") {
    const actor = await requireSession(req, env);
    if (!actor || Number(actor.access_level) !== 3 || Number(actor.must_change_password) === 1)
      return reply(req, env, { error: "No tienes permiso para esta operación." }, 403);
    const rows = await env.DB.prepare("SELECT id, username, email, access_level, active, must_change_password FROM users WHERE access_level IN (1,2) ORDER BY access_level DESC, username COLLATE NOCASE").all();
    return reply(req, env, { users: (rows.results || []).map(publicUser) });
  }

  if (path === "/users" && req.method === "POST") {
    const actor = await requireSession(req, env);
    if (!actor || ![0, 3].includes(Number(actor.access_level)) || Number(actor.must_change_password) === 1)
      return reply(req, env, { error: "No tienes permiso para esta operación." }, 403);
    const body = await readBody(req);
    if (!body) return reply(req, env, { error: "JSON inválido." }, 400);
    const username = String(body.username || "").trim();
    const email = body.email == null ? null : String(body.email).trim();
    const level = Number(body.access_level);
    if (!validUsername(username))
      return reply(req, env, { error: "El usuario debe tener entre 3 y 40 caracteres: letras, números, punto, guion o guion bajo." }, 400);
    if (!validEmail(email)) return reply(req, env, { error: "El correo electrónico no es válido." }, 400);
    if (!canCreateLevel(actor, level)) return reply(req, env, { error: "No puedes crear ese nivel de acceso." }, 403);
    if (Number(actor.access_level) === 0) {
      const existingOwner = await env.DB.prepare("SELECT id FROM users WHERE access_level = 3 LIMIT 1").first();
      if (existingOwner) return reply(req, env, { error: "El acceso técnico solo puede provisionar la primera cuenta de propietaria. La administración posterior corresponde al nivel 3." }, 403);
    }
    if (await usernameOrEmailExists(env, username, email))
      return reply(req, env, { error: "El nombre de usuario o correo ya está registrado." }, 409);
    const temporaryPassword = randomToken(12), hash = await passwordHash(temporaryPassword);
    try {
      const result = await env.DB.prepare(`
        INSERT INTO users (username, email, password_hash, access_level, active, must_change_password, created_at, updated_at)
        VALUES (?, ?, ?, ?, 1, 1, datetime('now'), datetime('now'))
      `).bind(username, email || null, hash, level).run();
      const newId = result.meta?.last_row_id;
      await audit(env, actor.id, "users.create", `Cuenta ${username}; nivel ${level}; id ${newId || "n/d"}`);
      const created = newId ? await getUserById(env, newId) : null;
      return reply(req, env, {
        ok: true,
        user: created ? publicUser(created) : {
          username, email: email || null, access_level: level, role: roleFor(level),
          active: true, must_change_password: true
        },
        temporary_password: temporaryPassword,
        message: "Entrega esta contraseña de forma privada. Solo se muestra ahora."
      }, 201);
    } catch (error) {
      console.error("users.create failed", error);
      return reply(req, env, { error: "No se pudo crear la cuenta." }, 500);
    }
  }

  const updateMatch = path.match(/^\/users\/(\d+)$/);
  if (updateMatch && req.method === "PUT") {
    const actor = await requireSession(req, env);
    if (!actor || Number(actor.access_level) !== 3 || Number(actor.must_change_password) === 1)
      return reply(req, env, { error: "No tienes permiso para esta operación." }, 403);
    const targetId = Number(updateMatch[1]), target = await getUserById(env, targetId);
    if (!target || !canManageTarget(actor, target.access_level))
      return reply(req, env, { error: "Cuenta no encontrada o sin permiso." }, 404);
    const body = await readBody(req);
    if (!body) return reply(req, env, { error: "JSON inválido." }, 400);
    const username = body.username === undefined ? target.username : String(body.username).trim();
    const email = body.email === undefined ? target.email : (body.email == null ? null : String(body.email).trim());
    const level = body.access_level === undefined ? Number(target.access_level) : Number(body.access_level);
    if (!validUsername(username)) return reply(req, env, { error: "Nombre de usuario no válido." }, 400);
    if (!validEmail(email)) return reply(req, env, { error: "Correo electrónico no válido." }, 400);
    if (!canManageTarget(actor, level)) return reply(req, env, { error: "No puedes asignar ese nivel de acceso." }, 403);
    if (await usernameOrEmailExists(env, username, email, targetId))
      return reply(req, env, { error: "El nombre de usuario o correo ya está registrado." }, 409);
    await env.DB.prepare("UPDATE users SET username = ?, email = ?, access_level = ?, updated_at = datetime('now') WHERE id = ?")
      .bind(username, email || null, level, targetId).run();
    await audit(env, actor.id, "users.update", `Cuenta id ${targetId}; nivel ${Number(target.access_level)} a ${level}`);
    const updated = await getUserById(env, targetId);
    return reply(req, env, { ok: true, user: publicUser(updated) });
  }

  const resetMatch = path.match(/^\/users\/(\d+)\/reset-password$/);
  if (resetMatch && req.method === "POST") {
    const actor = await requireSession(req, env);
    if (!actor || Number(actor.access_level) !== 3 || Number(actor.must_change_password) === 1)
      return reply(req, env, { error: "No tienes permiso para esta operación." }, 403);
    const targetId = Number(resetMatch[1]), target = await getUserById(env, targetId);
    if (!target || !canManageTarget(actor, target.access_level))
      return reply(req, env, { error: "Cuenta no encontrada o sin permiso." }, 404);
    const temporaryPassword = randomToken(12), hash = await passwordHash(temporaryPassword);
    await env.DB.prepare("UPDATE users SET password_hash = ?, must_change_password = 1, updated_at = datetime('now') WHERE id = ?")
      .bind(hash, targetId).run();
    await env.DB.prepare("UPDATE sessions SET revoked = 1 WHERE user_id = ? AND revoked = 0").bind(targetId).run();
    await audit(env, actor.id, "users.password_reset", `Restablecimiento de cuenta id ${targetId}`);
    return reply(req, env, {
      ok: true, temporary_password: temporaryPassword,
      message: "Entrega esta contraseña de forma privada. La cuenta deberá cambiarla al entrar."
    });
  }

  const deactivateMatch = path.match(/^\/users\/(\d+)\/deactivate$/);
  if (deactivateMatch && req.method === "POST") {
    const actor = await requireSession(req, env);
    if (!actor || Number(actor.access_level) !== 3 || Number(actor.must_change_password) === 1)
      return reply(req, env, { error: "No tienes permiso para esta operación." }, 403);
    const targetId = Number(deactivateMatch[1]), target = await getUserById(env, targetId);
    if (!target || !canManageTarget(actor, target.access_level))
      return reply(req, env, { error: "Cuenta no encontrada o sin permiso." }, 404);
    await env.DB.prepare("UPDATE users SET active = 0, updated_at = datetime('now') WHERE id = ?").bind(targetId).run();
    await env.DB.prepare("UPDATE sessions SET revoked = 1 WHERE user_id = ? AND revoked = 0").bind(targetId).run();
    await audit(env, actor.id, "users.deactivate", `Cuenta id ${targetId}`);
    return reply(req, env, { ok: true, message: "Cuenta desactivada." });
  }

  const activateMatch = path.match(/^\/users\/(\d+)\/activate$/);
  if (activateMatch && req.method === "POST") {
    const actor = await requireSession(req, env);
    if (!actor || Number(actor.access_level) !== 3 || Number(actor.must_change_password) === 1)
      return reply(req, env, { error: "No tienes permiso para esta operación." }, 403);
    const targetId = Number(activateMatch[1]), target = await getUserById(env, targetId);
    if (!target || !canManageTarget(actor, target.access_level))
      return reply(req, env, { error: "Cuenta no encontrada o sin permiso." }, 404);
    await env.DB.prepare("UPDATE users SET active = 1, updated_at = datetime('now') WHERE id = ?").bind(targetId).run();
    await audit(env, actor.id, "users.activate", `Cuenta id ${targetId}`);
    const updated = await getUserById(env, targetId);
    return reply(req, env, { ok: true, user: publicUser(updated) });
  }

  if (path === "/public/services" && req.method === "GET") {
    const services = await publicServices(env);
    return reply(req, env, { services });
  }

  if (path === "/public/site" && req.method === "GET") {
    const row = await env.DB.prepare(`
      SELECT business_name, tagline, hero_image_url, public_phone, public_whatsapp,
        instagram_url, address, opening_hours
      FROM public_site WHERE id = 1 LIMIT 1
    `).first();
    const managed = await env.DB.prepare("SELECT payload FROM management_state WHERE id = 1").first().catch(() => null);
    let site = {};
    try { site = JSON.parse(managed?.payload || "{}").site || {}; } catch { site = {}; }
    return reply(req, env, {
      ...(row || {}),
      ...(site.name ? { business_name: site.name } : {}),
      ...(site.tagline ? { tagline: site.tagline } : {}),
      ...(site.description ? { description: site.description } : {}),
      ...(site.hero ? { hero_image_url: site.hero } : {}),
      ...(site.phone ? { public_phone: site.phone } : {}),
      ...(site.whatsapp ? { public_whatsapp: site.whatsapp } : {}),
      ...(site.instagram ? { instagram_url: site.instagram } : {}),
      ...(site.address ? { address: site.address } : {}),
      ...(site.hours ? { opening_hours: site.hours } : {})
    });
  }

  if (path === "/public/gallery" && req.method === "GET") {
    const managed = await env.DB.prepare("SELECT payload FROM management_state WHERE id = 1").first().catch(() => null);
    let photos = [];
    try { photos = JSON.parse(managed?.payload || "{}").photos || []; } catch { photos = []; }
    return reply(req, env, { photos: Array.isArray(photos) ? photos : [] });
  }

  // Solicitudes públicas: lectura y revisión exclusivas de Dirección (niveles 2 y 3).
  if (path === "/public/booking-requests" && req.method === "GET") {
    const actor = await requireSession(req, env);
    if (!actor || ![2, 3].includes(Number(actor.access_level)) || Number(actor.must_change_password) === 1)
      return reply(req, env, { error: "No tienes permiso para consultar las solicitudes." }, 403);
    const rows = await env.DB.prepare(`
      SELECT br.id, br.customer_name, br.phone, br.email, br.service_id,
        s.name AS service_name, br.preferred_date, br.preferred_time,
        br.notes, br.status, br.created_at
      FROM booking_requests br
      INNER JOIN services s ON s.id = br.service_id
      WHERE br.status = 'pending_approval'
      ORDER BY br.created_at ASC, br.id ASC
      LIMIT 200
    `).all();
    return reply(req, env, { requests: rows.results || [] });
  }

  const bookingReviewMatch = path.match(new RegExp("^/public/booking-requests/([0-9]+)/review$"));
  if (bookingReviewMatch && req.method === "POST") {
    const actor = await requireSession(req, env);
    if (!actor || ![2, 3].includes(Number(actor.access_level)) || Number(actor.must_change_password) === 1)
      return reply(req, env, { error: "No tienes permiso para revisar solicitudes." }, 403);
    const requestId = Number(bookingReviewMatch[1]);
    const body = await readBody(req);
    if (!body) return reply(req, env, { error: "JSON inválido." }, 400);
    const status = String(body.status || "");
    const reviewNotes = String(body.review_notes || "").trim();
    if (!Number.isSafeInteger(requestId) || requestId < 1 ||
        !["approved", "rejected"].includes(status) || reviewNotes.length > 500)
      return reply(req, env, { error: "La revisión no es válida." }, 400);
    const result = await env.DB.prepare(`
      UPDATE booking_requests
      SET status = ?, reviewed_by = ?, reviewed_at = datetime('now'), review_notes = ?
      WHERE id = ? AND status = 'pending_approval'
    `).bind(status, actor.id, reviewNotes || null, requestId).run();
    if (Number(result.meta?.changes || 0) !== 1)
      return reply(req, env, { error: "La solicitud ya fue revisada o no existe. Actualiza la lista." }, 409);
    await audit(env, actor.id, "booking_request.reviewed", `Solicitud ${requestId}; estado ${status}`);
    return reply(req, env, {
      ok: true, status,
      message: status === "approved"
        ? "Solicitud aceptada. La cita debe estar registrada y confirmada manualmente en la agenda."
        : "Solicitud rechazada y registrada."
    });
  }

  if (path === "/public/booking-requests" && req.method === "POST") {
    const limit = await rateLimit(req, env, "public-booking", 30, 3600);
    if (limit.limited) return limitedReply(req, env, limit, "Se han recibido demasiadas solicitudes desde esta conexión. Inténtalo más tarde.");
    const body = await readBody(req);
    if (!body) return reply(req, env, { error: "JSON inválido." }, 400);
    const customerName = String(body.customer_name || "").trim();
    const phone = String(body.phone || "").trim();
    const email = String(body.email || "").trim();
    const serviceId = String(body.service_id || "").trim();
    const preferredDate = String(body.preferred_date || "").trim();
    const preferredTime = String(body.preferred_time || "").trim();
    const notes = String(body.notes || "").trim();
    const consent = body.consent === true;
    const clientRequestId = String(body.client_request_id || "").trim();
    if (clientRequestId && !/^[A-Za-z0-9_-]{16,80}$/.test(clientRequestId))
      return reply(req, env, { error: "El identificador de solicitud no es válido." }, 400);
    if (!customerName || customerName.length > 120 ||
        !phone || phone.length > 30 || !/^\+?[0-9 ()-]{7,20}$/.test(phone) ||
        !validEmail(email) || !serviceId || serviceId.length > 80 ||
        !validFutureDate(preferredDate) || preferredTime.length > 80 ||
        notes.length > 1000 || !consent)
      return reply(req, env, { error: "Revisa los datos obligatorios y el consentimiento." }, 400);

    if (clientRequestId) {
      const duplicate = await env.DB.prepare(
        "SELECT id, status FROM booking_requests WHERE client_request_id = ? LIMIT 1"
      ).bind(clientRequestId).first();
      if (duplicate) return reply(req, env, {
        ok: true, duplicate: true, request_id: duplicate.id, status: duplicate.status,
        message: "Esta solicitud ya estaba registrada; conserva su estado actual."
      });
    }

    const service = await env.DB.prepare(`
      SELECT s.id
      FROM services s
      INNER JOIN fl_services_catalog c ON c.id = s.catalog_id
      WHERE (CAST(s.id AS TEXT) = ? OR s.name = ? COLLATE NOCASE)
        AND s.active = 1 AND c.active = 1 AND c.published = 1 AND c.bookable = 1
      LIMIT 1
    `).bind(serviceId, serviceId).first();
    if (!service)
      return reply(req, env, { error: "El servicio seleccionado ya no está disponible para solicitudes de cita." }, 400);

    const managedState = await env.DB.prepare("SELECT payload FROM management_state WHERE id = 1").first().catch(() => null);
    let serviceOverrides = [];
    try { serviceOverrides = JSON.parse(managedState?.payload || "{}").services || []; } catch { serviceOverrides = []; }
    const serviceOverride = (Array.isArray(serviceOverrides) ? serviceOverrides : [])
      .find(item => String(item.id) === String(service.id));
    if (serviceOverride?.active === false)
      return reply(req, env, { error: "El servicio seleccionado está temporalmente desactivado." }, 400);

    const result = await env.DB.prepare(`
      INSERT INTO booking_requests (
        customer_name, phone, email, service_id, preferred_date, preferred_time,
        notes, consent, status, source, created_at, client_request_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'pending_approval', 'web-fl-public', datetime('now'), ?)
      ON CONFLICT(client_request_id) DO NOTHING
    `).bind(customerName, phone, email || null, service.id, preferredDate, preferredTime, notes || null, clientRequestId || null).run();
    if (Number(result.meta?.changes || 0) !== 1 && clientRequestId) {
      const duplicate = await env.DB.prepare(
        "SELECT id, status FROM booking_requests WHERE client_request_id = ? LIMIT 1"
      ).bind(clientRequestId).first();
      if (duplicate) return reply(req, env, {
        ok: true, duplicate: true, request_id: duplicate.id, status: duplicate.status,
        message: "Esta solicitud ya estaba registrada; conserva su estado actual."
      });
    }
    return reply(req, env, {
      ok: true, request_id: result.meta?.last_row_id || null,
      status: "pending_approval",
      message: "Solicitud recibida; la cita queda pendiente de aprobación."
    }, 201);
  }

  return reply(req, env, { error: "Ruta no encontrada." }, 404);
}
export default {
  async fetch(req, env) {
    try { return await handle(req, env); }
    catch (error) {
      console.error("Flor de Loto API error:", error);
      return reply(req, env, { error: "Error interno del servidor." }, 500);
    }
  }
};
