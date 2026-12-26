import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve("android/app/src/main/res");
const source = path.resolve("assets/fl-lotus-official.svg");
const background = "#ffffff";
const svg = await fs.readFile(source);

// The official supplied lotus artwork is the single source of truth.
// No hand-redrawn or simplified paths are permitted in this generator.
const legacy = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const adaptive = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };

await fs.mkdir(path.join(root, "drawable"), { recursive: true });
await fs.writeFile(
  path.join(root, "drawable", "ic_launcher_background.xml"),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="ic_launcher_background">#ffffff</color></resources>\n`
);

// Legacy launcher icon: white square, complete original artwork, no cropping.
for (const [density, size] of Object.entries(legacy)) {
  const dir = path.join(root, `mipmap-${density}`);
  await fs.mkdir(dir, { recursive: true });
  const artwork = await sharp(svg)
    .resize({ width: Math.round(size * 0.86), height: Math.round(size * 0.86), fit: "contain" })
    .png().toBuffer();
  const icon = await sharp({
    create: { width: size, height: size, channels: 4, background }
  }).composite([{ input: artwork, gravity: "centre" }]).png().toBuffer();
  await fs.writeFile(path.join(dir, "ic_launcher.png"), icon);
  await fs.writeFile(path.join(dir, "ic_launcher_round.png"), icon);
}

// Adaptive foreground: transparent canvas and the full artwork inside the
// central safe area, allowing Android/OEM masks without cutting petals/sparkles.
for (const [density, size] of Object.entries(adaptive)) {
  const dir = path.join(root, `mipmap-${density}`);
  await fs.mkdir(dir, { recursive: true });
  const artwork = await sharp(svg)
    .resize({ width: Math.round(size * 0.62), height: Math.round(size * 0.62), fit: "contain" })
    .png().toBuffer();
  const foreground = await sharp({
    create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
  }).composite([{ input: artwork, gravity: "centre" }]).png().toBuffer();
  await fs.writeFile(path.join(dir, "ic_launcher_foreground.png"), foreground);
}

const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
const adaptiveDir = path.join(root, "mipmap-anydpi-v26");
await fs.mkdir(adaptiveDir, { recursive: true });
await fs.writeFile(path.join(adaptiveDir, "ic_launcher.xml"), adaptiveXml);
await fs.writeFile(path.join(adaptiveDir, "ic_launcher_round.xml"), adaptiveXml);

console.log("Android launcher icons generated from assets/fl-lotus-official.svg (legacy + adaptive, all densities).");
