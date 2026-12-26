import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const out = path.join(root, "www");
const required = ["app.js", "styles.css", "sw.js", "assets/fl-icon.svg"];
const entries = await fs.readdir(root, { withFileTypes: true });
const runtimeFiles = entries.filter(entry => entry.isFile()).map(entry => entry.name)
  .filter(name => /\.(?:html|js|css|webmanifest)$/i.test(name)).sort();

for (const file of required) await fs.access(path.join(root, file));
for (const file of runtimeFiles.filter(name => name.endsWith(".html"))) {
  const html = await fs.readFile(path.join(root, file), "utf8");
  if (!html.includes('src="app.js"') && !html.includes("src='app.js'"))
    throw new Error(`La página ${file} no carga app.js; revisar antes de empaquetar.`);
}

await fs.rm(out, { recursive: true, force: true });
await fs.mkdir(out, { recursive: true });
for (const file of [...runtimeFiles, "assets/fl-icon.svg"]) {
  const target = path.join(out, file);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.copyFile(path.join(root, file), target);
}

const core = ["./", ...runtimeFiles.filter(name => name.endsWith(".html")).map(name => `./${name}`),
  "./styles.css", "./app.js", "./sw.js",
  ...runtimeFiles.filter(name => name.endsWith(".webmanifest")).map(name => `./${name}`),
  "./assets/fl-icon.svg"];
const sw = await fs.readFile(path.join(out, "sw.js"), "utf8");
const match = sw.match(/const CORE\s*=\s*(\[[\s\S]*?\]);/);
if (!match) throw new Error("No se pudo verificar la lista CORE del Service Worker.");
const declared = [...match[1].matchAll(/["']([^"']+)["']/g)].map(x => x[1]);
const missing = declared.filter(item => item !== "./" && !runtimeFiles.includes(item.replace(/^\.\//, "")) && item !== "./assets/fl-icon.svg");
if (missing.length) throw new Error("El Service Worker precarga recursos ausentes: " + missing.join(", "));
for (const file of core) if (file !== "./") await fs.access(path.join(out, file.replace(/^\.\//, "")));
console.log(`Bundle web listo: ${runtimeFiles.length + 1} archivos runtime, ${core.length} recursos CORE verificados.`);
