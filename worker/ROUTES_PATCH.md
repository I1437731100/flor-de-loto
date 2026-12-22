# Worker API — parche requerido para FL Gestión

Este parche corresponde al Worker flor-de-loto-api compartido el 22-12-2026. No desplegar hasta aplicar y revisar todos los bloques.

## 1. Helper de autorización maestra

Añadir junto a requireSession:

\`\`\`js
async function requireMaster(req, env) {
  const actor = await requireSession(req, env);
  if (!actor || Number(actor.access_level) !== 0 ||
      Number(actor.must_change_password) === 1) return null;
  return actor;
}
\`\`\`

## 2. Editor del catálogo

En GET /management/services, cambiar la condición para aceptar solamente niveles 0 y 3 (maestra y Propietaria), no nivel 2.

Añadir inmediatamente después del GET:

\`\`\`js
if (path === "/management/services" && req.method === "PUT") {
  const actor = await requireSession(req, env);
  if (!actor || ![0, 3].includes(Number(actor.access_level)) ||
      Number(actor.must_change_password) === 1) {
    return reply(req, env, { error: "Solo Propietaria o clave maestra pueden editar servicios." }, 403);
  }
  const body = await readBody(req);
  if (!body) return reply(req, env, { error: "JSON inválido." }, 400);

  const id = Number(body.id);
  const name = String(body.name || "").trim();
  const description = String(body.description || "").trim();
  const duration = Number(body.duration_minutes);
  const priceText = String(body.price ?? "").trim();
  const price = Number(priceText.replace(",", "."));
  const imageUrl = String(body.image_url || "").trim();
  const active = body.active === true || body.active === 1 || body.active === "1" ? 1 : 0;

  if (!Number.isSafeInteger(id) || id <= 0 || !name || name.length > 120 ||
      description.length > 1000 || !Number.isInteger(duration) ||
      duration < 1 || duration > 600 || !priceText ||
      !Number.isFinite(price) || price < 0 ||
      (imageUrl && (!/^https:\/\//i.test(imageUrl) || imageUrl.length > 2000))) {
    return reply(req, env, { error: "Revisa el nombre, descripción, duración, precio e imagen del servicio." }, 400);
  }

  const result = await env.DB.prepare(\`
    UPDATE services
    SET name = ?, description = ?, duration_minutes = ?, price = ?, active = ?
    WHERE id = ?
  \`).bind(name, description, duration, price, active, id).run();

  if (Number(result.meta?.changes || 0) !== 1) {
    return reply(req, env, { error: "No se encontró el servicio solicitado." }, 404);
  }

  // image_url permanece en management_state; no requiere migrar services.
  await env.DB.prepare(\`
    CREATE TABLE IF NOT EXISTS management_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      revision INTEGER NOT NULL DEFAULT 0,
      payload TEXT NOT NULL DEFAULT '{}',
      updated_by INTEGER,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  \`).run();
  await env.DB.prepare(\`
    INSERT OR IGNORE INTO management_state (id, revision, payload, updated_by)
    VALUES (1, 0, '{}', ?)
  \`).bind(actor.id).run();

  const stored = await env.DB.prepare(
    "SELECT payload FROM management_state WHERE id = 1"
  ).first();
  let state = {};
  try { state = JSON.parse(stored?.payload || "{}"); } catch { state = {}; }
  const services = Array.isArray(state.services) ? state.services : [];
  const old = services.find(x => String(x.id) === String(id)) || { id };
  state.services = services.filter(x => String(x.id) !== String(id))
    .concat({ ...old, id, image_url: imageUrl });

  await env.DB.prepare(\`
    UPDATE management_state
    SET payload = ?, revision = revision + 1,
        updated_by = ?, updated_at = datetime('now')
    WHERE id = 1
  \`).bind(JSON.stringify(state), actor.id).run();

  await audit(env, actor.id, "services.update", "Servicio " + id + "; publicación " + active);
  return reply(req, env, {
    ok: true,
    service: { id, name, description, duration_minutes: duration,
      price: String(price), public_price: String(price), image_url: imageUrl, active }
  });
}
\`\`\`

Este endpoint actualiza el registro existente en services, conserva su ID y no rompe la relación de booking_requests. La imagen se conserva como metadato de management_state porque el esquema compartido no acredita que services tenga columna image_url.

## 3. Purga de inventario protegida en el servidor

Añadir antes del 404 final. El inventario de esta versión está en cuatro colecciones del JSON management_state. No borrar tablas SQL ni tocar caja, cobros, gastos, clientas, reservas o contabilidad.

\`\`\`js
if (path === "/management/inventory/purge" && req.method === "POST") {
  const actor = await requireSession(req, env);
  if (!actor || Number(actor.access_level) !== 0 ||
      Number(actor.must_change_password) === 1) {
    return reply(req, env, { error: "La purga requiere una sesión de clave maestra válida." }, 403);
  }
  const body = await readBody(req);
  const expected = Number(body?.revision);
  if (!Number.isInteger(expected) || expected < 0) {
    return reply(req, env, { error: "Revisión de datos no válida." }, 400);
  }

  const row = await env.DB.prepare(
    "SELECT revision, payload FROM management_state WHERE id = 1"
  ).first();
  if (!row) return reply(req, env, { error: "No existe un estado de gestión inicializado." }, 404);
  if (Number(row.revision) !== expected) {
    return reply(req, env, { error: "Los datos cambiaron desde otra sesión. Recarga antes de purgar." }, 409);
  }

  let state = {};
  try { state = JSON.parse(row.payload || "{}"); } catch {
    return reply(req, env, { error: "El estado de gestión no se puede interpretar; no se modificó nada." }, 500);
  }
  const removed = {
    items: Array.isArray(state.items) ? state.items.length : 0,
    purchases: Array.isArray(state.purchases) ? state.purchases.length : 0,
    moves: Array.isArray(state.moves) ? state.moves.length : 0,
    recipes: Array.isArray(state.recipes) ? state.recipes.length : 0
  };
  state.items = [];
  state.purchases = [];
  state.moves = [];
  state.recipes = [];

  const saved = await env.DB.prepare(\`
    UPDATE management_state
    SET payload = ?, revision = revision + 1,
        updated_by = ?, updated_at = datetime('now')
    WHERE id = 1 AND revision = ?
  \`).bind(JSON.stringify(state), actor.id, expected).run();
  if (Number(saved.meta?.changes || 0) !== 1) {
    return reply(req, env, { error: "Conflicto de revisión; no se confirmó la purga." }, 409);
  }
  await audit(env, actor.id, "inventory.test_data_purged", JSON.stringify(removed));
  return reply(req, env, {
    ok: true, revision: expected + 1, state, removed,
    message: "Se eliminaron únicamente los registros de inventario."
  });
}
\`\`\`

## 4. Revisiones de seguridad pendientes

- Los endpoints /users y /users/:id (GET, POST, PUT, reset-password, activate y deactivate) aceptan nivel 3 en varios bloques. Si Equipo/Administración es exclusivo de clave maestra, cambiar esos controles para exigir nivel 0.
- GET/PUT /management/state actualmente entrega el objeto completo a niveles 0, 2 y 3. El menú oculto no protege esos datos. Antes de cerrar seguridad, separar la vista operativa del nivel 2 (solo items, purchases, moves, tasks y recipes) y reservar el estado completo para niveles 0 y 3. El nivel 1 actualmente no tiene acceso a este endpoint.
- No retirar OWNER_BOOTSTRAP_KEY hasta verificar el acceso maestro; una vez inicializado, retirarlo de Secrets.
- No desplegar fragmentos incompletos. Probar login por nivel, lectura/escritura de catálogo, reserva con ID existente, rechazo de purga para Propietaria/Personal y purga solo con sesión maestra.
