import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "gestion");
const apiBase = process.env.FL_API_BASE || "https://flor-de-loto-api-staging.isnielbh88.workers.dev";
const selected = process.argv.find(x => x.startsWith("--app="))?.split("=")[1] || "all";
if (!["all", "clientas", "gestion"].includes(selected)) throw new Error("Unknown app: " + selected);

async function prepare(name) {
  const appRoot = path.join(root, "mobile", name);
  const www = path.join(appRoot, "www");
  await fs.rm(www, { recursive: true, force: true });
  await fs.mkdir(www, { recursive: true });
  const copy = async (file) => fs.copyFile(path.join(source, file), path.join(www, file));
  await copy("app.js");
  await copy("styles.css");
  await copy("sw.js");
  await fs.cp(path.join(source, "assets"), path.join(www, "assets"), { recursive: true });
  if (name === "clientas") {
    await copy("clientas.html");
    await fs.rename(path.join(www, "clientas.html"), path.join(www, "index.html"));
    await copy("manifest-clientas.webmanifest");
  } else {
    for (const entry of await fs.readdir(source, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith(".html")) await copy(entry.name);
      if (entry.isFile() && entry.name.endsWith(".webmanifest")) await copy(entry.name);
    }
  }
  let html = await fs.readFile(path.join(www, "index.html"), "utf8");
  html = html.replace(/<script\s+src=["']app\.js["']\s+defer><\/script>/i,
    '<script src="capacitor.js"></script><script src="api-config.js"></script><script src="app.js" defer></script>');
  await fs.writeFile(path.join(www, "index.html"), html);
  await fs.writeFile(path.join(www, "api-config.js"), "window.FL_API_BASE = " + JSON.stringify(apiBase) + ";\n");
  if (name === "clientas") {
    const appFile = path.join(www, "app.js");
    let app = await fs.readFile(appFile, "utf8");
    app = app.replaceAll(' target="_blank" rel="noopener"', "");
    await fs.writeFile(appFile, app);
  }
  await fs.mkdir(path.join(appRoot, "assets"), { recursive: true });
  await fs.copyFile(path.join(source, "assets", "fl-icon.svg"), path.join(appRoot, "assets", "logo.svg"));
  console.log("Prepared " + name + " with " + apiBase);
}
if (selected === "all" || selected === "clientas") await prepare("clientas");
if (selected === "all" || selected === "gestion") await prepare("gestion");
