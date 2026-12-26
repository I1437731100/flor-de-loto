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

test("el acceso maestro es discreto y la clave nunca queda guardada",async({page})=>{
 await page.addInitScript(()=>{window.FL_API_BASE="https://flor-de-loto-api-staging.isnielbh88.workers.dev"});
 let verifyCalls=0,createBody=null;
 await page.route("https://flor-de-loto-api-staging.isnielbh88.workers.dev/**",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname==="/owner/verify"){verifyCalls++;const body=req.postDataJSON();if(body.master_key!=="clave-qa-segura")return route.fulfill({status:401,contentType:"application/json",body:JSON.stringify({error_code:"MASTER_KEY_INVALID",error:"La clave maestra no coincide con la configurada en este entorno."})});return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({access_token:"master-session-qa",expires_at:"2099-01-01 00:00:00",user:{id:1,username:"owner-master",role:"master"}})})}
  if(url.pathname==="/owner/me")return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({user:{id:1,username:"owner-master",role:"master"},expires_at:"2099-01-01 00:00:00"})});
  if(url.pathname==="/users"&&req.method()==="GET")return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({users:[]})});
  if(url.pathname==="/users"&&req.method()==="POST"){createBody=req.postDataJSON();return route.fulfill({status:201,contentType:"application/json",body:JSON.stringify({ok:true,user:{username:createBody.username,access_level:3},temporary_password:"temporal-qa-987654",message:"Contraseña de un solo uso."})})}
  if(url.pathname==="/auth/logout")return route.fulfill({status:200,contentType:"application/json",body:'{"ok":true}'});
  return route.fulfill({status:404,contentType:"application/json",body:'{"error":"not found"}'});
 });
 await page.goto("/gestion/");
 const trigger=page.getByRole("button",{name:"Configuración inicial"});
 await expect(trigger).toBeVisible();await expect(trigger).toHaveCSS("font-size","11.52px");
 await expect(page.locator("#master-key-dialog")).not.toBeVisible();
 await trigger.click();await expect(page.getByRole("heading",{name:"Inicialización protegida"})).toBeVisible();
 await page.locator("#master-key-input").fill("clave-incorrecta");await page.getByRole("button",{name:"Verificar clave"}).click();
 await expect(page.locator("#master-login-result")).toContainText("PRUEBAS (STAGING)");
 await expect(page.locator("#master-key-input")).toHaveValue("");
 await page.locator("#master-key-input").fill("clave-qa-segura");await page.getByRole("button",{name:"Verificar clave"}).click();
 await expect(page.getByRole("heading",{name:"Inicialización protegida"})).toBeVisible();
 await expect(page.getByLabel("Usuario de la propietaria")).toBeVisible();
 await page.locator("#master-owner-username").fill("propietaria-qa");await page.locator("#master-owner-email").fill("qa@example.test");
 await page.getByRole("button",{name:"Crear cuenta de propietaria"}).click();
 await expect(page.locator("#master-temporary-password")).toHaveValue("temporal-qa-987654");
 expect(createBody.access_level).toBe(3);expect(createBody.username).toBe("propietaria-qa");
 const stored=await page.evaluate(()=>sessionStorage.getItem("fl_gestion_session"));
 expect(stored).toContain("master-session-qa");expect(stored).not.toContain("clave-qa-segura");
 expect(verifyCalls).toBe(2);
});
test("el acceso maestro no permite duplicar la cuenta de propietaria",async({page})=>{
 await page.addInitScript(()=>{window.FL_API_BASE="https://api.test";sessionStorage.setItem("fl_gestion_session",JSON.stringify({token:"master-existing",master:true,user:{username:"owner-master",role:"master"},expires_at:"2099-01-01 00:00:00"}))});
 await page.route("https://api.test/**",async route=>{
  const url=new URL(route.request().url());
  if(url.pathname==="/owner/me")return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({user:{username:"owner-master",role:"master"},expires_at:"2099-01-01 00:00:00"})});
  if(url.pathname==="/users")return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({users:[{username:"propietaria-real",access_level:3}]})});
  if(url.pathname==="/auth/logout")return route.fulfill({status:200,contentType:"application/json",body:'{"ok":true}'});
  return route.fulfill({status:404,contentType:"application/json",body:'{"error":"not found"}'});
 });
 await page.goto("/gestion/");
 await expect(page.getByText(/La cuenta de propietaria ya está creada/)).toBeVisible();
 await expect(page.getByRole("button",{name:"Crear cuenta de propietaria"})).toHaveCount(0);
});

test("la inicialización muestra conflicto si otra sesión creó antes la propietaria",async({page})=>{
 await page.addInitScript(()=>{window.FL_API_BASE="https://api.test";sessionStorage.setItem("fl_gestion_session",JSON.stringify({token:"master-race",master:true,user:{username:"owner-master",role:"master"},expires_at:"2099-01-01 00:00:00"}))});
 await page.route("https://api.test/**",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname==="/owner/me")return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({user:{username:"owner-master",role:"master"},expires_at:"2099-01-01 00:00:00"})});
  if(url.pathname==="/users"&&req.method()==="GET")return route.fulfill({status:200,contentType:"application/json",body:'{"users":[]}'});
  if(url.pathname==="/users"&&req.method()==="POST")return route.fulfill({status:409,contentType:"application/json",body:JSON.stringify({error:"Ya existe una cuenta de propietaria. No se puede crear otra desde la inicialización."})});
  return route.fulfill({status:404,contentType:"application/json",body:'{"error":"not found"}'});
 });
 await page.goto("/gestion/");
 await page.locator("#master-owner-username").fill("propietaria-qa");
 await page.getByRole("button",{name:"Crear cuenta de propietaria"}).click();
 await expect(page.locator("#master-owner-result")).toContainText("Ya existe una cuenta de propietaria");
 await expect(page.locator("#master-temporary-password")).toHaveCount(0);
});

test("el pie integra la referencia de Portela Digital Solutions y enlaza la página pública del proyecto",async({page})=>{
 await page.addInitScript(()=>{window.FL_API_BASE="https://api.test"});
 await page.goto("/gestion/");
 await expect(page.locator("footer.footer")).toContainText("Portela Digital Solutions");
 await expect(page.locator("footer.footer .footer-credit a")).toHaveAttribute("href","https://flor-de-loto-d0q.pages.dev/");
});
