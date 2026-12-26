import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve("android/app/src/main/res");
const source = path.resolve("assets/fl-lotus-android-source.png");
const original = await fs.readFile(source);

// The 1024px user-approved artwork is the only source of truth.
// Preserve its colors, lotus silhouette, gradient and three sparkles.
// A controlled 1.16x center zoom removes excessive white margin while
// keeping the complete artwork inside the adaptive-icon safe area.
async function renderLauncherIcon(size) {
  const zoomedSize = Math.round(size * 1.16);
  const offset = Math.floor((zoomedSize - size) / 2);
  const zoomed = await sharp(original)
    .resize(zoomedSize, zoomedSize, { fit: "contain", background: "#ffffff" })
    .png()
    .toBuffer();

  return sharp(zoomed)
    .extract({ left: offset, top: offset, width: size, height: size })
    .png()
    .toBuffer();
}

const legacy = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const adaptive = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };

await fs.mkdir(path.join(root, "drawable"), { recursive: true });
await fs.writeFile(
  path.join(root, "drawable", "ic_launcher_background.xml"),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="ic_launcher_background">#ffffff</color></resources>\n`
);

for (const [density, size] of Object.entries(legacy)) {
  const dir = path.join(root, `mipmap-${density}`);
  await fs.mkdir(dir, { recursive: true });
  const icon = await renderLauncherIcon(size);
  await fs.writeFile(path.join(dir, "ic_launcher.png"), icon);
  await fs.writeFile(path.join(dir, "ic_launcher_round.png"), icon);
}

for (const [density, size] of Object.entries(adaptive)) {
  const dir = path.join(root, `mipmap-${density}`);
  await fs.mkdir(dir, { recursive: true });
  const foreground = await renderLauncherIcon(size);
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

console.log("Launcher icons generated from the 1024px approved FL lotus artwork; 1.16x safe-area zoom applied.");
