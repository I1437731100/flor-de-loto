import fs from "node:fs/promises";
import path from "node:path";
const root=process.cwd(),out=path.join(root,"www");
const files=["index.html","agenda.html","clientes.html","caja.html","servicios.html","inventario.html","equipo.html","informes.html","app.js","styles.css","sw.js","manifest.webmanifest"];
await fs.rm(out,{recursive:true,force:true});await fs.mkdir(out,{recursive:true});
for(const file of files)await fs.copyFile(path.join(root,file),path.join(out,file));
await fs.cp(path.join(root,"assets"),path.join(out,"assets"),{recursive:true});
console.log("Web bundle FL Gestión preparado: "+files.length+" recursos y assets; sin tests, scripts ni node_modules.");
