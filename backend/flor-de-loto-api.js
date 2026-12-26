/**
 * FLOR DE LOTO
 * Cloudflare Workers + D1
 *
 * Binding: DB
 * Secrets:
 *   OWNER_MASTER_KEY
 *   OWNER_BOOTSTRAP_KEY (solo durante la inicialización; retirar después)
 *
 * D1 schema checked against the existing Flor de Loto database.
 * No migration is required for this version.
 */

const DAYS = 7;
const ITERATIONS = 100000;
const enc = new TextEncoder();

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers
    }
  });
}

function cors(req, env) {
  const origin = req.headers.get("Origin");
  const allowed = String(env.ALLOWED_ORIGINS || "")
    .split(",").map(x => x.trim()).filter(Boolean);

  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Vary": "Origin"
  };

  if (origin && allowed.includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function reply(req, env, data, status = 200) {
  return json(data, status, cors(req, env));
}

function randomToken(size = 32) {
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=/g, "");
}

async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(value));
  return [...new Uint8Array(digest)]
    .map(x => x.toString(16).padStart(2, "0")).join("");
}

async function passwordHash(password) {
  const salt = randomToken(16);
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: enc.encode(salt),
    iterations: ITERATIONS,
    hash: "SHA-256"
  }, key, 256);
  const hash = btoa(String.fromCharCode(...new Uint8Array(bits)))
    .replace(/=+$/g, "");
  return `pbkdf2$${ITERATIONS}$${salt}$${hash}`;
}

async function verifyPassword(password, stored) {
  try {
    const [scheme, rounds, salt, expected] =
      String(stored || "").split("$");
    const iterations = Number(rounds);

    if (
      scheme !== "pbkdf2" || !salt || !expected ||
      !Number.isInteger(iterations) ||
      iterations < 100000 || iterations > 1000000
    ) return false;

    const key = await crypto.subtle.importKey(
      "raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]
    );
    const bits = await crypto.subtle.deriveBits({
      name: "PBKDF2",
      salt: enc.encode(salt),
      iterations,
      hash: "SHA-256"
    }, key, 256);

    const actual = btoa(String.fromCharCode(...new Uint8Array(bits)))
      .replace(/=+$/g, "");
    if (actual.length !== expected.length) return false;

    let diff = 0;
    for (let i = 0; i < actual.length; i++) {
      diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
    }
    return diff === 0;
  } catch {
    return false;
  }
}

function safeEqual(a, b) {
  const x = enc.encode(String(a || ""));
  const y = enc.encode(String(b || ""));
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
  return ({
    1: "staff",
    2: "manager",
    3: "owner"
  })[Number(level)] || null;
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email || null,
    role: roleFor(user.access_level),
    access_level: Number(user.access_level),
    active: Number(user.active) === 1,
    must_change_password: Number(user.must_change_password) === 1
  };
}

