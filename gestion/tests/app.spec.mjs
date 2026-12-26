import {test,expect} from "@playwright/test";
async function loadDemo(page){await Promise.all([page.waitForNavigation({waitUntil:"load"}),page.getByRole("button",{name:"Cargar mes de demostración"}).click()]);}
test("Dirección exige sesión antes de mostrar los módulos privados",async({page})=>{
 await page.goto("/gestion/");
 await expect(page.getByRole("heading",{name:"Inicio"})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Acceso privado de Dirección"})).toBeVisible();
 await expect(page.getByRole("link",{name:"Caja"})).toHaveCount(0);
 await loadDemo(page);
 for(const label of ["Citas","Clientas","Caja","Servicios","Inventario","Equipo","Informes"])await expect(page.getByRole("link",{name:new RegExp(label)}).first()).toBeVisible();
});
test("la demo carga y los registros sobreviven al modo offline",async({page,context})=>{
 await page.goto("/gestion/");await loadDemo(page);
 await expect(page.getByText(/Modo de prueba/)).toBeVisible();
 await page.evaluate(()=>navigator.serviceWorker.ready);
 await page.goto("/gestion/clientes.html");await expect(page.getByText("Ana Pérez")).toBeVisible();
 await context.setOffline(true);await page.reload();await expect(page.getByText("Ana Pérez")).toBeVisible();
});
test("permite registrar un cobro local sin Internet",async({page,context})=>{
 await page.goto("/gestion/");await loadDemo(page);await page.goto("/gestion/caja.html");await context.setOffline(true);
 await page.locator('select[name="type"]').selectOption("income");await page.locator('input[name="amount"]').fill("975");await page.locator('input[name="note"]').fill("Simulación offline");
 await page.getByRole("button",{name:"Guardar movimiento"}).click();await expect(page.getByText("Simulación offline")).toBeVisible();await page.reload();await expect(page.getByText("Simulación offline")).toBeVisible();
});
test("separa las monedas en informes",async({page})=>{
 await page.goto("/gestion/");await loadDemo(page);await page.goto("/gestion/informes.html");
 await expect(page.getByRole("cell",{name:"CUP",exact:true})).toBeVisible();await expect(page.getByRole("cell",{name:"USD",exact:true})).toBeVisible();
});
test("clientas acceden al flujo público y VIP sin módulos administrativos",async({page})=>{
 await page.goto("/gestion/clientas.html");
 await expect(page.getByRole("heading",{name:"Mi Flor de Loto VIP"})).toBeVisible();
 await expect(page.getByRole("button",{name:"Solicitar cuenta VIP"})).toBeVisible();
 await expect(page.getByRole("link",{name:"Caja"})).toHaveCount(0);
});
test("las tres entradas por perfil están separadas",async({page})=>{
 await page.goto("/gestion/clientas.html");
 await expect(page.getByRole("heading",{name:"Mi Flor de Loto",exact:true})).toBeVisible();
 await expect(page.getByRole("link",{name:"Web pública"})).toBeVisible();
 await expect(page.getByRole("link",{name:"Caja"})).toHaveCount(0);
 await page.goto("/gestion/app-equipo.html");
 await expect(page.getByRole("heading",{name:"Área de trabajo"})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Acceso del equipo"})).toBeVisible();
 await expect(page.getByRole("link",{name:"Caja"})).toHaveCount(0);
 await page.goto("/gestion/direccion.html");
 await expect(page.getByRole("heading",{name:"Inicio"})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Acceso privado de Dirección"})).toBeVisible();
 await expect(page.getByRole("link",{name:"Caja"})).toHaveCount(0);
});
test("FL Equipo registra y cierra un servicio sin conexión",async({page,context})=>{
 await page.addInitScript(async()=>{
  if(sessionStorage.getItem("fl-test-seeded"))return;
  sessionStorage.setItem("fl-test-seeded","1");
  sessionStorage.setItem("fl_gestion_session",JSON.stringify({token:"qa-offline-token",user:{id:91,username:"qa-staff",access_level:1,role:"staff",must_change_password:false},expires_at:"2099-01-01 00:00:00"}));
  await new Promise((resolve,reject)=>{
   const req=indexedDB.open("flor-de-loto-equipo-v1",1);
   req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains("workspace"))req.result.createObjectStore("workspace")};
   req.onerror=()=>reject(req.error);
   req.onsuccess=()=>{
    const db=req.result,tx=db.transaction("workspace","readwrite");
    tx.objectStore("workspace").put({schema:1,clients:[{id:"c1",name:"Clienta QA",phone:"+53500000001"}],appointments:[],transactions:[],services:[{id:"s1",name:"Servicio QA",price:120,currency:"CUP",minutes:30,active:true}],inventory:[{id:"i1",name:"Producto QA",unit:"unidad",stock:5,minimum:1}],inventoryMovements:[],staff:[],audit:[],workOrders:[],vipRequests:[],bookingQueue:[],pendingStaffOperations:[],staffRevision:0,demo:false},"state");
    tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error);
   };
  });
 });
 await page.goto("/gestion/equipo-operaciones.html");
 await expect(page.getByRole("heading",{name:"Operaciones"})).toBeVisible();
 await page.evaluate(()=>navigator.serviceWorker.ready);
 await page.reload();
 await context.setOffline(true);
 await page.locator('select[name="client"]').selectOption("c1");
 await page.locator('select[name="service"]').selectOption("s1");
 await page.locator('input[name="start"]').fill("09:00");
 await page.getByRole("button",{name:"Guardar inicio"}).click();
 await expect(page.getByRole("cell",{name:"En curso",exact:true})).toBeVisible();
 await expect(page.locator('select[name="workOrder"] option')).toHaveCount(2);
 await page.locator('select[name="workOrder"]').selectOption({index:1});
 await page.locator('select[name="item"]').selectOption("i1");
 await page.locator('input[name="quantity"]').fill("1");
 await page.getByRole("button",{name:"Finalizar y guardar consumo"}).click();
 await expect(page.getByText("Finalizado")).toBeVisible();
 const saved=await page.evaluate(async()=>await new Promise((resolve,reject)=>{
  const req=indexedDB.open("flor-de-loto-equipo-v1",1);req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction("workspace","readonly"),get=tx.objectStore("workspace").get("state");get.onsuccess=()=>{db.close();resolve(get.result)};get.onerror=()=>reject(get.error)};
 }));
 expect(saved.workOrders[0].status).toBe("completed");
 expect(saved.inventory[0].stock).toBe(4);
 expect(saved.pendingStaffOperations.length).toBe(2);
});


test("cada perfil publica su manifiesto PWA y el Service Worker conserva los tres offline",async({page})=>{
 const profiles=[
  ["/gestion/clientas.html","/gestion/manifest-clientas.webmanifest","Mi Flor de Loto · Clientas"],
  ["/gestion/app-equipo.html","/gestion/manifest-equipo.webmanifest","Flor de Loto · Equipo"],
  ["/gestion/direccion.html","/gestion/manifest-direccion.webmanifest","Flor de Loto · Dirección"]
 ];
 for(const [route,manifestUrl,name] of profiles){
  await page.goto(route);
  const href=await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBe(manifestUrl.split("/").pop());
  const manifest=await page.evaluate(async url=>await (await fetch(url)).json(),manifestUrl);
  expect(manifest.name).toBe(name);
  expect(manifest.display).toBe("standalone");
 }
 const sw=await page.request.get("/gestion/sw.js");
 expect(sw.ok()).toBeTruthy();
 const source=await sw.text();
 for(const name of ["manifest-clientas.webmanifest","manifest-equipo.webmanifest","manifest-direccion.webmanifest"])expect(source).toContain(name);
});
