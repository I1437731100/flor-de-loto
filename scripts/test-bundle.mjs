import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

const root = path.resolve("www");
const names = await fs.readdir(root);
const html = names.filter(name => name.endsWith(".html"));
assert.ok(html.length >= 15, `Se esperaban al menos 15 páginas runtime; encontradas: ${html.length}`);
for (const file of ["index.html","direccion.html","app-equipo.html","clientas.html","agenda.html","clientes.html","caja.html","servicios.html","inventario.html","equipo.html","informes.html","operaciones.html","equipo-operaciones.html","equipo-agenda.html","equipo-clientas.html","equipo-inventario.html","app.js","styles.css","sw.js","manifest.webmanifest","manifest-clientas.webmanifest","manifest-direccion.webmanifest","manifest-equipo.webmanifest","assets/fl-icon.svg"])
  await fs.access(path.join(root, file));
const sw = await fs.readFile(path.join(root, "sw.js"), "utf8");
const match = sw.match(/const CORE\s*=\s*(\[[\s\S]*?\]);/);
assert.ok(match, "Service Worker debe declarar CORE");
const core = [...match[1].matchAll(/["']([^"']+)["']/g)].map(x => x[1]);
for (const resource of core) if (resource !== "./") await fs.access(path.join(root, resource.replace(/^\.\//, "")));
console.log(`Bundle smoke test OK: ${html.length} páginas y ${core.length} recursos precargables.`);
