import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
const source=await fs.readFile(new URL("../assets/fl-icon.svg",import.meta.url));
const root=process.argv[2]||"android/app/src/main/res";
const sizes={ "mipmap-mdpi":48,"mipmap-hdpi":72,"mipmap-xhdpi":96,"mipmap-xxhdpi":144,"mipmap-xxxhdpi":192 };
for(const [folder,size] of Object.entries(sizes)){
 const dir=path.join(root,folder);await fs.mkdir(dir,{recursive:true});
 await sharp(source).resize(size,size).png().toFile(path.join(dir,"ic_launcher.png"));
 await sharp(source).resize(size,size).png().toFile(path.join(dir,"ic_launcher_round.png"));
}
const adaptiveDir=path.join(root,"mipmap-anydpi-v26");
const drawableDir=path.join(root,"drawable");
const valuesDir=path.join(root,"values");
await Promise.all([fs.mkdir(adaptiveDir,{recursive:true}),fs.mkdir(drawableDir,{recursive:true}),fs.mkdir(valuesDir,{recursive:true})]);
const adaptive=(name)=>`<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@color/fl_icon_background"/>
  <foreground android:drawable="@drawable/ic_launcher_foreground"/>
</adaptive-icon>`;
await fs.writeFile(path.join(adaptiveDir,"ic_launcher.xml"),adaptive("ic_launcher"));
await fs.writeFile(path.join(adaptiveDir,"ic_launcher_round.xml"),adaptive("ic_launcher_round"));
const foreground=`<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
  <path android:fillColor="#D4AF6A" android:pathData="M54,78 C36,66 28,52 36,40 C42,31 49,26 54,12 C59,26 66,31 72,40 C80,52 72,66 54,78 Z"/>
  <path android:fillColor="#E7C98D" android:pathData="M54,78 C30,75 18,62 20,50 C22,39 33,33 54,30 C44,46 44,62 54,78 Z"/>
  <path android:fillColor="#B88942" android:pathData="M54,78 C78,75 90,62 88,50 C86,39 75,33 54,30 C64,46 64,62 54,78 Z"/>
  <path android:fillColor="#D4AF6A" android:pathData="M35,81 C45,85 63,85 73,81 L70,87 C60,91 48,91 38,87 Z"/>
  <path android:fillColor="#D4AF6A" android:pathData="M52,78 L56,78 L56,96 L52,96 Z"/>
</vector>`;
await fs.writeFile(path.join(drawableDir,"ic_launcher_foreground.xml"),foreground);
const colors=`<?xml version="1.0" encoding="utf-8"?>
<resources><color name="fl_icon_background">#100A16</color></resources>`;
await fs.writeFile(path.join(valuesDir,"fl_icon_colors.xml"),colors);
console.log("Iconos adaptativos y PNG de Flor de Loto generados en "+root);
