import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve("android/app/src/main/res");
const background = "#0b0710";

// One master lotus vector drives both legacy and adaptive launcher assets.
// Keeping identical paths, proportions and gold gradient prevents visual
// differences between Android versions and launcher icon formats.
const artwork = `
  <defs>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
      <stop stop-color="#f7e7bd"/>
      <stop offset=".52" stop-color="#d8b36d"/>
      <stop offset="1" stop-color="#a97836"/>
    </linearGradient>
  </defs>
  <g fill="none" stroke="url(#gold)" stroke-width="17" stroke-linecap="round" stroke-linejoin="round">
    <path d="M256 354C190 302 171 247 197 183c16-39 42-67 59-112 17 45 43 73 59 112 26 64 7 119-59 171Z"/>
    <path d="M256 354c-91-5-151-44-163-99 44-3 93 9 137 38"/>
    <path d="M256 354c91-5 151-44 163-99-44-3-93 9-137 38"/>
    <path d="M93 255c38 63 91 96 163 99 72-3 125-36 163-99"/>
    <path d="M150 390c65 24 147 24 212 0"/>
  </g>
`;

const foregroundSvg = Buffer.from(`
  <svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    ${artwork}
  </svg>
`);

const legacySvg = Buffer.from(`
  <svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <rect width="512" height="512" rx="112" fill="${background}"/>
    ${artwork}
  </svg>
`);

const legacy = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const adaptive = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };

await fs.mkdir(path.join(root, "drawable"), { recursive: true });
await fs.writeFile(
  path.join(root, "drawable", "ic_launcher_background.xml"),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="ic_launcher_background">${background}</color></resources>\n`
);

for (const [density, size] of Object.entries(legacy)) {
  const dir = path.join(root, `mipmap-${density}`);
  await fs.mkdir(dir, { recursive: true });
  const icon = await sharp(legacySvg).resize(size, size).png().toBuffer();
  await fs.writeFile(path.join(dir, "ic_launcher.png"), icon);
  await fs.writeFile(path.join(dir, "ic_launcher_round.png"), icon);
}

for (const [density, size] of Object.entries(adaptive)) {
  const dir = path.join(root, `mipmap-${density}`);
  await fs.mkdir(dir, { recursive: true });
  const foreground = await sharp(foregroundSvg).resize(size, size).png().toBuffer();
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

console.log("Android launcher icons generated from one gold-lotus master vector.");