async function readBody(req) {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

function validUsername(value) {
  return typeof value === "string" &&
    /^[A-Za-z0-9._-]{3,40}$/.test(value.trim());
}

function validEmail(value) {
  if (value === null || value === undefined || value === "") return true;
  return typeof value === "string" &&
    value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function validPassword(value) {
  return typeof value === "string" &&
    value.length >= 10 && value.length <= 1024;
}

function validFutureDate(value) {
  if (typeof value !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value &&
    value >= new Date().toISOString().slice(0, 10);
}

async function findSession(req, env) {
  const token = bearer(req);
  if (!token) return null;
  const hash = await sha256(token);

  return await env.DB.prepare(`
    SELECT
      s.id AS session_id,
      s.user_id,
      s.expires_at,
      u.id,
      u.username,
      u.email,
      u.access_level,
      u.active,
      u.must_change_password
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
      AND s.revoked = 0
      AND s.expires_at > datetime('now')
      AND u.active = 1
      AND (u.access_level <> 0 OR s.created_at > datetime('now', '-30 minutes'))
    LIMIT 1
  `).bind(hash).first();
}

async function createSession(userId, env, duration = `+${DAYS} days`) {
  const token = randomToken(32);
  const hash = await sha256(token);
  const id = randomToken(16);

  const expiration = await env.DB.prepare(`
    SELECT datetime('now', ?) AS expiration
  `).bind(duration).first();

  await env.DB.prepare(`
    INSERT INTO sessions (
      id, user_id, token_hash, expires_at, revoked, created_at
    ) VALUES (?, ?, ?, ?, 0, datetime('now'))
  `).bind(id, userId, hash, expiration.expiration).run();

  return {
    access_token: token,
    expires_at: expiration.expiration
  };
}

async function audit(env, userId, action, details = "") {
  await env.DB.prepare(`
    INSERT INTO audit_log (user_id, action, details, created_at)
    VALUES (?, ?, ?, datetime('now'))
  `).bind(userId, action, String(details).slice(0, 500)).run();
}

async function requireSession(req, env) {
  return await findSession(req, env);
}

function canManageTarget(actor, targetLevel) {
  const actorLevel = Number(actor.access_level);
  targetLevel = Number(targetLevel);

  // Nivel 0 administra cuentas operativas 1, 2 y 3.
  if (actorLevel === 0) return [1, 2, 3].includes(targetLevel);

  // Propietaria (nivel 3) administra únicamente niveles 1 y 2.
  if (actorLevel === 3) return [1, 2].includes(targetLevel);

  return false;
}

function canCreateLevel(actor, targetLevel) {
  const actorLevel = Number(actor.access_level);
  targetLevel = Number(targetLevel);
  if (actorLevel === 0) return [1, 2, 3].includes(targetLevel);
  if (actorLevel === 3) return [1, 2].includes(targetLevel);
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
    WHERE (username = ? COLLATE NOCASE
       OR (? IS NOT NULL AND email = ? COLLATE NOCASE))
      AND (? IS NULL OR id <> ?)
    LIMIT 1
  `).bind(
    username,
    email || null,
    email || null,
    exceptId,
    exceptId
  ).first();
  return !!row;
}


async function findVipSession(req, env) {
  const token=bearer(req); if(!token) return null;
  const hash=await sha256(token);
  return await env.DB.prepare("SELECT s.id AS session_id,s.vip_account_id,s.expires_at,v.id,v.full_name,v.phone,v.email,v.status,v.must_change_password,v.client_id FROM vip_sessions s JOIN vip_accounts v ON v.id=s.vip_account_id WHERE s.token_hash=? AND s.revoked=0 AND s.expires_at>datetime('now') AND v.status='active' LIMIT 1").bind(hash).first();
}
async function createVipSession(accountId,env) {
  const token=randomToken(32), hash=await sha256(token), sessionId=randomToken(16);
  const expiration=await env.DB.prepare("SELECT datetime('now', ?) AS expiration").bind("+7 days").first();
  await env.DB.prepare("INSERT INTO vip_sessions (id,vip_account_id,token_hash,expires_at,revoked,created_at) VALUES (?,?,?,?,0,datetime('now'))").bind(sessionId,accountId,hash,expiration.expiration).run();
  return {access_token:token,expires_at:expiration.expiration};
}
function publicVipAccount(a){return {id:a.id,full_name:a.full_name,phone:a.phone,email:a.email,status:a.status,must_change_password:Number(a.must_change_password)===1};}
async function rateAllowed(env,bucket,maxRequests=10,windowMinutes=15){
  const row=await env.DB.prepare("INSERT INTO api_rate_limits (bucket_key,window_started_at,request_count) VALUES (?,datetime('now'),1) ON CONFLICT(bucket_key) DO UPDATE SET window_started_at=CASE WHEN window_started_at<=datetime('now',?) THEN datetime('now') ELSE window_started_at END,request_count=CASE WHEN window_started_at<=datetime('now',?) THEN 1 ELSE request_count+1 END RETURNING request_count").bind(bucket,"-"+windowMinutes+" minutes","-"+windowMinutes+" minutes").first();
  return Number(row?.request_count||0)<=maxRequests;
}
async function requestBucket(req,env,label,maxRequests,windowMinutes=15){
  const ip=req.headers.get("CF-Connecting-IP")||"unknown";
  return await rateAllowed(env,label+":"+await sha256(ip),maxRequests,windowMinutes);
}

async function handle(req, env) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (!env.DB) {
    return reply(req, env, { error: "Servicio no disponible." }, 500);
  }

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors(req, env) });
  }

  // HEALTH CHECK
  if (path === "/health" && req.method === "GET") {
    try {
      const result = await env.DB.prepare("SELECT 1 AS ok").first();
      return reply(req, env, {
        ok: result?.ok === 1,
        service: "flor-de-loto-api",
        database: "connected"
      });
    } catch {
      return reply(req, env, { ok: false, database: "error" }, 503);
    }
  }

  // CATÁLOGO COMPLETO PARA EL EDITOR PRIVADO (incluye servicios ocultos).
  if (path === "/management/services" && req.method === "GET") {
    const actor = await requireSession(req, env);
    if (!actor || ![0, 2, 3].includes(Number(actor.access_level)) || Number(actor.must_change_password) === 1) {
      return reply(req, env, { error: "No tienes permiso para editar los servicios." }, 403);
    }
    const rows = await env.DB.prepare(`
      SELECT id, name, description, duration_minutes, price, price AS public_price, active
      FROM services ORDER BY name COLLATE NOCASE
    `).all();
    const managed = await env.DB.prepare(`SELECT payload FROM management_state WHERE id = 1`).first().catch(() => null);
    let overrides = [];
    try { overrides = JSON.parse(managed?.payload || "{}").services || []; } catch { overrides = []; }
    const byId = new Map((Array.isArray(overrides) ? overrides : []).map(x => [String(x.id), x]));
    const services = (rows.results || []).map(row => {
      const edit = byId.get(String(row.id));
      return edit ? { ...row, name: String(edit.name || row.name), description: String(edit.description ?? row.description ?? ""), duration_minutes: Number(edit.duration_minutes || row.duration_minutes || 0), price: String(edit.price ?? row.price ?? ""), public_price: String(edit.price ?? row.price ?? ""), image_url: String(edit.image_url || ""), active: edit.active === false ? 0 : row.active } : row;
    });
    return reply(req, env, { services });
  }

  // ESTADO PRIVADO DE DIRECCIÓN, INVENTARIO Y ECONOMÍA.
  // Un único almacén lógico; escrituras con control optimista de revisión.
  if (path === "/management/state" && ["GET", "PUT"].includes(req.method)) {
    const actor = await requireSession(req, env);
    if (!actor || ![0, 2, 3].includes(Number(actor.access_level)) || Number(actor.must_change_password) === 1) {
      return reply(req, env, { error: "No tienes permiso para acceder a la gestión central." }, 403);
    }
    await env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS management_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        revision INTEGER NOT NULL DEFAULT 0,
        payload TEXT NOT NULL DEFAULT '{}',
        updated_by INTEGER,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `).run();
    await env.DB.prepare(`
      INSERT OR IGNORE INTO management_state (id, revision, payload, updated_by)
      VALUES (1, 0, '{}', ?)
    `).bind(actor.id).run();

    if (req.method === "GET") {
      const row = await env.DB.prepare(`
        SELECT revision, payload, updated_at FROM management_state WHERE id = 1
      `).first();
      let state = {};
      try { state = JSON.parse(row?.payload || "{}"); } catch { state = {}; }
      return reply(req, env, { revision: Number(row?.revision || 0), state, updated_at: row?.updated_at || null });
    }

    const body = await readBody(req);
    if (!body || !body.state || typeof body.state !== "object" || Array.isArray(body.state)) {
      return reply(req, env, { error: "Estado de gestión no válido." }, 400);
    }
    const expected = Number(body.revision);
    if (!Number.isInteger(expected) || expected < 0) {
      return reply(req, env, { error: "Revisión de datos no válida." }, 400);
    }
    const payload = JSON.stringify(body.state);
    if (payload.length > 700000) {
      return reply(req, env, { error: "El estado supera el tamaño permitido. Reduce el contenido adjunto." }, 413);
    }
    const result = await env.DB.prepare(`
      UPDATE management_state
      SET payload = ?, revision = revision + 1, updated_by = ?, updated_at = datetime('now')
      WHERE id = 1 AND revision = ?
    `).bind(payload, actor.id, expected).run();
    if (Number(result.meta?.changes || 0) !== 1) {
      return reply(req, env, { error: "Los datos cambiaron desde otra sesión. Recarga la gestión para evitar sobrescribir información." }, 409);
    }
    await audit(env, actor.id, "management.state_saved", `Revisión ${expected + 1}; tamaño ${payload.length} bytes`);
    return reply(req, env, { ok: true, revision: expected + 1 });
  }

  // LOGIN NORMAL: username o email.
  if (path === "/auth/login" && req.method === "POST") {
    const body = await readBody(req);
    if (!body) return reply(req, env, { error: "JSON inválido." }, 400);

    const username = String(body.username || "").trim();
    const password = String(body.password || "");

    if (!username || !password || password.length > 1024) {
      return reply(req, env, {
        error: "Usuario y contraseña obligatorios."
      }, 400);
    }

    const user = await env.DB.prepare(`
      SELECT id, username, email, password_hash,
             access_level, active, must_change_password
      FROM users
      WHERE username = ? COLLATE NOCASE
         OR email = ? COLLATE NOCASE
      LIMIT 1
    `).bind(username, username).first();

    if (
      !user || Number(user.active) !== 1 ||
      !(await verifyPassword(password, user.password_hash))
    ) {
      return reply(req, env, { error: "Credenciales incorrectas." }, 401);
    }

    if (!roleFor(user.access_level)) {
      return reply(req, env, {
        error: "Este perfil utiliza el acceso maestro."
      }, 403);
    }

    const session = await createSession(user.id, env);
    await audit(env, user.id, "auth.login",
      String(body.device_label || "").slice(0, 120));

    return reply(req, env, {
      ...session,
      user: publicUser(user)
    });
  }

  // VALIDAR SESIÓN NORMAL
  if (path === "/auth/me" && req.method === "GET") {
    const session = await requireSession(req, env);
    if (!session || !roleFor(session.access_level)) {
      return reply(req, env, { error: "Sesión inválida o vencida." }, 401);
    }
    return reply(req, env, {
      user: publicUser(session),
      expires_at: session.expires_at
    });
  }

  // CAMBIAR CONTRASEÑA: requiere sesión normal y contraseña actual.
  if (path === "/auth/change-password" && req.method === "POST") {
    const session = await requireSession(req, env);
    if (!session || !roleFor(session.access_level)) {
      return reply(req, env, { error: "Sesión inválida o vencida." }, 401);
    }

    const body = await readBody(req);
    if (!body) return reply(req, env, { error: "JSON inválido." }, 400);

    const currentPassword = String(body.current_password || "");
    const newPassword = body.new_password;

    if (!validPassword(newPassword)) {
      return reply(req, env, {
        error: "La nueva contraseña debe tener entre 10 y 1024 caracteres."
      }, 400);
    }

    const stored = await env.DB.prepare(`
      SELECT password_hash FROM users WHERE id = ?
    `).bind(session.id).first();

    if (!stored || !(await verifyPassword(currentPassword, stored.password_hash))) {
      return reply(req, env, {
        error: "La contraseña actual no es correcta."
      }, 401);
    }

    if (currentPassword === newPassword) {
      return reply(req, env, {
        error: "La nueva contraseña debe ser diferente."
      }, 400);
    }

    const hash = await passwordHash(newPassword);
    await env.DB.prepare(`
      UPDATE users
      SET password_hash = ?, must_change_password = 0,
          updated_at = datetime('now')
      WHERE id = ?
    `).bind(hash, session.id).run();

    // Revocar las demás sesiones; conservar la sesión actual.
    await env.DB.prepare(`
      UPDATE sessions
      SET revoked = 1
      WHERE user_id = ? AND id <> ? AND revoked = 0
    `).bind(session.id, session.session_id).run();

    await audit(env, session.id, "auth.password_changed");
    return reply(req, env, { ok: true, message: "Contraseña actualizada." });
  }

  // CERRAR SESIÓN
  if (path === "/auth/logout" && req.method === "POST") {
    const token = bearer(req);
    if (token) {
      const hash = await sha256(token);
      await env.DB.prepare(`
        UPDATE sessions SET revoked = 1 WHERE token_hash = ?
      `).bind(hash).run();
    }
    return reply(req, env, { ok: true });
  }

  // INICIALIZAR ACCESO MAESTRO UNA SOLA VEZ.
  if (path === "/owner/bootstrap" && req.method === "POST") {
    const body = await readBody(req);
    if (!body) return reply(req, env, { error: "JSON inválido." }, 400);

    if (
      !env.OWNER_BOOTSTRAP_KEY || !env.OWNER_MASTER_KEY ||
      !safeEqual(body.bootstrap_key, env.OWNER_BOOTSTRAP_KEY) ||
      !safeEqual(body.master_key, env.OWNER_MASTER_KEY)
    ) {
      return reply(req, env, { error: "Autorización inválida." }, 403);
    }

    const existing = await env.DB.prepare(`
      SELECT id FROM users WHERE access_level = 0 LIMIT 1
    `).first();

    if (existing) {
      return reply(req, env, {
        error: "El acceso maestro ya fue inicializado."
      }, 409);
    }

    await env.DB.prepare(`
      CREATE UNIQUE INDEX IF NOT EXISTS one_level_zero_user
      ON users(access_level) WHERE access_level = 0
    `).run();

    const username = "owner-master";
    const unusablePassword = randomToken(48);
    const hash = await passwordHash(unusablePassword);

    try {
      await env.DB.prepare(`
        INSERT INTO users (
          username, email, password_hash, access_level, active,
          created_at, updated_at
        ) VALUES (?, NULL, ?, 0, 1, datetime('now'), datetime('now'))
      `).bind(username, hash).run();
    } catch {
      return reply(req, env, {
        error: "No se pudo crear el acceso maestro."
      }, 409);
    }

    const owner = await env.DB.prepare(`
      SELECT id FROM users WHERE username = ?
    `).bind(username).first();

    if (!owner) {
      return reply(req, env, { error: "No se pudo completar la inicialización." }, 500);
    }

    await audit(env, owner.id, "owner.bootstrap", "Acceso maestro inicializado");
    return reply(req, env, {
      ok: true,
      message: "Acceso maestro creado. Retira OWNER_BOOTSTRAP_KEY de los secretos."
    }, 201);
  }

  // VERIFICAR CLAVE MAESTRA Y EMITIR SESIÓN.
  if (path === "/owner/verify" && req.method === "POST") {
    const body = await readBody(req);
    if (!body) return reply(req, env, { error: "JSON inválido." }, 400);

    if (!env.OWNER_MASTER_KEY) {
      return reply(req, env, {
        error_code: "MASTER_KEY_NOT_CONFIGURED",
        error: "La clave maestra no está configurada en este entorno."
      }, 503);
    }

    if (!safeEqual(body.master_key, env.OWNER_MASTER_KEY)) {
      return reply(req, env, {
        error_code: "MASTER_KEY_INVALID",
        error: "La clave maestra no coincide con la configurada en este entorno."
      }, 401);
    }

    const owner = await env.DB.prepare(`
      SELECT id, username, email, access_level, active, must_change_password
      FROM users
      WHERE access_level = 0 AND active = 1
      LIMIT 1
    `).first();

    if (!owner) {
      return reply(req, env, {
        error: "El acceso maestro todavía no ha sido inicializado."
      }, 404);
    }

    await env.DB.prepare(`
      UPDATE sessions SET revoked = 1
      WHERE user_id = ? AND revoked = 0
    `).bind(owner.id).run();

    const session = await createSession(owner.id, env, "+30 minutes");
    await audit(env, owner.id, "owner.verify", "Acceso maestro verificado");

    return reply(req, env, {
      ...session,
      user: { id: owner.id, username: owner.username, role: "master" }
    });
  }

  // VALIDAR SESIÓN MAESTRA.
  if (path === "/owner/me" && req.method === "GET") {
    const session = await requireSession(req, env);
    if (!session || Number(session.access_level) !== 0) {
      return reply(req, env, {
        error: "Sesión maestra inválida o vencida."
      }, 401);
    }
    return reply(req, env, {
      user: { id: session.id, username: session.username, role: "master" },
      expires_at: session.expires_at
    });
  }

  // LISTAR CUENTAS OPERATIVAS. Nunca muestra el nivel 0.
  if (path === "/users" && req.method === "GET") {
    const actor = await requireSession(req, env);
    if (!actor || ![0, 3].includes(Number(actor.access_level)) || Number(actor.must_change_password) === 1) {
      return reply(req, env, { error: "No tienes permiso para esta operación." }, 403);
    }

    const rows = Number(actor.access_level) === 0
      ? await env.DB.prepare(`
          SELECT id, username, email, access_level, active, must_change_password
          FROM users WHERE access_level IN (1, 2, 3)
          ORDER BY access_level DESC, username COLLATE NOCASE
        `).all()
      : await env.DB.prepare(`
          SELECT id, username, email, access_level, active, must_change_password
          FROM users WHERE access_level IN (1, 2)
          ORDER BY access_level DESC, username COLLATE NOCASE
        `).all();

    return reply(req, env, {
      users: (rows.results || []).map(publicUser)
    });
  }

  // CREAR CUENTA OPERATIVA.
  if (path === "/users" && req.method === "POST") {
    const actor = await requireSession(req, env);
    if (!actor || ![0, 3].includes(Number(actor.access_level)) || Number(actor.must_change_password) === 1) {
      return reply(req, env, { error: "No tienes permiso para esta operación." }, 403);
    }

    const body = await readBody(req);
    if (!body) return reply(req, env, { error: "JSON inválido." }, 400);

    const username = String(body.username || "").trim();
    const email = body.email == null ? null : String(body.email).trim();
    const level = Number(body.access_level);

    if (!validUsername(username)) {
      return reply(req, env, {
        error: "El usuario debe tener entre 3 y 40 caracteres: letras, números, punto, guion o guion bajo."
      }, 400);
    }
    if (!validEmail(email)) {
      return reply(req, env, { error: "El correo electrónico no es válido." }, 400);
    }
    if (!canCreateLevel(actor, level)) {
      return reply(req, env, { error: "No puedes crear ese nivel de acceso." }, 403);
    }

    if (Number(actor.access_level) === 0 && level === 3) {
      const existingOwner = await env.DB.prepare(`
        SELECT id FROM users WHERE access_level = 3 LIMIT 1
      `).first();
      if (existingOwner) {
        return reply(req, env, {
          error: "Ya existe una cuenta de propietaria. No se puede crear otra desde la inicialización."
        }, 409);
      }
    }

    if (await usernameOrEmailExists(env, username, email)) {
      return reply(req, env, {
        error: "El nombre de usuario o correo ya está registrado."
      }, 409);
    }

    const temporaryPassword = randomToken(12);
    const hash = await passwordHash(temporaryPassword);

    try {
      const result = await env.DB.prepare(`
        INSERT INTO users (
          username, email, password_hash, access_level, active,
          must_change_password, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 1, 1, datetime('now'), datetime('now'))
      `).bind(username, email || null, hash, level).run();

      const newId = result.meta?.last_row_id;
      await audit(env, actor.id, "users.create",
        `Cuenta ${username}; nivel ${level}; id ${newId || "n/d"}`);

      const created = newId ? await getUserById(env, newId) : null;
      return reply(req, env, {
        ok: true,
        user: created ? publicUser(created) : {
          username, email: email || null, access_level: level,
          role: roleFor(level), active: true, must_change_password: true
        },
        temporary_password: temporaryPassword,
        message: "Entrega esta contraseña de forma privada. Solo se muestra ahora."
      }, 201);
    } catch (error) {
      console.error("users.create failed", error);
      return reply(req, env, { error: "No se pudo crear la cuenta." }, 500);
    }
  }

  // MODIFICAR NOMBRE, CORREO O NIVEL DE UNA CUENTA OPERATIVA.
  const updateMatch = path.match(/^\/users\/(\d+)$/);
  if (updateMatch && req.method === "PUT") {
    const actor = await requireSession(req, env);
    if (!actor || ![0, 3].includes(Number(actor.access_level)) || Number(actor.must_change_password) === 1) {
      return reply(req, env, { error: "No tienes permiso para esta operación." }, 403);
    }

    const targetId = Number(updateMatch[1]);
    const target = await getUserById(env, targetId);
    if (!target || !canManageTarget(actor, target.access_level)) {
      return reply(req, env, { error: "Cuenta no encontrada o sin permiso." }, 404);
    }

    const body = await readBody(req);
    if (!body) return reply(req, env, { error: "JSON inválido." }, 400);

    const username = body.username === undefined
      ? target.username : String(body.username).trim();
    const email = body.email === undefined
      ? target.email : (body.email == null ? null : String(body.email).trim());
    const level = body.access_level === undefined
      ? Number(target.access_level) : Number(body.access_level);

    if (!validUsername(username)) {
      return reply(req, env, { error: "Nombre de usuario no válido." }, 400);
    }
    if (!validEmail(email)) {
      return reply(req, env, { error: "Correo electrónico no válido." }, 400);
    }
    if (!canManageTarget(actor, level)) {
      return reply(req, env, { error: "No puedes asignar ese nivel de acceso." }, 403);
    }
    if (await usernameOrEmailExists(env, username, email, targetId)) {
      return reply(req, env, {
        error: "El nombre de usuario o correo ya está registrado."
      }, 409);
    }

    await env.DB.prepare(`
      UPDATE users
      SET username = ?, email = ?, access_level = ?, updated_at = datetime('now')
      WHERE id = ?
    `).bind(username, email || null, level, targetId).run();

    await audit(env, actor.id, "users.update",
      `Cuenta id ${targetId}; nivel ${Number(target.access_level)} a ${level}`);

    const updated = await getUserById(env, targetId);
    return reply(req, env, { ok: true, user: publicUser(updated) });
  }

  // REINICIAR CONTRASEÑA DE UNA CUENTA; DEVUELVE CLAVE TEMPORAL UNA SOLA VEZ.
  const resetMatch = path.match(/^\/users\/(\d+)\/reset-password$/);
  if (resetMatch && req.method === "POST") {
    const actor = await requireSession(req, env);
    if (!actor || ![0, 3].includes(Number(actor.access_level)) || Number(actor.must_change_password) === 1) {
      return reply(req, env, { error: "No tienes permiso para esta operación." }, 403);
    }

    const targetId = Number(resetMatch[1]);
    const target = await getUserById(env, targetId);
    if (!target || !canManageTarget(actor, target.access_level)) {
      return reply(req, env, { error: "Cuenta no encontrada o sin permiso." }, 404);
    }

    const temporaryPassword = randomToken(12);
    const hash = await passwordHash(temporaryPassword);

    await env.DB.prepare(`
      UPDATE users
      SET password_hash = ?, must_change_password = 1,
          updated_at = datetime('now')
      WHERE id = ?
    `).bind(hash, targetId).run();

    await env.DB.prepare(`
      UPDATE sessions SET revoked = 1
      WHERE user_id = ? AND revoked = 0
    `).bind(targetId).run();

    await audit(env, actor.id, "users.password_reset", `Restablecimiento de cuenta id ${targetId}`);

    return reply(req, env, {
      ok: true,
      temporary_password: temporaryPassword,
      message: "Entrega esta contraseña de forma privada. La cuenta deberá cambiarla al entrar."
    });
  }

  // REACTIVAR CUENTA CON CONTRASEÑA TEMPORAL NUEVA Y REVOCACIÓN DE SESIONES ANTERIORES.
  const activateParts = path.split("/");
  if (activateParts.length === 4 && activateParts[1] === "users" && activateParts[3] === "activate" && req.method === "POST") {
    const actor = await requireSession(req, env);
    if (!actor || ![0, 3].includes(Number(actor.access_level)) || Number(actor.must_change_password) === 1) {
      return reply(req, env, { error: "No tienes permiso para esta operación." }, 403);
    }
    const targetId = Number(activateParts[2]);
    const target = await getUserById(env, targetId);
    if (!target || !canManageTarget(actor, target.access_level)) {
      return reply(req, env, { error: "Cuenta no encontrada o sin permiso." }, 404);
    }
    const temporaryPassword = randomToken(12);
    const hash = await passwordHash(temporaryPassword);
    await env.DB.prepare("UPDATE users SET active=1,password_hash=?,must_change_password=1,updated_at=datetime('now') WHERE id=?")
      .bind(hash, targetId).run();
    await env.DB.prepare("UPDATE sessions SET revoked=1 WHERE user_id=? AND revoked=0").bind(targetId).run();
    await audit(env, actor.id, "user.activated", "Cuenta id " + targetId);
    return reply(req, env, {
      ok: true,
      temporary_password: temporaryPassword,
      message: "Cuenta reactivada. Entrega la contraseña temporal en privado; deberá cambiarse al entrar."
    });
  }

  // DESACTIVAR CUENTA Y REVOCAR TODAS SUS SESIONES.
  const deactivateMatch = path.match(/^\/users\/(\d+)\/deactivate$/);
  if (deactivateMatch && req.method === "POST") {
    const actor = await requireSession(req, env);
    if (!actor || ![0, 3].includes(Number(actor.access_level)) || Number(actor.must_change_password) === 1) {
      return reply(req, env, { error: "No tienes permiso para esta operación." }, 403);
    }

    const targetId = Number(deactivateMatch[1]);
    const target = await getUserById(env, targetId);
    if (!target || !canManageTarget(actor, target.access_level)) {
      return reply(req, env, { error: "Cuenta no encontrada o sin permiso." }, 404);
    }

    await env.DB.prepare(`
      UPDATE users SET active = 0, updated_at = datetime('now')
      WHERE id = ?
    `).bind(targetId).run();

    await env.DB.prepare(`
      UPDATE sessions SET revoked = 1
      WHERE user_id = ? AND revoked = 0
    `).bind(targetId).run();

    await audit(env, actor.id, "users.deactivate", `Cuenta id ${targetId}`);
    return reply(req, env, { ok: true, message: "Cuenta desactivada." });
  }

  // REACTIVAR CUENTA DESACTIVADA.
  const activateMatch = path.match(/^\/users\/(\d+)\/activate$/);
  if (activateMatch && req.method === "POST") {
    const actor = await requireSession(req, env);
    if (!actor || ![0, 3].includes(Number(actor.access_level)) || Number(actor.must_change_password) === 1) {
      return reply(req, env, { error: "No tienes permiso para esta operación." }, 403);
    }

    const targetId = Number(activateMatch[1]);
    const target = await getUserById(env, targetId);
    if (!target || !canManageTarget(actor, target.access_level)) {
      return reply(req, env, { error: "Cuenta no encontrada o sin permiso." }, 404);
    }

    await env.DB.prepare(`
      UPDATE users SET active = 1, updated_at = datetime('now')
      WHERE id = ?
    `).bind(targetId).run();

    await audit(env, actor.id, "users.activate", `Cuenta id ${targetId}`);
    const updated = await getUserById(env, targetId);
    return reply(req, env, { ok: true, user: publicUser(updated) });
  }


  // CONTENIDO PÚBLICO: solo servicios publicados y configuración pública.
  if (path === "/public/services" && req.method === "GET") {
    const rows = await env.DB.prepare(`
      SELECT id, name, description, duration_minutes,
             price, price AS public_price, active
      FROM services
      ORDER BY name COLLATE NOCASE
    `).all();
    const managed = await env.DB.prepare(`SELECT payload FROM management_state WHERE id = 1`).first().catch(() => null);
    let overrides = [];
    try { overrides = JSON.parse(managed?.payload || "{}").services || []; } catch { overrides = []; }
    const byId = new Map((Array.isArray(overrides) ? overrides : []).map(x => [String(x.id), x]));
    const services = (rows.results || []).map(row => {
      const edit = byId.get(String(row.id));
      return edit ? {
        ...row,
        name: String(edit.name || row.name),
        description: String(edit.description ?? row.description ?? ""),
        duration_minutes: Number(edit.duration_minutes || row.duration_minutes || 0),
        price: String(edit.price ?? row.price ?? ""),
        public_price: String(edit.price ?? row.price ?? ""),
        image_url: String(edit.image_url || ""),
        active: edit.active === false ? 0 : row.active
      } : row;
    }).filter(row => Number(row.active) === 1);
    return reply(req, env, { services });
  }

  if (path === "/public/site" && req.method === "GET") {
    const row = await env.DB.prepare(`
      SELECT business_name, hero_image_url, public_phone, public_whatsapp,
             instagram_url, address, opening_hours
      FROM public_site WHERE id = 1 LIMIT 1
    `).first();
    const managed = await env.DB.prepare(`SELECT payload FROM management_state WHERE id = 1`).first().catch(() => null);
    let site = {};
    try { site = JSON.parse(managed?.payload || "{}").site || {}; } catch { site = {}; }
    return reply(req, env, {
      ...(row || {}),
      ...(site.name ? { business_name: site.name } : {}),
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
    const managed = await env.DB.prepare(`SELECT payload FROM management_state WHERE id = 1`).first().catch(() => null);
    let photos = [];
    try { photos = JSON.parse(managed?.payload || "{}").photos || []; } catch { photos = []; }
    return reply(req, env, { photos: Array.isArray(photos) ? photos : [] });
  }

  // SOLICITUD PÚBLICA: nunca confirma una cita ni revela agenda.
  if (path === "/public/booking-requests" && req.method === "POST") {
    if (!(await requestBucket(req, env, "public-booking", 8, 15))) return reply(req, env, { error: "Demasiadas solicitudes desde esta conexión. Inténtalo más tarde." }, 429);
    const body = await readBody(req);
    if (!body) return reply(req, env, { error: "JSON inválido." }, 400);
    const customerName=String(body.customer_name||"").trim(), phone=String(body.phone||"").trim();
    const email=String(body.email||"").trim(), serviceId=String(body.service_id||"").trim();
    const preferredDate=String(body.preferred_date||"").trim(), preferredTime=String(body.preferred_time||"").trim();
    const notes=String(body.notes||"").trim(), clientRequestId=String(body.client_request_id||"").trim();
    if(!customerName||customerName.length>120||!phone||phone.length>30||! /^[+]?[0-9 ()-]{7,20}$/.test(phone)||
       !validEmail(email)||!serviceId||serviceId.length>80||!validFutureDate(preferredDate)||
       preferredTime.length>80||notes.length>1000||body.consent!==true||
       (clientRequestId&&!/^[A-Za-z0-9_-]{8,100}$/.test(clientRequestId))){
      return reply(req,env,{error:"Revisa los datos obligatorios y el consentimiento."},400);
    }
    const service=await env.DB.prepare("SELECT id FROM services WHERE CAST(id AS TEXT)=? OR name=? COLLATE NOCASE LIMIT 1").bind(serviceId,serviceId).first();
    if(!service)return reply(req,env,{error:"El servicio seleccionado ya no está disponible."},400);
    if(clientRequestId){
      const prior=await env.DB.prepare("SELECT id,status,customer_name,phone,email,service_id,preferred_date,preferred_time,notes FROM booking_requests WHERE client_request_id=?").bind(clientRequestId).first();
      if(prior){
        const same=prior.customer_name===customerName&&prior.phone===phone&&String(prior.email||"")===email&&Number(prior.service_id)===Number(service.id)&&prior.preferred_date===preferredDate&&String(prior.preferred_time||"")===preferredTime&&String(prior.notes||"")===notes;
        if(!same)return reply(req,env,{error:"El identificador de solicitud ya fue utilizado con otros datos."},409);
        return reply(req,env,{ok:true,duplicate:true,request_id:prior.id,status:prior.status,message:"Esta solicitud ya había sido recibida."},200);
      }
    }
    const result=await env.DB.prepare("INSERT OR IGNORE INTO booking_requests (client_request_id,customer_name,phone,email,service_id,preferred_date,preferred_time,notes,consent,status,source,created_at) VALUES (?,?,?,?,?,?,?,?,1,'pending_approval','web-fl-public',datetime('now'))").bind(clientRequestId||null,customerName,phone,email||null,service.id,preferredDate,preferredTime,notes||null).run();
    let savedId=result.meta?.last_row_id||null;
    if(clientRequestId){
      const saved=await env.DB.prepare("SELECT id,status FROM booking_requests WHERE client_request_id=?").bind(clientRequestId).first();
      if(!saved)return reply(req,env,{error:"No se pudo guardar la solicitud."},409);
      savedId=saved.id;
      if(Number(result.meta?.changes||0)===0)return reply(req,env,{ok:true,duplicate:true,request_id:saved.id,status:saved.status,message:"Esta solicitud ya había sido recibida."},200);
    }
    return reply(req,env,{ok:true,request_id:savedId,status:"pending_approval",message:"Solicitud recibida; la cita queda pendiente de aprobación."},201);
  }

  // VIP: registro con aprobación manual, acceso y recuperación asistida.
  if (path === "/vip/register" && req.method === "POST") {
    if (!(await requestBucket(req,env,"vip-register",5,15))) return reply(req,env,{error:"Demasiados intentos. Espera antes de volver a intentarlo."},429);
    const b=await readBody(req); if(!b) return reply(req,env,{error:"JSON inválido."},400);
    const name=String(b.full_name||"").trim(), phone=String(b.phone||"").trim(), email=String(b.email||"").trim().toLowerCase();
    if(!name||name.length>120||! /^[+0-9 ()-]{7,30}$/.test(phone)||!validEmail(email)||!email||!validPassword(b.password)||b.consent!==true)
      return reply(req,env,{error:"Revisa nombre, teléfono, correo, contraseña y consentimiento. La contraseña debe tener al menos 10 caracteres."},400);
    const hash=await passwordHash(b.password);
    try {
      const result=await env.DB.prepare("INSERT INTO vip_accounts (full_name,phone,email,password_hash,status,consent,consent_at,created_at,updated_at) VALUES (?,?,?,?,'pending_approval',1,datetime('now'),datetime('now'),datetime('now'))").bind(name,phone,email,hash).run();
      return reply(req,env,{ok:true,request_id:result.meta?.last_row_id||null,status:"pending_approval",message:"Solicitud VIP recibida. El salón verificará tu identidad y aprobará la cuenta antes de habilitar el acceso."},201);
    } catch { return reply(req,env,{error:"No se pudo registrar la cuenta. Comprueba si el teléfono o correo ya están registrados."},409); }
  }
  if (path === "/vip/login" && req.method === "POST") {
    if (!(await requestBucket(req,env,"vip-login",10,15))) return reply(req,env,{error:"Demasiados intentos. Espera antes de volver a intentarlo."},429);
    const b=await readBody(req); if(!b) return reply(req,env,{error:"JSON inválido."},400);
    const identifier=String(b.identifier||"").trim(), password=String(b.password||"");
    if(!identifier||!password||password.length>1024) return reply(req,env,{error:"Correo o teléfono y contraseña son obligatorios."},400);
    const a=await env.DB.prepare("SELECT id,full_name,phone,email,password_hash,status,must_change_password FROM vip_accounts WHERE email=? COLLATE NOCASE OR phone=? LIMIT 1").bind(identifier,identifier).first();
    if(!a||!(await verifyPassword(password,a.password_hash))) return reply(req,env,{error:"Credenciales no válidas."},401);
    if(a.status!=="active") return reply(req,env,{error:a.status==="pending_approval"?"Tu solicitud VIP todavía está pendiente de aprobación.":"La cuenta no está disponible. Contacta con el salón."},403);
    return reply(req,env,{...(await createVipSession(a.id,env)),user:publicVipAccount(a)});
  }
  if (path === "/vip/me" && req.method === "GET") {
    const a=await findVipSession(req,env); if(!a) return reply(req,env,{error:"Sesión VIP inválida o vencida."},401);
    return reply(req,env,{user:publicVipAccount(a),expires_at:a.expires_at});
  }
  if (path === "/vip/change-password" && req.method === "POST") {
    const a=await findVipSession(req,env); if(!a) return reply(req,env,{error:"Sesión VIP inválida o vencida."},401);
    const b=await readBody(req); if(!b||!validPassword(b.new_password)) return reply(req,env,{error:"La nueva contraseña debe tener al menos 10 caracteres."},400);
    const stored=await env.DB.prepare("SELECT password_hash FROM vip_accounts WHERE id=?").bind(a.id).first();
    if(!stored||!(await verifyPassword(String(b.current_password||""),stored.password_hash))) return reply(req,env,{error:"La contraseña actual no es correcta."},401);
    await env.DB.prepare("UPDATE vip_accounts SET password_hash=?,must_change_password=0,updated_at=datetime('now') WHERE id=?").bind(await passwordHash(b.new_password),a.id).run();
    await env.DB.prepare("UPDATE vip_sessions SET revoked=1 WHERE vip_account_id=? AND id<>? AND revoked=0").bind(a.id,a.session_id).run();
    return reply(req,env,{ok:true,message:"Contraseña actualizada."});
  }
  if (path === "/vip/logout" && req.method === "POST") {
    const token=bearer(req); if(token) await env.DB.prepare("UPDATE vip_sessions SET revoked=1 WHERE token_hash=?").bind(await sha256(token)).run();
    return reply(req,env,{ok:true});
  }
  if (path === "/vip/password-reset-requests" && req.method === "POST") {
    if (!(await requestBucket(req,env,"vip-reset",3,60))) return reply(req,env,{error:"Demasiadas solicitudes. Inténtalo más tarde."},429);
    const b=await readBody(req), contact=String(b?.contact||"").trim().slice(0,254);
    if(!contact) return reply(req,env,{error:"Indica el correo o teléfono de la cuenta."},400);
    const a=await env.DB.prepare("SELECT id FROM vip_accounts WHERE email=? COLLATE NOCASE OR phone=? LIMIT 1").bind(contact,contact).first();
    await env.DB.prepare("INSERT INTO vip_password_reset_requests (vip_account_id,contact,status,created_at) VALUES (?,?,'pending',datetime('now'))").bind(a?.id||null,contact).run();
    return reply(req,env,{ok:true,message:"Si existe una cuenta con esos datos, el salón revisará la solicitud y contactará contigo para verificar tu identidad."},202);
  }
  if (path === "/vip/requests" && req.method === "GET") {
    const actor=await requireSession(req,env);
    if(!actor||![0,3].includes(Number(actor.access_level))||Number(actor.must_change_password)===1) return reply(req,env,{error:"No tienes permiso para consultar solicitudes VIP."},403);
    const rows=await env.DB.prepare("SELECT id,full_name,phone,email,status,created_at FROM vip_accounts WHERE status='pending_approval' ORDER BY created_at ASC LIMIT 100").all();
    return reply(req,env,{requests:rows.results||[]});
  }
  const vr=path.split("/");
  if(vr.length===5&&vr[1]==="vip"&&vr[2]==="requests"&&["approve","reject"].includes(vr[4])&&req.method==="POST"){
    const actor=await requireSession(req,env);
    if(!actor||![0,3].includes(Number(actor.access_level))||Number(actor.must_change_password)===1) return reply(req,env,{error:"No tienes permiso para gestionar cuentas VIP."},403);
    const accountId=Number(vr[3]), action=vr[4], a=await env.DB.prepare("SELECT * FROM vip_accounts WHERE id=?").bind(accountId).first();
    if(!a||a.status!=="pending_approval") return reply(req,env,{error:"Solicitud no encontrada o ya revisada."},404);
    if(action==="reject"){
      await env.DB.prepare("UPDATE vip_accounts SET status='rejected',updated_at=datetime('now') WHERE id=? AND status='pending_approval'").bind(accountId).run();
      await audit(env,actor.id,"vip.rejected","Solicitud VIP id "+accountId);
      return reply(req,env,{ok:true,status:"rejected"});
    }
    let client=await env.DB.prepare("SELECT id,phone,email FROM clients WHERE phone=? OR email=? COLLATE NOCASE LIMIT 1").bind(a.phone,a.email).first();
    if(client&&(client.phone!==a.phone||String(client.email).toLowerCase()!==String(a.email).toLowerCase())) return reply(req,env,{error:"Existe una ficha con datos parcialmente coincidentes. Revisa la identidad antes de vincularla."},409);
    if(!client){
      const created=await env.DB.prepare("INSERT INTO clients (full_name,phone,email,active,created_at,updated_at) VALUES (?,?,?,1,datetime('now'),datetime('now'))").bind(a.full_name,a.phone,a.email).run();
      client={id:created.meta?.last_row_id};
    }
    await env.DB.prepare("UPDATE vip_accounts SET status='active',client_id=?,approved_by=?,approved_at=datetime('now'),updated_at=datetime('now') WHERE id=? AND status='pending_approval'").bind(client.id,actor.id,accountId).run();
    await audit(env,actor.id,"vip.approved","Solicitud VIP id "+accountId+"; ficha clienta "+client.id);
    return reply(req,env,{ok:true,status:"active",client_id:client.id});
  }
  if (path === "/vip/password-reset-requests" && req.method === "GET") {
    const actor=await requireSession(req,env);
    if(!actor||![0,3].includes(Number(actor.access_level))||Number(actor.must_change_password)===1) return reply(req,env,{error:"No tienes permiso para consultar solicitudes."},403);
    const rows=await env.DB.prepare("SELECT id,vip_account_id,contact,status,created_at FROM vip_password_reset_requests WHERE status='pending' ORDER BY created_at ASC LIMIT 100").all();
    return reply(req,env,{requests:rows.results||[]});
  }
  const vpr=path.split("/");
  if(vpr.length===5&&vpr[1]==="vip"&&vpr[2]==="password-reset-requests"&&vpr[4]==="reset"&&req.method==="POST"){
    const actor=await requireSession(req,env);
    if(!actor||![0,3].includes(Number(actor.access_level))||Number(actor.must_change_password)===1) return reply(req,env,{error:"No tienes permiso para restablecer contraseñas VIP."},403);
    const requestId=Number(vpr[3]), request=await env.DB.prepare("SELECT * FROM vip_password_reset_requests WHERE id=? AND status='pending'").bind(requestId).first();
    if(!request) return reply(req,env,{error:"Solicitud no encontrada o ya revisada."},404);
    if(!request.vip_account_id){
      await env.DB.prepare("UPDATE vip_password_reset_requests SET status='rejected',handled_by=?,handled_at=datetime('now') WHERE id=?").bind(actor.id,requestId).run();
      return reply(req,env,{error:"No se encontró una cuenta coincidente. No se emitió una contraseña."},404);
    }
    const temporaryPassword=randomToken(12), hash=await passwordHash(temporaryPassword);
    await env.DB.prepare("UPDATE vip_accounts SET password_hash=?,must_change_password=1,updated_at=datetime('now') WHERE id=?").bind(hash,request.vip_account_id).run();
    await env.DB.prepare("UPDATE vip_sessions SET revoked=1 WHERE vip_account_id=? AND revoked=0").bind(request.vip_account_id).run();
    await env.DB.prepare("UPDATE vip_password_reset_requests SET status='completed',handled_by=?,handled_at=datetime('now') WHERE id=?").bind(actor.id,requestId).run();
    await audit(env,actor.id,"vip.password_reset","Solicitud de recuperación id "+requestId);
    return reply(req,env,{ok:true,temporary_password:temporaryPassword,message:"Verifica la identidad y entrega la contraseña temporal por un canal privado. Deberá cambiarse al iniciar sesión."});
  }

  // Revisión manual de solicitudes de cita creadas desde la interfaz pública.
  if (path === "/public/booking-requests" && req.method === "GET") {
    const actor = await requireSession(req, env);
    if (!actor || ![0, 3].includes(Number(actor.access_level)) || Number(actor.must_change_password) === 1) {
      return reply(req, env, { error: "No tienes permiso para consultar solicitudes de citas." }, 403);
    }
    const rows = await env.DB.prepare("SELECT b.id,b.customer_name,b.phone,b.email,b.preferred_date,b.preferred_time,b.notes,b.status,b.created_at,s.name AS service_name FROM booking_requests b JOIN services s ON s.id=b.service_id WHERE b.status='pending_approval' ORDER BY b.created_at ASC LIMIT 200").all();
    return reply(req, env, { requests: rows.results || [] });
  }
  const bookingReviewParts = path.split("/");
  if (bookingReviewParts.length === 5 && bookingReviewParts[1] === "public" && bookingReviewParts[2] === "booking-requests" && bookingReviewParts[4] === "review" && req.method === "POST") {
    const actor = await requireSession(req, env);
    if (!actor || ![0, 3].includes(Number(actor.access_level)) || Number(actor.must_change_password) === 1) {
      return reply(req, env, { error: "No tienes permiso para revisar solicitudes de citas." }, 403);
    }
    const requestId = Number(bookingReviewParts[3]);
    const body = await readBody(req);
    const status = String(body?.status || "");
    const notes = String(body?.review_notes || "").slice(0, 500);
    if (!["approved", "rejected"].includes(status)) return reply(req, env, { error: "Selecciona una decisión válida." }, 400);
    const result = await env.DB.prepare("UPDATE booking_requests SET status=?,reviewed_by=?,reviewed_at=datetime('now'),review_notes=? WHERE id=? AND status='pending_approval'").bind(status, actor.id, notes, requestId).run();
    if (!result.meta?.changes) return reply(req, env, { error: "La solicitud no existe o ya fue revisada." }, 404);
    await audit(env, actor.id, status === "approved" ? "booking_request.handled" : "booking_request.rejected", "Solicitud pública id " + requestId + (notes ? "; " + notes : ""));
    return reply(req, env, { ok: true, status, message: status === "approved" ? "Solicitud marcada como atendida. Comprueba que la cita haya sido registrada en la agenda." : "Solicitud rechazada." });
  }

  // Área operativa de trabajadoras. No se expone management/state.
  if (path === "/staff/workspace" && req.method === "GET") {
    const actor=await requireSession(req,env);
    if(!actor||Number(actor.access_level)!==1||Number(actor.must_change_password)===1) return reply(req,env,{error:"Se requiere una cuenta activa de trabajadora."},403);
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS management_state (id INTEGER PRIMARY KEY CHECK(id=1),revision INTEGER NOT NULL DEFAULT 0,payload TEXT NOT NULL DEFAULT '{}',updated_by INTEGER,updated_at TEXT NOT NULL DEFAULT (datetime('now')))").run();
    await env.DB.prepare("INSERT OR IGNORE INTO management_state (id,revision,payload,updated_by) VALUES (1,0,'{}',?)").bind(actor.id).run();
    const row=await env.DB.prepare("SELECT revision,payload FROM management_state WHERE id=1").first();
    let full={}; try{full=JSON.parse(row?.payload||"{}")}catch{}
    const fl=full.flPwa&&typeof full.flPwa==="object"?full.flPwa:{};
    const clients=(Array.isArray(fl.clients)?fl.clients:[]).filter(x=>x&&x.active!==false).map(x=>({id:String(x.id),name:String(x.name||""),phone:String(x.phone||"")}));
    const services=(Array.isArray(fl.services)?fl.services:[]).filter(x=>x&&x.active!==false).map(x=>({id:String(x.id),name:String(x.name||""),description:String(x.description||""),price:Number(x.price||0),minutes:Number(x.minutes||x.duration_minutes||0),active:true}));
    const inventory=(Array.isArray(fl.inventory)?fl.inventory:[]).map(x=>({id:String(x.id),name:String(x.name||""),unit:String(x.unit||""),stock:Number(x.stock||0),minimum:Number(x.minimum||0)}));
    const appointments=(Array.isArray(fl.appointments)?fl.appointments:[]).filter(x=>x.status!=="cancelled").map(x=>({id:String(x.id),client:String(x.client),service:String(x.service),date:String(x.date||""),time:String(x.time||""),status:String(x.status||"pending")}));
    const workOrders=(Array.isArray(fl.workOrders)?fl.workOrders:[]).filter(x=>x.operator===actor.username);
    return reply(req,env,{revision:Number(row?.revision||0),clients,services,inventory,appointments,workOrders});
  }
  if (path === "/staff/operations/sync" && req.method === "POST") {
    const actor=await requireSession(req,env);
    if(!actor||Number(actor.access_level)!==1||Number(actor.must_change_password)===1) return reply(req,env,{error:"Se requiere una cuenta activa de trabajadora."},403);
    const b=await readBody(req), batchId=String(b?.batch_id||""), expected=Number(b?.revision), ops=b?.operations;
    if(!/^[A-Za-z0-9_-]{16,100}$/.test(batchId)||!Number.isInteger(expected)||expected<0||!Array.isArray(ops)||ops.length<1||ops.length>50) return reply(req,env,{error:"Lote de operaciones no válido."},400);
    const prior=await env.DB.prepare("SELECT staff_user_id,status,applied_revision FROM staff_operation_batches WHERE batch_id=?").bind(batchId).first();
    if(prior&&Number(prior.staff_user_id)!==Number(actor.id)) return reply(req,env,{error:"Identificador de lote no válido."},409);
    if(prior?.status==="applied") return reply(req,env,{ok:true,duplicate:true,revision:Number(prior.applied_revision)});
    const row=await env.DB.prepare("SELECT revision,payload FROM management_state WHERE id=1").first();
    if(!row) return reply(req,env,{error:"Estado central no inicializado."},503);
    if(Number(row.revision)!==expected) return reply(req,env,{error:"El estado central cambió. Actualiza la información antes de volver a sincronizar.",revision:Number(row.revision)},409);
    let full; try{full=JSON.parse(row.payload||"{}")}catch{return reply(req,env,{error:"Estado central ilegible."},500)}
    if(!full.flPwa||typeof full.flPwa!=="object") full.flPwa={};
    const fl=full.flPwa;
    if(!Array.isArray(fl.workOrders)) fl.workOrders=[];
    if(!Array.isArray(fl.inventory)) fl.inventory=[];
    if(!Array.isArray(fl.inventoryMovements)) fl.inventoryMovements=[];
    const clients=new Set((Array.isArray(fl.clients)?fl.clients:[]).filter(x=>x&&x.active!==false).map(x=>String(x.id)));
    const services=new Set((Array.isArray(fl.services)?fl.services:[]).filter(x=>x&&x.active!==false).map(x=>String(x.id)));
    const applied=[];
    for(const op of ops){
      if(!op||typeof op!=="object") return reply(req,env,{error:"Operación no válida."},400);
      if(op.type==="work.started"){
        const w=op.work_order||{}, wid=String(w.id||""), cid=String(w.client_id||""), sid=String(w.service_id||"");
        if(!/^[A-Za-z0-9_-]{8,100}$/.test(wid)||!clients.has(cid)||!services.has(sid)||! /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(w.date||""))||! /^[0-9]{2}:[0-9]{2}$/.test(String(w.start||""))||String(w.notes||"").length>500) return reply(req,env,{error:"Datos del inicio de servicio no válidos."},400);
        if(!fl.workOrders.some(x=>String(x.id)===wid)) fl.workOrders.push({id:wid,client:String(cid),service:String(sid),date:w.date,start:w.start,notes:String(w.notes||""),status:"in_progress",operator:actor.username,createdAt:new Date().toISOString()});
        applied.push({type:op.type,work_order_id:wid});
      }else if(op.type==="work.completed"){
        const wid=String(op.work_order_id||""), work=fl.workOrders.find(x=>String(x.id)===wid);
        if(!work||work.status!=="in_progress"||work.operator!==actor.username) return reply(req,env,{error:"El servicio no existe, no está en curso o pertenece a otra cuenta."},409);
        const consumption=Array.isArray(op.consumption)?op.consumption:[];
        if(consumption.length>20) return reply(req,env,{error:"Demasiados productos en un cierre."},400);
        for(const use of consumption){
          const item=fl.inventory.find(x=>String(x.id)===String(use.item_id||"")), qty=Number(use.quantity);
          if(!item||!Number.isFinite(qty)||qty<=0||Number(item.stock)<qty) return reply(req,env,{error:"No hay existencias suficientes o el producto no existe."},409);
          item.stock=Number(item.stock)-qty;
          fl.inventoryMovements.push({id:randomToken(12),item:item.id,quantity:-qty,workOrder:wid,at:new Date().toISOString(),note:String(op.closing_note||"Consumo registrado por el equipo").slice(0,500)});
        }
        work.status="completed";work.completedAt=new Date().toISOString();work.closingNote=String(op.closing_note||"").slice(0,500);
        applied.push({type:op.type,work_order_id:wid,products:consumption.length});
      }else return reply(req,env,{error:"Tipo de operación no autorizado."},403);
    }
    const payload=JSON.stringify({batch_id:batchId,operations:applied}), newState=JSON.stringify(full), detail="Lote "+batchId+"; operaciones "+ops.length;
    await env.DB.batch([
      env.DB.prepare("INSERT OR IGNORE INTO staff_operation_batches (batch_id,staff_user_id,payload,status,created_at) VALUES (?,?,?,'pending',datetime('now'))").bind(batchId,actor.id,payload),
      env.DB.prepare("UPDATE management_state SET payload=?,revision=revision+1,updated_by=?,updated_at=datetime('now') WHERE id=1 AND revision=? AND EXISTS (SELECT 1 FROM staff_operation_batches WHERE batch_id=? AND staff_user_id=? AND status='pending')").bind(newState,actor.id,expected,batchId,actor.id),
      env.DB.prepare("UPDATE staff_operation_batches SET status='applied',applied_revision=?,applied_at=datetime('now') WHERE batch_id=? AND staff_user_id=? AND status='pending' AND changes()=1").bind(expected+1,batchId,actor.id),
      env.DB.prepare("INSERT INTO audit_log (user_id,action,details,created_at) SELECT ?,'staff.operations_sync',?,datetime('now') WHERE EXISTS (SELECT 1 FROM staff_operation_batches WHERE batch_id=? AND staff_user_id=? AND status='applied') AND NOT EXISTS (SELECT 1 FROM audit_log WHERE user_id=? AND action='staff.operations_sync' AND details=?)").bind(actor.id,detail,batchId,actor.id,actor.id,detail)
    ]);
    const result=await env.DB.prepare("SELECT status,applied_revision FROM staff_operation_batches WHERE batch_id=? AND staff_user_id=?").bind(batchId,actor.id).first();
    if(result?.status!=="applied"){
      const current=await env.DB.prepare("SELECT revision FROM management_state WHERE id=1").first();
      return reply(req,env,{error:"Conflicto de sincronización. Los datos locales se conservaron.",revision:Number(current?.revision||0)},409);
    }
    return reply(req,env,{ok:true,revision:Number(result.applied_revision),operations:ops.length});
  }
  if (path === "/staff/operations" && req.method === "GET") {
    const actor=await requireSession(req,env);
    if(!actor||![0,3].includes(Number(actor.access_level))||Number(actor.must_change_password)===1) return reply(req,env,{error:"No tienes permiso para consultar la auditoría del equipo."},403);
    const rows=await env.DB.prepare("SELECT b.batch_id,b.staff_user_id,u.username,b.payload,b.status,b.applied_revision,b.created_at,b.applied_at FROM staff_operation_batches b JOIN users u ON u.id=b.staff_user_id ORDER BY b.created_at DESC LIMIT 200").all();
    return reply(req,env,{batches:rows.results||[]});
  }

  return reply(req, env, { error: "Ruta no encontrada." }, 404);
}

export default {
  async fetch(req, env) {
    try {
      return await handle(req, env);
    } catch (error) {
      // El detalle queda en los logs del Worker, nunca en la respuesta pública.
      console.error("Flor de Loto API error:", error);
      return reply(req, env, { error: "Error interno del servidor." }, 500);
    }
  }
};
