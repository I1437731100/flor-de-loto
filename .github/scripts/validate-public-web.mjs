import { readFileSync } from "node:fs";
import { Script } from "node:vm";

const html = readFileSync("index.html", "utf8");
const robots = readFileSync("robots.txt", "utf8");
const sitemap = readFileSync("sitemap.xml", "utf8");

let passed = 0;
function check(condition, message) {
  if (!condition) throw new Error(`FAIL: ${message}`);
  passed += 1;
  console.log(`PASS: ${message}`);
}

// Compile every inline classic JavaScript block without executing browser code.
const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
check(inlineScripts.length > 0, "inline JavaScript blocks are present");
let compiled = 0;
for (let i = 0; i < inlineScripts.length; i += 1) {
  const attributes = inlineScripts[i][1];
  const body = inlineScripts[i][2];
  if (/\bsrc\s*=/i.test(attributes)) continue;
  const type = attributes.match(/\btype\s*=\s*["']?([^"'\s>]+)/i)?.[1]?.toLowerCase();
  if (type && !["text/javascript", "application/javascript"].includes(type)) continue;
  new Script(body, { filename: `index.html:inline-script-${i + 1}` });
  compiled += 1;
}
check(compiled >= 2, `${compiled} inline JavaScript blocks compile`);

// Public API routing: production host only; previews and unknown hosts stay on staging.
check(html.includes("const FL_PUBLIC_PRODUCTION_HOST = 'flor-de-loto-d0q.pages.dev'"), "production Pages hostname is explicit");
check(html.includes("window.location.hostname.toLowerCase() === FL_PUBLIC_PRODUCTION_HOST"), "API selection uses an exact hostname comparison");
check(html.includes("https://flor-de-loto-api.isnielbh88.workers.dev"), "production API endpoint is configured");
check(html.includes("https://flor-de-loto-api-staging.isnielbh88.workers.dev"), "staging API endpoint is configured");

// Booking trust and consent safeguards.
const privacyIndex = html.indexOf('id="booking-privacy-notice"');
const consentIndex = html.indexOf('id="consentimiento"');
check(privacyIndex >= 0 && consentIndex > privacyIndex, "privacy notice appears before the consent control");
check(/<input[^>]*id="consentimiento"[^>]*required/i.test(html), "booking consent is required");
check(html.includes("La fecha solicitada no confirma una cita."), "booking copy distinguishes request from confirmation");

// Mobile navigation accessibility hooks.
check(/<button[^>]*id="nav-toggle"[^>]*type="button"[^>]*aria-controls="nav-links"[^>]*aria-expanded="false"/i.test(html), "mobile menu button exposes type, controls and expanded state");
check(html.includes("event.key === 'Escape'") && html.includes("navToggle.focus()"), "mobile menu supports Escape and focus restoration");

// Search metadata and crawler files.
check(html.includes('<link rel="canonical" href="https://flor-de-loto-d0q.pages.dev/">'), "canonical URL targets the production Pages hostname");
check(html.includes('<meta name="description"'), "meta description is present");
check(robots.includes("Sitemap: https://flor-de-loto-d0q.pages.dev/sitemap.xml"), "robots.txt points to the production sitemap");
check(sitemap.includes("<loc>https://flor-de-loto-d0q.pages.dev/</loc>"), "sitemap contains the production canonical URL");

// Keep the embedded management document intact while serving public assets externally.
const adminDocStart = html.indexOf('const FL_ADMIN_DOC="');
const publicMarkup = adminDocStart >= 0 ? html.slice(0, adminDocStart) : html;
const heroAsset = readFileSync("assets/fl-public-hero.webp");
const logoAsset = readFileSync("assets/fl-brand-logo.webp");
check(adminDocStart >= 0, "embedded FL Gestión document remains present");
check(publicMarkup.includes("assets/fl-public-hero.webp"), "public hero image uses the external WebP asset");
check(publicMarkup.includes("assets/fl-brand-logo.webp"), "public brand logos reuse the external WebP asset");
check(!publicMarkup.includes("data:image/webp;base64,"), "public markup no longer embeds duplicate WebP base64 images");
check(heroAsset.length > 1000 && logoAsset.length > 1000, "both external WebP assets exist and contain binary data");
const imageTags = [...html.matchAll(/<img\\b[^>]*>/gi)];
check(imageTags.length > 0 && imageTags.every(match => /\\balt\\s*=/.test(match[0])), "all image elements provide alt attributes");

console.log(`\nPublic Web FL validation passed: ${passed} checks; ${compiled} inline scripts compiled.`);
