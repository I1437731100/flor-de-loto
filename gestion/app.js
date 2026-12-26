
(function(){
"use strict";
const IS_NATIVE=!!(window.Capacitor&&typeof window.Capacitor.isNativePlatform==="function"&&window.Capacitor.isNativePlatform());
const API_BASE=window.FL_API_BASE||(IS_NATIVE?"https://flor-de-loto-api-staging.isnielbh88.workers.dev":location.origin==="https://flor-de-loto-d0q.pages.dev"?"https://flor-de-loto-api.isnielbh88.workers.dev":location.origin==="https://release-fl-gestion-offline-2.flor-de-loto-d0q.pages.dev"?"https://flor-de-loto-api-staging.isnielbh88.workers.dev":"");
const API_ENVIRONMENT=API_BASE.includes("api-staging")?"PRUEBAS (STAGING)":API_BASE.includes("api.isnielbh88.workers.dev")?"PRODUCCIÓN":"NO CONFIGURADO";
const DB_NAME="flor-de-loto-gestion-v1", DB_VERSION=1, STORE="workspace";
const EMPTY=()=>({schema:1,clients:[],appointments:[],transactions:[],services:[
{id:"srv-pestanas",name:"Extensiones de pestañas",category:"Pestañas",price:0,currency:"CUP",minutes:90,active:true},
{id:"srv-limpieza",name:"Limpieza facial profunda",category:"Facial",price:0,currency:"CUP",minutes:60,active:true},
{id:"srv-masaje",name:"Masaje corporal",category:"Bienestar",price:0,currency:"CUP",minutes:60,active:true},
{id:"srv-podologia",name:"Podología",category:"Podología",price:0,currency:"CUP",minutes:45,active:true},
{id:"srv-laser",name:"Depilación láser",category:"Depilación",price:0,currency:"CUP",minutes:30,active:true}
],inventory:[],inventoryMovements:[],staff:[],audit:[],workOrders:[],vipRequests:[],bookingQueue:[],pendingStaffOperations:[],staffRevision:0,publicServices:[],demo:false});
const $=s=>document.querySelector(s), esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const id=()=>crypto.randomUUID?crypto.randomUUID():"fl-"+Date.now()+"-"+Math.random().toString(36).slice(2);
const today=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
const money=(v,c)=>Number(v||0).toLocaleString("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2})+" "+(c||"CUP");
let db,state,meta={baseRevision:null,baseSnapshot:null,pending:false},session=null;
const page=document.body.dataset.page||"home";
const role=document.body.dataset.role||new URLSearchParams(location.search).get("role")||"owner";
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(role==="staff"?"flor-de-loto-equipo-v1":role==="client"?"flor-de-loto-clientas-v1":DB_NAME,DB_VERSION);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains(STORE))d.createObjectStore(STORE)};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function getRecord(key){return new Promise((resolve,reject)=>{const t=db.transaction(STORE,"readonly"),r=t.objectStore(STORE).get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function putRecord(key,value){return new Promise((resolve,reject)=>{const t=db.transaction(STORE,"readwrite");t.objectStore(STORE).put(value,key);t.oncomplete=resolve;t.onerror=()=>reject(t.error)})}
function deleteRecord(key){return new Promise((resolve,reject)=>{const t=db.transaction(STORE,"readwrite");t.objectStore(STORE).delete(key);t.oncomplete=resolve;t.onerror=()=>reject(t.error)})}
async function persist(){if(role==="staff"||role==="client"){await putRecord("state",state);updateStatus();return}meta.pending=true;await putRecord("state",state);await putRecord("sync",meta);updateStatus()}
function audit(action,detail){state.audit.unshift({id:id(),at:new Date().toISOString(),action,detail,user:"Dispositivo local"});if(state.audit.length>1500)state.audit.length=1500}
function updateStatus(){const e=$("#connection-status");if(!e)return;const online=navigator.onLine,pending=role==="staff"?(state.pendingStaffOperations||[]).length>0:meta.pending;e.textContent=online?(pending?"Pendiente de sincronizar":"Con conexión"):"Sin Internet · Guardado en este dispositivo";e.className="status"+(online&&!pending?"":" offline");const s=$("#sync-note");if(s)s.textContent=pending?"Hay operaciones guardadas en este dispositivo que todavía no están confirmadas por el servidor.":"El almacenamiento local está activo."}
function nav(){
const homeFile=role==="staff"?"app-equipo.html":role==="client"?"clientas.html":"direccion.html";
const staffLinks=[[homeFile,"⌂","Inicio","home"],["equipo-operaciones.html","✦","Operaciones","operations"],["equipo-agenda.html","▦","Agenda","agenda"],["equipo-clientas.html","♙","Clientas","clients"],["equipo-inventario.html","▤","Inventario","inventory"]];
const ownerLinks=[[homeFile,"⌂","Inicio","home"],["agenda.html","▦","Citas","agenda"],["clientes.html","♙","Clientas","clients"],["caja.html","＄","Caja","cash"],["servicios.html","✧","Servicios","services"],["inventario.html","▤","Inventario","inventory"],["equipo.html","♧","Equipo","team"],["informes.html","▥","Informes","reports"]];
const links=role==="staff"?staffLinks:role==="client"?[]:(session?.master?false:(session?.token||state.demo))?ownerLinks:[];
return links.filter(x=>!(role==="owner"&&Number(session?.user?.access_level)===2&&x[3]==="team")).map(x=>'<a class="navlink '+(x[3]===page?"active":"")+'" href="'+x[0]+'"><span class="ico">'+x[1]+'</span>'+x[2]+'</a>').join("");
}
function shell(title,subtitle,body){const homeFile=role==="staff"?"app-equipo.html":role==="client"?"clientas.html":"direccion.html";const publicButton=role==="client"?' <a class="btn" href="https://flor-de-loto-d0q.pages.dev/" target="_blank" rel="noopener">Web pública</a>':"";const syncButton=role==="client"||session?.master?"":'<button class="btn ghost" id="sync-button" type="button">↻ Sincronizar</button>';document.title=title+" · FL Gestión";$("#app").innerHTML='<header class="topbar"><a class="brand" href="'+homeFile+(role==="staff"?"?role=staff":"")+'"><img src="assets/fl-icon.svg" alt=""><span><strong>Flor de Loto</strong><small>GESTIÓN · SALÓN DE BELLEZA</small></span></a><div class="top-actions"><span id="connection-status" class="status"></span>'+syncButton+publicButton+'</div></header><nav class="mobile-nav">'+nav()+'</nav><div class="layout"><aside class="sidebar">'+nav()+'</aside><main><div class="page-head"><div><span class="eyebrow">Flor de Loto · Gestión sencilla</span><h1>'+title+'</h1><p>'+subtitle+'</p></div></div><div class="syncbar"><span id="sync-note"></span><span>Datos locales guardados en este dispositivo</span></div><div class="notice">VERSIÓN DE VALIDACIÓN · No introducir datos personales reales ni utilizar como caja oficial. La autorización por módulo y la sincronización multi-dispositivo deben completarse y probarse antes de producción.</div>'+body+'</main></div><footer class="footer">Flor de Loto · Herramienta interna. Los datos de demostración están separados de los registros reales.<span class="footer-credit">Desarrollo digital · <span class="footer-brand">Portela Digital Solutions</span> · <a href="https://flor-de-loto-d0q.pages.dev/" target="_blank" rel="noopener noreferrer" aria-label="Ver la página pública del proyecto Flor de Loto">Ver proyecto</a></span></footer>'}
function table(headers,rows){if(!rows.length)return '<div class="empty">Todavía no hay registros.</div>';return '<div class="table-wrap"><table><thead><tr>'+headers.map(x=>"<th>"+x+"</th>").join("")+'</tr></thead><tbody>'+rows.join("")+'</tbody></table></div>'}
function moduleLinks(){return '<div class="module-grid"><a class="module" href="agenda.html"><span class="big">▦</span><span><b>Citas</b><small>Agenda y reservas</small></span></a><a class="module" href="clientes.html"><span class="big">♙</span><span><b>Clientas</b><small>Fichas e historial</small></span></a><a class="module" href="caja.html"><span class="big">＄</span><span><b>Caja</b><small>Cobros y gastos</small></span></a><a class="module" href="servicios.html"><span class="big">✧</span><span><b>Servicios</b><small>Catálogo y precios</small></span></a><a class="module" href="inventario.html"><span class="big">▤</span><span><b>Inventario</b><small>Existencias</small></span></a><a class="module" href="equipo.html"><span class="big">♧</span><span><b>Equipo</b><small>Trabajadores y roles</small></span></a><a class="module" href="informes.html"><span class="big">▥</span><span><b>Informes</b><small>Resumen y auditoría</small></span></a></div>'}
function home(){
if(role==="client"){clientHome();return}
if(role==="staff"){staffHome();return}
const masterSession=!!session?.master;
const authenticated=!!session?.token&&!session.user?.must_change_password&&!masterSession;
const allowDemo=location.hostname==="127.0.0.1"||location.hostname==="localhost"||API_BASE.includes("api-staging");
const income=state.transactions.filter(x=>x.type==="income"&&x.date===today()).reduce((a,x)=>a+Number(x.amount),0);
const expenses=state.transactions.filter(x=>x.type==="expense"&&x.date===today()).reduce((a,x)=>a+Number(x.amount),0);
const appointments=state.appointments.filter(x=>x.date===today()).length;
const demoNote=state.demo?'<div class="notice">Modo de prueba: los datos ficticios permanecen aislados y no se envían al servidor.</div>':"";
const loginPanel=masterSession?'<section class="card master-setup-card" style="margin-top:15px"><h2>Inicialización protegida</h2><p class="muted">Acceso técnico validado. Desde aquí se crea la primera cuenta de propietaria; no habilita los módulos operativos.</p><div id="master-setup-content" aria-live="polite"><p class="muted">Comprobando el estado de inicialización…</p></div></section>':authenticated?'<section class="card" style="margin-top:15px"><h2>Sesión de Dirección</h2><p class="muted">Sesión activa: '+esc(session.user?.username||"Propietaria")+'</p><button class="btn ghost" id="owner-logout">Cerrar sesión</button></section>':session?.user?.must_change_password?'<section class="card"><h2>Cambio obligatorio de contraseña</h2><form id="change-password-form" class="form"><div class="field"><label>Contraseña actual</label><input name="current_password" type="password" required></div><div class="field"><label>Nueva contraseña (mínimo 10 caracteres)</label><input name="new_password" type="password" minlength="10" required></div><div class="field full"><button class="btn primary">Actualizar contraseña</button></div></form><p id="change-password-result" class="muted"></p></section>':'<section class="card"><h2>Acceso privado de Dirección</h2><p class="muted">Inicia sesión con la cuenta de la propietaria o de gestión autorizada.</p><form id="login-form" class="form"><div class="field"><label>Usuario</label><input name="username" autocomplete="username" required></div><div class="field"><label>Contraseña</label><input name="password" type="password" autocomplete="current-password" required></div><div class="field full"><button class="btn primary" type="submit">Iniciar sesión</button></div></form><p class="muted" id="login-result" aria-live="polite"></p><div class="master-access"><button class="master-access-trigger" id="open-master-dialog" type="button">Configuración inicial</button></div></section><dialog class="master-dialog" id="master-key-dialog" aria-labelledby="master-dialog-title"><form id="master-login-form" class="master-dialog-inner"><button class="master-dialog-close" id="close-master-dialog" type="button" aria-label="Cerrar">×</button><span class="eyebrow">Acceso técnico</span><h2 id="master-dialog-title">Inicialización protegida</h2><p class="muted">Introduce la clave maestra para habilitar únicamente el procedimiento de configuración inicial.</p><p class="master-env-label">Entorno conectado: <strong>'+API_ENVIRONMENT+'</strong>. Usa la clave maestra de este entorno; la clave de inicialización es diferente.</p><div class="field"><label for="master-key-input">Clave maestra</label><input id="master-key-input" name="master_key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" required></div><button class="btn primary" type="submit">Verificar clave</button><p id="master-login-result" class="muted" aria-live="polite"></p></form></dialog>';
const workArea=masterSession?'<div class="notice">La sesión maestra solo permite comprobar e iniciar la configuración de cuentas. No permite registrar citas, cobros, gastos ni operar el salón.</div>':(authenticated||state.demo)?'<div class="grid three"><section class="card"><span class="muted">Citas de hoy</span><div class="metric">'+appointments+'</div></section><section class="card"><span class="muted">Cobros de hoy</span><div class="metric">'+money(income)+'</div></section><section class="card"><span class="muted">Gastos de hoy</span><div class="metric">'+money(expenses)+'</div></section></div><section class="card" style="margin-top:15px"><h2>¿Qué necesitas hacer?</h2>'+moduleLinks()+'</section>':'<div class="notice">Los módulos administrativos permanecen bloqueados hasta validar la contraseña.</div>';
const demoPanel=!masterSession&&allowDemo?'<section class="card" style="margin-top:15px"><h2>Práctica guiada</h2><p class="muted">Carga datos ficticios para probar las pantallas sin afectar el servidor ni los registros reales.</p><div class="actions"><button class="btn primary" id="load-demo">Cargar mes de demostración</button><button class="btn danger" id="clear-demo">Borrar datos de demostración</button></div></section>':"";
shell("Inicio","Lo importante del salón, sin menús complicados.",demoNote+workArea+loginPanel+demoPanel);
if(masterSession)loadMasterSetup();
$("#open-master-dialog")?.addEventListener("click",()=>{$("#master-key-dialog")?.showModal();$("#master-key-input")?.focus()});
$("#close-master-dialog")?.addEventListener("click",()=>$("#master-key-dialog")?.close());
$("#master-login-form")?.addEventListener("submit",verifyMasterKey);
$("#owner-logout")?.addEventListener("click",async()=>{if(session?.token&&API_BASE)await fetch(API_BASE+"/auth/logout",{method:"POST",headers:{"Authorization":"Bearer "+session.token}}).catch(()=>{});session=null;sessionStorage.removeItem("fl_gestion_session");await deleteRecord("offlineAuth");location.reload()});
}

async function verifyMasterKey(e){
e.preventDefault();
const form=e.currentTarget,input=form.elements.master_key,out=$("#master-login-result"),button=form.querySelector('button[type="submit"]');
if(!API_BASE||!navigator.onLine){out.textContent="La verificación requiere conexión segura con el servidor.";input.value="";return}
const masterKey=input.value;
if(!masterKey){out.textContent="Introduce la clave maestra.";return}
button.disabled=true;out.textContent="Verificando…";
try{
const r=await fetch(API_BASE+"/owner/verify",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({master_key:masterKey})});
const data=await r.json().catch(()=>({}));
if(!r.ok){if(data.error_code==="MASTER_KEY_NOT_CONFIGURED")throw Error("OWNER_MASTER_KEY no está configurada en el entorno "+API_ENVIRONMENT+".");if(data.error_code==="MASTER_KEY_INVALID"||r.status===401)throw Error("El servidor rechazó la clave para "+API_ENVIRONMENT+". Comprueba que uses OWNER_MASTER_KEY de este entorno, no OWNER_BOOTSTRAP_KEY ni la clave del otro entorno.");throw Error(data.error||"No se pudo verificar la clave.");}
if(!data.access_token||data.user?.role!=="master")throw Error("El servidor no devolvió una sesión maestra válida.");
session={token:data.access_token,user:data.user,expires_at:data.expires_at,master:true};
sessionStorage.setItem("fl_gestion_session",JSON.stringify(session));
input.value="";
$("#master-key-dialog")?.close();
location.reload();
}catch(err){out.textContent=err.message;input.value="";input.focus()}
finally{button.disabled=false}
}
async function masterFetch(path,method="GET",body){
if(!session?.master||!session.token||!API_BASE)throw Error("La sesión de configuración no está disponible.");
const options={method,headers:{"Accept":"application/json","Authorization":"Bearer "+session.token}};
if(body!==undefined){options.headers["Content-Type"]="application/json";options.body=JSON.stringify(body)}
const r=await fetch(API_BASE+path,options),data=await r.json().catch(()=>({}));
if(!r.ok)throw Error(data.error||"No se pudo completar la operación (HTTP "+r.status+").");
return data;
}
async function closeMasterSession(){
if(session?.token&&API_BASE)await fetch(API_BASE+"/auth/logout",{method:"POST",headers:{"Authorization":"Bearer "+session.token}}).catch(()=>{});
session=null;sessionStorage.removeItem("fl_gestion_session");location.reload();
}
async function loadMasterSetup(){
const host=$("#master-setup-content");if(!host)return;
if(!navigator.onLine){host.innerHTML='<div class="notice bad">La configuración inicial requiere conexión segura. No se habilita sin validación del servidor.</div><button class="btn ghost" id="master-exit">Volver al acceso normal</button>';$("#master-exit")?.addEventListener("click",closeMasterSession);return}
host.innerHTML='<p class="muted">Consultando las cuentas autorizadas…</p>';
try{
const data=await masterFetch("/users"),users=Array.isArray(data.users)?data.users:[];
const owner=users.find(x=>Number(x.access_level)===3);
if(owner){
host.innerHTML='<div class="notice good">La cuenta de propietaria ya está creada. La inicialización está completada. Para operar el salón, cierra este procedimiento e inicia sesión con las credenciales de la propietaria.</div><p class="muted">Cuenta registrada: <strong>'+esc(owner.username)+'</strong></p><button class="btn primary" id="master-exit">Volver al acceso normal</button>';
$("#master-exit")?.addEventListener("click",closeMasterSession);return;
}
host.innerHTML='<p class="muted">No existe todavía una cuenta de propietaria. Crea la cuenta inicial con un usuario único y un correo opcional. El servidor generará una contraseña temporal de un solo uso y exigirá cambiarla en el primer inicio.</p><form id="master-owner-form" class="form"><div class="field"><label for="master-owner-username">Usuario de la propietaria</label><input id="master-owner-username" name="username" minlength="3" maxlength="40" pattern="[A-Za-z0-9._-]{3,40}" autocomplete="off" required></div><div class="field"><label for="master-owner-email">Correo electrónico (opcional)</label><input id="master-owner-email" name="email" type="email" maxlength="254" autocomplete="off"></div><div class="field full"><button class="btn primary" type="submit">Crear cuenta de propietaria</button></div></form><p id="master-owner-result" class="muted" aria-live="polite"></p><button class="btn ghost" id="master-exit" type="button">Cancelar y volver al acceso normal</button>';
$("#master-exit")?.addEventListener("click",closeMasterSession);
$("#master-owner-form")?.addEventListener("submit",createInitialOwner);
}catch(err){
host.innerHTML='<div class="notice bad">'+esc(err.message)+'</div><button class="btn ghost" id="master-retry" type="button">Reintentar</button> <button class="btn ghost" id="master-exit" type="button">Cerrar sesión</button>';
$("#master-retry")?.addEventListener("click",loadMasterSetup);$("#master-exit")?.addEventListener("click",closeMasterSession);
}
}
async function createInitialOwner(e){
e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),out=$("#master-owner-result"),d=Object.fromEntries(new FormData(form).entries());
d.access_level=3;if(!d.email)d.email=null;
button.disabled=true;out.textContent="Creando la cuenta en el servidor…";
try{
const data=await masterFetch("/users","POST",d);
if(!data.temporary_password)throw Error("La cuenta se creó, pero el servidor no devolvió la contraseña temporal. Contacta con soporte antes de continuar.");
form.hidden=true;
out.innerHTML='<span class="notice good">Cuenta de propietaria creada. La contraseña temporal se muestra una sola vez; guárdala y entrégala por un canal privado. El primer acceso exigirá cambiarla.</span><label class="master-secret-label" for="master-temporary-password">Contraseña temporal (visible solo ahora)</label><input id="master-temporary-password" class="master-secret-output" type="text" readonly autocomplete="off" spellcheck="false" value="'+esc(data.temporary_password)+'"><p class="muted">'+esc(data.message||"No cierres esta pantalla hasta haber guardado la contraseña temporal.")+'</p><button class="btn primary" id="master-finish" type="button">Finalizar y volver al acceso</button>';
$("#master-finish")?.addEventListener("click",()=>{if(confirm("¿Ya guardaste la contraseña temporal? Al cerrar esta pantalla no podrá volver a consultarse."))closeMasterSession()});
}catch(err){out.textContent=err.message}
finally{button.disabled=false}
}

async function flushBookingQueue(){if(role!=="client"||!API_BASE||!navigator.onLine||!state.bookingQueue?.length)return;const pending=[...state.bookingQueue];for(const item of pending){try{const r=await fetch(API_BASE+"/public/booking-requests",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(item.payload)});if(!r.ok)continue;state.bookingQueue=state.bookingQueue.filter(x=>x.id!==item.id);await persist()}catch{break}}const out=$("#booking-result");if(out&&pending.length)out.textContent=state.bookingQueue.length?"Hay solicitudes guardadas pendientes de envío.":"Las solicitudes guardadas se enviaron al salón; quedan pendientes de aprobación."}
async function loadPublicServices(){
const select=$("#public-booking-form select[name='service_id']");if(!select)return;
if(!API_BASE||!navigator.onLine){if(!(state.publicServices||[]).length&&!(state.services||[]).length)select.innerHTML='<option value="">Conéctate para cargar los servicios</option>';return}
try{
const r=await fetch(API_BASE+"/public/services",{headers:{"Accept":"application/json"}}),d=await r.json();
if(!r.ok)throw Error(d.error||"No se pudieron cargar los servicios.");
state.publicServices=Array.isArray(d.services)?d.services:[];
select.innerHTML='<option value="">Selecciona</option>'+state.publicServices.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join("");
await putRecord("state",state);
}catch{if(!select.options.length)select.innerHTML='<option value="">Servicios no disponibles ahora</option>'}
}
function clientHome(){
const publicList=Array.isArray(state.publicServices)?state.publicServices:[];const opts=publicList.filter(x=>x.active!==false).map(x=>'<option value="'+esc(x.id||x.name)+'">'+esc(x.name)+'</option>').join("");
shell("Mi Flor de Loto","Servicios, reservas y cuenta VIP.",'<section class="card"><h2>Web pública</h2><a class="btn primary" href="https://flor-de-loto-d0q.pages.dev/" target="_blank" rel="noopener">Abrir Flor de Loto</a></section><section class="card" style="margin-top:15px"><h2>Solicitar cita</h2><form id="public-booking-form" class="form"><div class="field"><label>Nombre</label><input name="customer_name" required maxlength="120"></div><div class="field"><label>Teléfono</label><input name="phone" required type="tel"></div><div class="field"><label>Correo</label><input name="email" type="email"></div><div class="field"><label>Servicio</label><select name="service_id" required><option value="">Selecciona</option>'+opts+'</select></div><div class="field"><label>Fecha preferida</label><input name="preferred_date" type="date" min="'+today()+'" required></div><div class="field"><label>Hora preferida</label><input name="preferred_time" type="time"></div><div class="field full"><label>Notas</label><textarea name="notes" maxlength="1000"></textarea></div><div class="field full"><label><input name="consent" type="checkbox" required> Acepto el uso de mis datos para gestionar la solicitud.</label><button class="btn primary">Enviar solicitud</button></div></form><p id="booking-result" class="muted"></p></section><section class="card" style="margin-top:15px"><h2>Mi Flor de Loto VIP</h2><p class="muted">Crea tu cuenta para acceder a las futuras ventajas de fidelización. La activación requiere que el salón verifique la identidad de la clienta.</p><div class="grid"><form id="vip-register-form" class="form"><div class="field full"><label>Nombre completo</label><input name="full_name" maxlength="120" required></div><div class="field"><label>Teléfono</label><input name="phone" type="tel" maxlength="30" required></div><div class="field"><label>Correo electrónico</label><input name="email" type="email" maxlength="254" required></div><div class="field full"><label>Crear contraseña (mínimo 10 caracteres)</label><input name="password" type="password" minlength="10" maxlength="1024" autocomplete="new-password" required></div><div class="field full"><label><input name="consent" type="checkbox" required> Acepto que el salón utilice estos datos para gestionar mi cuenta VIP.</label><button class="btn primary">Solicitar cuenta VIP</button></div></form><form id="vip-login-form" class="form"><div class="field full"><label>Correo o teléfono</label><input name="identifier" required autocomplete="username"></div><div class="field full"><label>Contraseña</label><input name="password" type="password" required autocomplete="current-password"></div><div class="field full"><button class="btn">Entrar a mi cuenta</button></div></form></div><div id="vip-session-area" class="notice" style="margin-top:12px">No has iniciado sesión VIP.</div><form id="vip-change-password-form" class="form" hidden><div class="field"><label>Contraseña temporal o actual</label><input name="current_password" type="password" required></div><div class="field"><label>Nueva contraseña</label><input name="new_password" type="password" minlength="10" required></div><div class="field full"><button class="btn primary">Actualizar contraseña</button></div></form><form id="vip-reset-form" class="form" style="margin-top:12px"><div class="field full"><label>¿Olvidaste tu contraseña? Correo o teléfono</label><input name="contact" required><button class="btn ghost">Solicitar recuperación</button></div></form><p id="vip-result" class="muted" aria-live="polite"></p></section>');
loadPublicServices();const f=$("#public-booking-form");if(f)f.addEventListener("submit",async e=>{
e.preventDefault();const out=$("#booking-result"),d=Object.fromEntries(new FormData(f).entries());d.consent=f.elements.consent.checked;const requestId=id();d.client_request_id=requestId;
const queue=async()=>{state.bookingQueue=state.bookingQueue||[];state.bookingQueue.push({id:requestId,payload:d,createdAt:new Date().toISOString()});await persist();out.textContent="Solicitud guardada en este teléfono. Se enviará cuando vuelva la conexión.";f.reset()};
if(!navigator.onLine||!API_BASE){await queue();return}
try{const r=await fetch(API_BASE+"/public/booking-requests",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)}),v=await r.json();if(!r.ok)throw Error(v.error||"No se pudo enviar.");out.textContent=v.duplicate?"La solicitud ya estaba recibida y continúa pendiente de aprobación.":v.message;f.reset()}
catch(err){if(!navigator.onLine||err instanceof TypeError){await queue()}else out.textContent=err.message}
});
const reg=$("#vip-register-form");if(reg)reg.addEventListener("submit",async e=>{e.preventDefault();const out=$("#vip-result");if(!API_BASE||!navigator.onLine){out.textContent="Para crear una cuenta VIP necesitas conexión segura. No guardamos contraseñas en el almacenamiento local.";return}const d=Object.fromEntries(new FormData(reg).entries());d.consent=reg.elements.consent.checked;try{const r=await fetch(API_BASE+"/vip/register",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)}),v=await r.json();if(!r.ok)throw Error(v.error||"No se pudo enviar la solicitud.");out.textContent=v.message;reg.reset()}catch(err){out.textContent=err.message}});
const loginForm=$("#vip-login-form");if(loginForm)loginForm.addEventListener("submit",async e=>{e.preventDefault();const out=$("#vip-result");if(!API_BASE||!navigator.onLine){out.textContent="Necesitas conexión a Internet para iniciar sesión VIP.";return}const d=Object.fromEntries(new FormData(loginForm).entries());try{const r=await fetch(API_BASE+"/vip/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)}),v=await r.json();if(!r.ok)throw Error(v.error||"No se pudo iniciar sesión.");sessionStorage.setItem("fl_vip_session",JSON.stringify({token:v.access_token,user:v.user,expires_at:v.expires_at}));showVipSession(v.user);out.textContent="Sesión VIP iniciada.";loginForm.reset()}catch(err){out.textContent=err.message}});
const reset=$("#vip-reset-form");if(reset)reset.addEventListener("submit",async e=>{e.preventDefault();const out=$("#vip-result");if(!API_BASE||!navigator.onLine){out.textContent="La solicitud de recuperación requiere conexión.";return}const d=Object.fromEntries(new FormData(reset).entries());try{const r=await fetch(API_BASE+"/vip/password-reset-requests",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)}),v=await r.json();if(!r.ok)throw Error(v.error||"No se pudo enviar.");out.textContent=v.message;reset.reset()}catch(err){out.textContent=err.message}});
const change=$("#vip-change-password-form");if(change)change.addEventListener("submit",async e=>{e.preventDefault();const out=$("#vip-result");let s;try{s=JSON.parse(sessionStorage.getItem("fl_vip_session")||"null")}catch{}if(!s?.token||!API_BASE){out.textContent="Inicia sesión para cambiar la contraseña.";return}const d=Object.fromEntries(new FormData(change).entries());try{const r=await fetch(API_BASE+"/vip/change-password",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+s.token},body:JSON.stringify(d)}),v=await r.json();if(!r.ok)throw Error(v.error||"No se pudo cambiar.");s.user.must_change_password=false;sessionStorage.setItem("fl_vip_session",JSON.stringify(s));change.reset();change.hidden=true;out.textContent=v.message}catch(err){out.textContent=err.message}});
let vipSession;try{vipSession=JSON.parse(sessionStorage.getItem("fl_vip_session")||"null")}catch{}
if(vipSession?.token&&API_BASE&&navigator.onLine)fetch(API_BASE+"/vip/me",{headers:{"Authorization":"Bearer "+vipSession.token}}).then(r=>r.ok?r.json():null).then(v=>{if(v?.user)showVipSession(v.user);else{sessionStorage.removeItem("fl_vip_session");$("#vip-session-area").textContent="La sesión VIP venció. Inicia sesión nuevamente."}}).catch(()=>{});
function showVipSession(user){const area=$("#vip-session-area");if(area)area.textContent="Sesión iniciada: "+user.full_name+". Estado de cuenta: activa.";const form=$("#vip-change-password-form");if(form)form.hidden=!user.must_change_password}
}
function staffHome(){
let accountPanel="";
if(!session?.token){
accountPanel='<section class="card" style="margin-top:15px"><h2>Acceso del equipo</h2><form id="login-form" class="form"><div class="field"><label>Usuario</label><input name="username" autocomplete="username" required></div><div class="field"><label>Contraseña</label><input name="password" type="password" autocomplete="current-password" required></div><div class="field full"><button class="btn primary">Iniciar sesión</button></div></form><p id="login-result" class="muted"></p></section>';
}else if(session.user?.must_change_password){
accountPanel='<section class="card" style="margin-top:15px"><h2>Actualiza tu contraseña</h2><p class="muted">Por seguridad debes cambiar la contraseña temporal antes de trabajar.</p><form id="change-password-form" class="form"><div class="field"><label>Contraseña temporal</label><input name="current_password" type="password" required></div><div class="field"><label>Nueva contraseña (mínimo 10 caracteres)</label><input name="new_password" type="password" minlength="10" required></div><div class="field full"><button class="btn primary">Guardar nueva contraseña</button></div></form><p id="change-password-result" class="muted"></p></section>';
}else{
accountPanel='<section class="card" style="margin-top:15px"><h2>Sesión activa</h2><p>Hola, '+esc(session.user?.username||"equipo")+'. Tus operaciones se guardan primero en este dispositivo.</p><p class="muted">Pendientes de sincronizar: '+(state.pendingStaffOperations||[]).length+'</p><div class="actions"><button class="btn primary" id="sync-button-inline">Sincronizar operaciones</button><button class="btn ghost" id="staff-logout">Cerrar sesión</button></div></section>';
}
shell("Área de trabajo","Operaciones del día y tareas del salón.",'<div class="notice">Acceso operativo del equipo: no incluye caja, informes financieros ni administración de cuentas.</div><div class="module-grid"><a class="module" href="equipo-operaciones.html"><b>Operaciones</b><small>Registrar servicios</small></a><a class="module" href="equipo-agenda.html"><b>Agenda</b><small>Consultar citas</small></a><a class="module" href="equipo-clientas.html"><b>Clientas</b><small>Datos de atención</small></a><a class="module" href="equipo-inventario.html"><b>Productos</b><small>Existencias</small></a></div>'+accountPanel);
$("#sync-button-inline")?.addEventListener("click",syncStaffNow);
$("#staff-logout")?.addEventListener("click",async()=>{if(session?.token&&API_BASE)await fetch(API_BASE+"/auth/logout",{method:"POST",headers:{"Authorization":"Bearer "+session.token}}).catch(()=>{});session=null;sessionStorage.removeItem("fl_gestion_session");await deleteRecord("offlineAuth");location.reload()});
}
function operations(){
const active=state.workOrders.filter(x=>x.status==="in_progress");
const orderOptions=active.map(x=>{const c=state.clients.find(y=>y.id===x.client),s=state.services.find(y=>y.id===x.service);return '<option value="'+esc(x.id)+'">'+esc((c?.name||"Clienta")+" · "+(s?.name||"Servicio")+" · "+x.date+" "+x.start)+'</option>'}).join("");
const itemOptions=state.inventory.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+" ("+esc(x.stock)+" "+esc(x.unit)+")</option>").join("");
shell("Operaciones","Registra el inicio, seguimiento, cierre y consumo de productos de cada servicio.",'<section class="card"><h2>Iniciar servicio</h2><form id="work-form" class="form"><div class="field"><label>Clienta</label><select name="client" required><option value="">Selecciona</option>'+state.clients.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join("")+'</select></div><div class="field"><label>Servicio</label><select name="service" required><option value="">Selecciona</option>'+state.services.filter(x=>x.active).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join("")+'</select></div><div class="field"><label>Fecha</label><input name="date" type="date" value="'+today()+'" required></div><div class="field"><label>Hora</label><input name="start" type="time" required></div><div class="field full"><label>Notas</label><textarea name="notes" maxlength="500"></textarea><button class="btn primary">Guardar inicio</button></div></form></section><section class="card" style="margin-top:15px"><h2>Finalizar servicio</h2><form id="work-complete-form" class="form"><div class="field full"><label>Servicio en curso</label><select name="workOrder" required><option value="">Selecciona</option>'+orderOptions+'</select></div><div class="field"><label>Producto utilizado (opcional)</label><select name="item"><option value="">Sin consumo registrado</option>'+itemOptions+'</select></div><div class="field"><label>Cantidad utilizada</label><input name="quantity" type="number" min="0.01" step="0.01" value="1"></div><div class="field full"><label>Observación de cierre</label><input name="closingNote" maxlength="500"></div><div class="field full"><button class="btn primary">Finalizar y guardar consumo</button></div></form></section><section class="card" style="margin-top:15px"><h2>Historial de servicios</h2>'+table(["Clienta","Servicio","Inicio","Estado","Responsable"],state.workOrders.map(x=>{const c=state.clients.find(y=>y.id===x.client),s=state.services.find(y=>y.id===x.service);return "<tr><td>"+esc(c?.name||"—")+"</td><td>"+esc(s?.name||"—")+"</td><td>"+esc(x.date+" "+x.start)+"</td><td>"+esc(x.status==="completed"?"Finalizado":"En curso")+"</td><td>"+esc(x.operator||"Equipo")+"</td></tr>"}))+'</section>');
}
function clients(){
if(role==="staff"){shell("Clientas","Consulta los datos básicos necesarios para la atención.",'<section class="card"><h2>Directorio ('+state.clients.length+')</h2>'+table(["Nombre","Teléfono"],state.clients.map(x=>"<tr><td>"+esc(x.name)+"</td><td>"+esc(x.phone||"—")+"</td></tr>"))+'</section>');return}
shell("Clientas","Registra los datos imprescindibles y evita fichas duplicadas.",'<section class="card"><h2>Nueva ficha</h2><form id="client-form" class="form"><div class="field"><label>Nombre y apellidos</label><input name="name" required></div><div class="field"><label>Teléfono</label><input name="phone" type="tel"></div><div class="field"><label>Fecha de nacimiento</label><input name="birth" type="date"></div><div class="field"><label>Observaciones autorizadas</label><input name="notes"></div><div class="field full"><button class="btn primary">Guardar clienta</button></div></form></section><section class="card" style="margin-top:15px"><h2>Directorio ('+state.clients.length+')</h2>'+table(["Nombre","Teléfono","Última visita"],state.clients.map(x=>"<tr><td>"+esc(x.name)+"</td><td>"+esc(x.phone||"—")+"</td><td>"+esc(x.lastVisit||"—")+"</td></tr>"))+'</section>')}

function agenda(){
if(role==="staff"){const rows=state.appointments.slice().sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).map(x=>{const c=state.clients.find(y=>y.id===x.client),s=state.services.find(y=>y.id===x.service);return "<tr><td>"+esc(x.date)+"</td><td>"+esc(x.time)+"</td><td>"+esc(c?.name||"Clienta")+"</td><td>"+esc(s?.name||"Servicio")+"</td><td>"+esc(x.status==="confirmed"?"Confirmada":"Pendiente")+"</td></tr>"});shell("Agenda","Consulta las citas compartidas por Dirección.",'<div class="notice">Vista de consulta. La confirmación de solicitudes públicas y los cambios de agenda corresponden a Dirección.</div><section class="card"><h2>Agenda</h2>'+table(["Fecha","Hora","Clienta","Servicio","Estado"],rows)+'</section>');return}
shell("Citas","Anota solicitudes y confirma manualmente la disponibilidad.",'<div class="notice">Las solicitudes de la web no son citas confirmadas. Registra primero la cita en la agenda y después marca la solicitud como atendida.</div><section class="card"><h2>Registrar cita</h2><form id="appointment-form" class="form"><div class="field"><label>Clienta</label><select name="client" required><option value="">Selecciona</option>'+state.clients.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join("")+'</select></div><div class="field"><label>Servicio</label><select name="service" required><option value="">Selecciona</option>'+state.services.filter(x=>x.active).map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join("")+'</select></div><div class="field"><label>Fecha</label><input name="date" type="date" min="'+today()+'" value="'+today()+'" required></div><div class="field"><label>Hora</label><input name="time" type="time" required></div><div class="field"><label>Estado</label><select name="status"><option value="pending">Pendiente</option><option value="confirmed">Confirmada</option></select></div><div class="field full"><button class="btn primary">Guardar cita</button></div></form></section><section class="card" style="margin-top:15px"><h2>Agenda</h2>'+table(["Fecha","Hora","Clienta","Servicio","Estado"],state.appointments.slice().sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).map(x=>{const c=state.clients.find(y=>y.id===x.client),s=state.services.find(y=>y.id===x.service);return "<tr><td>"+esc(x.date)+"</td><td>"+esc(x.time)+"</td><td>"+esc(c?.name||"Clienta eliminada")+"</td><td>"+esc(s?.name||"Servicio")+"</td><td>"+esc(x.status==="confirmed"?"Confirmada":"Pendiente")+"</td></tr>"}))+'</section><section class="card" style="margin-top:15px"><h2>Solicitudes recibidas desde la web</h2><div id="booking-request-list">Cargando solicitudes…</div><p id="booking-request-result" class="muted"></p></section>');
$("#booking-request-list")?.addEventListener("click",reviewBookingRequest);
loadBookingRequests();
}
async function loadBookingRequests(){
const el=$("#booking-request-list");if(!el)return;
if(!API_BASE||!session?.token){el.textContent="Inicia sesión como propietaria para consultar solicitudes web.";return}
try{const data=await ownerFetch("/public/booking-requests");const rows=(data.requests||[]).map(x=>"<tr><td>"+esc(x.customer_name)+"</td><td>"+esc(x.phone)+"<br>"+esc(x.email||"Sin correo")+"</td><td>"+esc(x.service_name)+"</td><td>"+esc(x.preferred_date)+" "+esc(x.preferred_time||"Sin hora")+"</td><td>"+esc(x.notes||"—")+"</td><td><button class='btn primary' data-status='approved' data-id='"+x.id+"'>Marcar atendida</button> <button class='btn danger' data-status='rejected' data-id='"+x.id+"'>Rechazar</button></td></tr>");el.innerHTML=table(["Clienta","Contacto","Servicio","Preferencia","Notas","Acción"],rows)}catch(err){el.textContent=err.message}
}
async function reviewBookingRequest(e){
const b=e.target.closest("button[data-status]");if(!b)return;
const status=b.dataset.status;if(status==="approved"&&!confirm("¿Ya registraste o ajustaste esta cita en la agenda?"))return;
try{const v=await ownerFetch("/public/booking-requests/"+b.dataset.id+"/review","POST",{status,review_notes:status==="approved"?"Cita registrada o gestionada desde Dirección.":"Solicitud no aceptada."});$("#booking-request-result").textContent=v.message;loadBookingRequests()}catch(err){$("#booking-request-result").textContent=err.message}
}
function cash(){shell("Caja","Registra cada cobro y gasto en el momento en que ocurre.",'<div class="notice">Cada movimiento conserva su moneda. No se mezclan CUP, MLC u otras monedas en un mismo total.</div><section class="card"><h2>Nuevo movimiento</h2><form id="cash-form" class="form"><div class="field"><label>Tipo</label><select name="type"><option value="income">Cobro / ingreso</option><option value="expense">Gasto</option></select></div><div class="field"><label>Moneda</label><select name="currency"><option>CUP</option><option>MLC</option><option>USD</option></select></div><div class="field"><label>Importe</label><input name="amount" type="number" min=".01" step=".01" required></div><div class="field"><label>Fecha</label><input name="date" type="date" value="'+today()+'" required></div><div class="field full"><label>Concepto</label><input name="note" required placeholder="Servicio, compra, transporte..."></div><div class="field full"><button class="btn primary">Guardar movimiento</button></div></form></section><section class="card" style="margin-top:15px"><h2>Movimientos recientes</h2>'+table(["Fecha","Tipo","Concepto","Importe"],state.transactions.slice().reverse().map(x=>"<tr><td>"+esc(x.date)+"</td><td>"+(x.type==="income"?"Cobro":"Gasto")+"</td><td>"+esc(x.note)+"</td><td>"+money(x.amount,x.currency)+"</td></tr>"))+'</section>')}
function services(){shell("Servicios","Mantén el catálogo que alimenta las reservas y la web pública.",'<section class="card"><h2>Agregar servicio</h2><form id="service-form" class="form"><div class="field"><label>Nombre</label><input name="name" required></div><div class="field"><label>Categoría</label><input name="category" required></div><div class="field"><label>Precio</label><input name="price" type="number" min="0" step=".01" value="0"></div><div class="field"><label>Moneda</label><select name="currency"><option>CUP</option><option>MLC</option><option>USD</option></select></div><div class="field"><label>Duración (minutos)</label><input name="minutes" type="number" min="5" step="5" value="30"></div><div class="field full"><button class="btn primary">Agregar servicio</button></div></form></section><section class="card" style="margin-top:15px"><h2>Catálogo</h2>'+table(["Servicio","Categoría","Precio","Duración"],state.services.map(x=>"<tr><td>"+esc(x.name)+"</td><td>"+esc(x.category)+"</td><td>"+money(x.price,x.currency)+"</td><td>"+x.minutes+" min</td></tr>"))+'</section>')}
function inventory(){
if(role==="staff"){shell("Inventario","Consulta las existencias disponibles para el trabajo.",'<div class="notice">El consumo de productos se registra al finalizar cada servicio desde Operaciones.</div><section class="card"><h2>Existencias</h2>'+table(["Producto","Unidad","Existencia","Alerta"],state.inventory.map(x=>"<tr><td>"+esc(x.name)+"</td><td>"+esc(x.unit)+"</td><td>"+x.stock+"</td><td>"+(x.stock<=x.minimum?"Reponer":"Correcto")+"</td></tr>"))+'</section>');return}
shell("Inventario","Control básico de existencias y movimientos.",'<section class="card"><h2>Nuevo producto</h2><form id="item-form" class="form"><div class="field"><label>Producto</label><input name="name" required></div><div class="field"><label>Unidad</label><select name="unit"><option>unidad</option><option>ml</option><option>g</option><option>paquete</option></select></div><div class="field"><label>Existencia inicial</label><input name="stock" type="number" min="0" step=".01" value="0" required></div><div class="field"><label>Mínimo deseado</label><input name="minimum" type="number" min="0" step=".01" value="0"></div><div class="field full"><button class="btn primary">Agregar producto</button></div></form></section><section class="card" style="margin-top:15px"><h2>Existencias</h2>'+table(["Producto","Unidad","Existencia","Alerta"],state.inventory.map(x=>"<tr><td>"+esc(x.name)+"</td><td>"+esc(x.unit)+"</td><td>"+x.stock+"</td><td>"+(x.stock<=x.minimum?"Reponer":"Correcto")+"</td></tr>"))+'</section>')}

function team(){
const body='<section class="card"><h2>Crear cuenta de acceso</h2><p class="muted">La contraseña temporal se muestra una sola vez y debe entregarse en privado.</p><form id="staff-account-form" class="form"><div class="field"><label>Usuario</label><input name="username" minlength="3" maxlength="40" required></div><div class="field"><label>Correo opcional</label><input name="email" type="email"></div><div class="field"><label>Nivel</label><select name="access_level"><option value="1">Trabajadora</option><option value="2">Gestión</option></select></div><div class="field full"><button class="btn primary">Crear cuenta</button></div></form><p id="team-result" class="muted"></p></section><section class="card" style="margin-top:15px"><h2>Cuentas del equipo</h2><div id="team-account-list">Cargando…</div></section><section class="card" style="margin-top:15px"><h2>Solicitudes VIP</h2><div id="vip-request-list">Cargando…</div></section><section class="card" style="margin-top:15px"><h2>Recuperaciones VIP</h2><div id="vip-reset-list">Cargando…</div></section><section class="card" style="margin-top:15px"><h2>Auditoría del equipo</h2><div id="staff-operation-list">Cargando…</div></section>';
shell("Equipo","Administra cuentas, solicitudes VIP y auditoría operativa.",body);
$("#staff-account-form")?.addEventListener("submit",createStaffAccount);$("#team-account-list")?.addEventListener("click",manageStaffAccount);$("#vip-request-list")?.addEventListener("click",reviewVipAccount);$("#vip-reset-list")?.addEventListener("click",resetVipAccount);loadTeamAdmin();
}

async function ownerFetch(path,method="GET",body=null){
if(!API_BASE||!session?.token)throw Error("Inicia sesión como propietaria.");
const options={method,headers:{"Accept":"application/json","Authorization":"Bearer "+session.token}};
if(body){options.headers["Content-Type"]="application/json";options.body=JSON.stringify(body)}
const r=await fetch(API_BASE+path,options),data=await r.json().catch(()=>({}));
if(!r.ok)throw Error(data.error||"La operación no pudo completarse.");
return data;
}
async function createStaffAccount(e){
e.preventDefault();const out=$("#team-result"),form=e.target,d=Object.fromEntries(new FormData(form).entries());d.access_level=Number(d.access_level);
try{const v=await ownerFetch("/users","POST",d);out.textContent="Cuenta "+v.user.username+" creada. Contraseña temporal (solo se muestra ahora): "+v.temporary_password+". Entrégala en privado.";form.reset();loadTeamAdmin()}catch(err){out.textContent=err.message}
}
async function manageStaffAccount(e){
const b=e.target.closest("button[data-action]");if(!b)return;
try{const id=b.dataset.id,action=b.dataset.action,path="/users/"+id+(action==="reset"?"/reset-password":action==="deactivate"?"/deactivate":"/activate");const v=await ownerFetch(path,"POST");$("#team-result").textContent=(action==="reset"||action==="activate")?"Contraseña temporal: "+v.temporary_password+". Entrégala en privado.":(v.message||"Cuenta actualizada.");loadTeamAdmin()}catch(err){$("#team-result").textContent=err.message}
}
async function reviewVipAccount(e){
const b=e.target.closest("button[data-action]");if(!b)return;
try{await ownerFetch("/vip/requests/"+b.dataset.id+"/"+b.dataset.action,"POST");$("#team-result").textContent=b.dataset.action==="approve"?"Cuenta VIP aprobada y vinculada a la ficha de clienta.":"Solicitud VIP rechazada.";loadTeamAdmin()}catch(err){$("#team-result").textContent=err.message}
}
async function resetVipAccount(e){
const b=e.target.closest("button[data-action='reset']");if(!b)return;
if(!confirm("Confirma que verificaste la identidad de la clienta por un canal independiente."))return;
try{const v=await ownerFetch("/vip/password-reset-requests/"+b.dataset.id+"/reset","POST");$("#team-result").textContent="Contraseña temporal VIP: "+v.temporary_password+". Entrégala en privado y solicita que la cambie al entrar.";loadTeamAdmin()}catch(err){$("#team-result").textContent=err.message}
}
async function loadTeamAdmin(){
const ids=["team-account-list","vip-request-list","vip-reset-list","staff-operation-list"];
if(!API_BASE||!session?.token){for(const id of ids){const el=$("#"+id);if(el)el.textContent="Inicia sesión con una cuenta autorizada de Dirección."}return}
try{
const results=await Promise.all([ownerFetch("/users"),ownerFetch("/vip/requests"),ownerFetch("/vip/password-reset-requests"),ownerFetch("/staff/operations")]);
const u=results[0],v=results[1],r=results[2],o=results[3];
const userRows=(u.users||[]).map(x=>"<tr><td>"+esc(x.username)+"</td><td>"+esc(x.access_level)+"</td><td>"+(x.active?"Activa":"Inactiva")+"</td><td>"+(x.must_change_password?"Cambio pendiente":"—")+"</td><td>"+(x.active?"<button class='btn danger' data-action='deactivate' data-id='"+x.id+"'>Desactivar</button>":"<button class='btn' data-action='activate' data-id='"+x.id+"'>Reactivar</button>")+" <button class='btn ghost' data-action='reset' data-id='"+x.id+"'>Restablecer</button></td></tr>");
$("#team-account-list").innerHTML=table(["Usuario","Nivel","Estado","Contraseña","Acciones"],userRows);
const vipRows=(v.requests||[]).map(x=>"<tr><td>"+esc(x.full_name)+"</td><td>"+esc(x.phone)+"</td><td>"+esc(x.email)+"</td><td>"+esc(x.created_at)+"</td><td><button class='btn primary' data-action='approve' data-id='"+x.id+"'>Aprobar</button> <button class='btn danger' data-action='reject' data-id='"+x.id+"'>Rechazar</button></td></tr>");
$("#vip-request-list").innerHTML=table(["Clienta","Teléfono","Correo","Fecha","Revisión"],vipRows);
const resetRows=(r.requests||[]).map(x=>"<tr><td>"+esc(x.contact)+"</td><td>"+esc(x.created_at)+"</td><td>"+esc(x.status)+"</td><td><button class='btn' data-action='reset' data-id='"+x.id+"'>Verificar y emitir temporal</button></td></tr>");
$("#vip-reset-list").innerHTML=table(["Contacto","Fecha","Estado","Acción"],resetRows);
const opRows=(o.batches||[]).map(x=>"<tr><td>"+esc(x.username)+"</td><td>"+esc(x.batch_id)+"</td><td>"+esc(x.status)+"</td><td>"+esc(x.created_at)+"</td></tr>");
$("#staff-operation-list").innerHTML=table(["Trabajadora","Lote","Estado","Fecha"],opRows);
}catch(err){for(const id of ids){const el=$("#"+id);if(el)el.textContent=err.message}}
}

function reports(){const currencies=[...new Set(state.transactions.map(x=>x.currency))];const rows=currencies.map(c=>{const income=state.transactions.filter(x=>x.currency===c&&x.type==="income").reduce((a,x)=>a+Number(x.amount),0),expense=state.transactions.filter(x=>x.currency===c&&x.type==="expense").reduce((a,x)=>a+Number(x.amount),0);return "<tr><td>"+c+"</td><td>"+money(income,c)+"</td><td>"+money(expense,c)+"</td><td>"+money(income-expense,c)+"</td></tr>"});shell("Informes","Consulta cifras separadas por moneda y revisa el historial de cambios.",'<section class="card"><h2>Resumen financiero</h2>'+table(["Moneda","Ingresos","Gastos","Diferencia"],rows)+'</section><section class="card" style="margin-top:15px"><h2>Registro de auditoría</h2>'+table(["Fecha","Acción","Detalle"],state.audit.slice(0,100).map(x=>"<tr><td>"+esc(x.at.slice(0,16).replace("T"," "))+"</td><td>"+esc(x.action)+"</td><td>"+esc(x.detail)+"</td></tr>"))+'</section>')}
function bind(form,fn){const el=$("#"+form);if(el)el.addEventListener("submit",async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(el).entries());try{await fn(d);el.reset();await persist();if(role==="staff"){const pages={home,agenda,clients,cash,services,inventory,team,reports,operations};pages[page]();bindForms();updateStatus()}else location.reload()}catch(err){alert(err.message||"No se pudo guardar el registro.")}})}
function bindForms(){
bind("work-form",async d=>{const work={id:id(),client:d.client,service:d.service,date:d.date,start:d.start,notes:d.notes||"",status:"in_progress",operator:session?.user?.username||"Equipo local",createdAt:new Date().toISOString()};state.workOrders.push(work);if(role==="staff"){state.pendingStaffOperations=state.pendingStaffOperations||[];state.pendingStaffOperations.push({operation_id:id(),type:"work.started",work_order:{id:work.id,client_id:work.client,service_id:work.service,date:work.date,start:work.start,notes:work.notes}})}audit("work.started","Servicio iniciado: "+d.date+" "+d.start)});bind("work-complete-form",async d=>{const w=state.workOrders.find(x=>x.id===d.workOrder);if(!w||w.status!=="in_progress")throw Error("El servicio ya no está en curso.");const consumption=[];if(d.item){const item=state.inventory.find(x=>x.id===d.item),qty=Number(d.quantity);if(!item||!(qty>0)||Number(item.stock)<qty)throw Error("Revisa el producto y la cantidad disponible.");item.stock=Number(item.stock)-qty;consumption.push({item_id:item.id,quantity:qty});state.inventoryMovements.push({id:id(),item:item.id,quantity:-qty,workOrder:w.id,at:new Date().toISOString(),note:d.closingNote||"Consumo en servicio"});audit("inventory.consumed",item.name+" · "+qty+" "+item.unit)}w.status="completed";w.completedAt=new Date().toISOString();w.closingNote=d.closingNote||"";if(role==="staff"){state.pendingStaffOperations=state.pendingStaffOperations||[];state.pendingStaffOperations.push({operation_id:id(),type:"work.completed",work_order_id:w.id,closing_note:w.closingNote,consumption})}audit("work.completed","Servicio finalizado: "+w.id)});
bind("client-form",async d=>{if(state.clients.some(x=>x.phone&&x.phone===d.phone))throw alert("Ya existe una ficha con ese teléfono.")||Error("Duplicado");const x={id:id(),...d,createdAt:new Date().toISOString()};state.clients.push(x);audit("client.created",x.name)});
bind("appointment-form",async d=>{if(state.appointments.some(x=>x.date===d.date&&x.time===d.time&&x.status==="confirmed"&&d.status==="confirmed"))throw alert("Ya existe una cita confirmada en ese horario.")||Error("Conflicto de horario");state.appointments.push({id:id(),...d,createdAt:new Date().toISOString()});audit("appointment.created",d.date+" "+d.time)});
bind("cash-form",async d=>{const amount=Number(d.amount);if(!(amount>0))throw alert("El importe debe ser mayor que cero.")||Error("Importe");state.transactions.push({id:id(),...d,amount});audit(d.type==="income"?"cash.income":"cash.expense",d.note+" · "+money(amount,d.currency))});
bind("service-form",async d=>{state.services.push({id:id(),...d,price:Number(d.price),minutes:Number(d.minutes),active:true});audit("service.created",d.name)});
bind("item-form",async d=>{state.inventory.push({id:id(),...d,stock:Number(d.stock),minimum:Number(d.minimum)});audit("inventory.created",d.name)});
bind("staff-form",async d=>{state.staff.push({id:id(),...d});audit("staff.created",d.name)});
}
function demoData(){
const base=EMPTY();
const names=[["Ana Pérez","5358000101"],["María López","5358000102"],["Elena Díaz","5358000103"],["Rosa Gómez","5358000104"],["Lucía Torres","5358000105"],["Carla Ruiz","5358000106"],["Daniela Cruz","5358000107"],["Iris Vega","5358000108"],["Marta León","5358000109"],["Sofía Gil","5358000110"],["Paula Rey","5358000111"],["Nora Díaz","5358000112"]];
base.clients=names.map((x,i)=>({id:"demo-c"+i,name:x[0],phone:x[1],birth:"",notes:"",createdAt:new Date().toISOString()}));
base.services=base.services.map((s,i)=>({...s,price:[1800,2200,1500,1200,900][i]||1000}));
const now=new Date(),year=now.getFullYear(),month=now.getMonth(),days=now.getDate();
let appt=0,tx=0;
for(let day=1;day<=days;day++){
const date=year+"-"+String(month+1).padStart(2,"0")+"-"+String(day).padStart(2,"0");
const count=day%4===0?2:day%3===0?4:3;
for(let j=0;j<count;j++){
const client=base.clients[(day*2+j)%base.clients.length],service=base.services[(day+j)%base.services.length],time=["09:00","10:30","13:00","15:00"][j];
const status=day===days&&j===count-1?"pending":(j===count-2&&day%5===0?"pending":"completed");
base.appointments.push({id:"demo-a"+(++appt),client:client.id,service:service.id,date,time,status,createdAt:new Date(year,month,day,8).toISOString()});
if(status==="completed"){base.transactions.push({id:"demo-t"+(++tx),type:"income",amount:service.price,currency:"CUP",date,note:"Servicio · "+service.name,appointmentId:"demo-a"+appt});}
}
if(day%3===0)base.transactions.push({id:"demo-t"+(++tx),type:"expense",amount:[450,780,320][day%3],currency:"CUP",date,note:["Materiales de trabajo","Higiene y limpieza","Transporte"][day%3]});
if(day%8===0)base.transactions.push({id:"demo-t"+(++tx),type:"expense",amount:12,currency:"USD",date,note:"Compra de insumos importados"});
}
base.inventory=[{id:"demo-i1",name:"Pestañas",unit:"paquete",stock:4,minimum:2},{id:"demo-i2",name:"Gel limpiador",unit:"ml",stock:120,minimum:200},{id:"demo-i3",name:"Guantes",unit:"caja",stock:8,minimum:3},{id:"demo-i4",name:"Algodón",unit:"paquete",stock:6,minimum:2},{id:"demo-i5",name:"Cera depilatoria",unit:"g",stock:350,minimum:150},{id:"demo-i6",name:"Mascarillas faciales",unit:"unidad",stock:9,minimum:5}];
base.staff=[{id:"demo-s1",name:"Propietaria",role:"owner"},{id:"demo-s2",name:"Encargada",role:"manager"},{id:"demo-s3",name:"Especialista en pestañas",role:"staff"},{id:"demo-s4",name:"Especialista facial",role:"staff"}];
base.demo=true;
base.audit=[{id:id(),at:new Date().toISOString(),action:"demo.loaded",detail:"Mes ficticio cargado: "+days+" días, "+appt+" citas y "+tx+" movimientos",user:"Sistema"}];
return base
}
async function loadStaffWorkspace(){
if(!session?.token||!API_BASE)throw Error("Inicia sesión con una cuenta de trabajadora y conexión.");
const r=await fetch(API_BASE+"/staff/workspace",{headers:{"Accept":"application/json","Authorization":"Bearer "+session.token}});
const data=await r.json().catch(()=>({}));
if(!r.ok)throw Error(data.error||"No se pudo cargar el espacio de trabajo.");
const pendingOps=Array.isArray(state.pendingStaffOperations)?state.pendingStaffOperations:[],pending=pendingOps.length>0,pendingBatch=state.pendingStaffBatch||null;
const localInventory=state.inventory,localOrders=state.workOrders;
state={...EMPTY(),clients:Array.isArray(data.clients)?data.clients:[],services:Array.isArray(data.services)?data.services:[],appointments:Array.isArray(data.appointments)?data.appointments:[],inventory:pending?localInventory:(Array.isArray(data.inventory)?data.inventory:[]),workOrders:pending?localOrders:(Array.isArray(data.workOrders)?data.workOrders:[]),inventoryMovements:[],pendingStaffOperations:pendingOps,pendingStaffBatch:pendingBatch,staffRevision:Number(data.revision||0),demo:false};
await putRecord("state",state);updateStatus();return data;
}
async function syncStaffNow(){
if(role!=="staff")return;
if(!API_BASE||!navigator.onLine){alert("Sin conexión: las operaciones siguen guardadas en este teléfono.");return}
if(!session?.token){alert("Inicia sesión con tu cuenta de trabajadora.");return}
const ops=state.pendingStaffOperations||[];if(!ops.length){alert("No hay operaciones pendientes de sincronizar.");return}
try{
if(!state.pendingStaffBatch){state.pendingStaffBatch={batch_id:id(),operations:JSON.parse(JSON.stringify(ops))};await putRecord("state",state)}const batch=state.pendingStaffBatch;const r=await fetch(API_BASE+"/staff/operations/sync",{method:"POST",headers:{"Accept":"application/json","Content-Type":"application/json","Authorization":"Bearer "+session.token},body:JSON.stringify({batch_id:batch.batch_id,revision:Number(state.staffRevision||0),operations:batch.operations})});
const data=await r.json().catch(()=>({}));
if(!r.ok){if(r.status===409&&Number.isInteger(Number(data.revision)))state.staffRevision=Number(data.revision);await putRecord("state",state);updateStatus();throw Error(data.error||"El servidor rechazó la sincronización.")}
const sentIds=new Set(batch.operations.map(x=>x.operation_id).filter(Boolean));state.pendingStaffOperations=(state.pendingStaffOperations||[]).filter(x=>!sentIds.has(x.operation_id));state.pendingStaffBatch=null;await putRecord("state",state);await loadStaffWorkspace();await putRecord("state",state);updateStatus();alert("Operaciones confirmadas por el servidor.");
}catch(err){alert("No se pudo sincronizar: "+err.message+" Los datos locales permanecen guardados.")}
}
async function syncNow(){
if(role==="staff")return syncStaffNow();
if(!API_BASE){alert("La sincronización está desactivada en esta vista previa. Usa solo los datos de demostración.");return}
if(!navigator.onLine){alert("No hay Internet. Los datos siguen guardados en este dispositivo.");return}
if(!session?.token){alert("Primero inicia sesión con una cuenta válida de FL Core.");return}
if(state.demo){alert("Los datos de demostración nunca se envían al servidor. Borra la demo antes de sincronizar datos reales.");return}
try{
const headers={"Accept":"application/json","Content-Type":"application/json","Authorization":"Bearer "+session.token};
const get=await fetch(API_BASE+"/management/state",{headers});
if(!get.ok)throw Error("No se pudo leer FL Core (HTTP "+get.status+").");
const remote=await get.json(),remoteState=remote.state||{},remoteFL=remoteState.flPwa||null;
if(!meta.pending){
state=remoteFL||state;
meta={baseRevision:Number(remote.revision||0),baseSnapshot:remoteFL?JSON.parse(JSON.stringify(remoteFL)):null,pending:false};
await putRecord("state",state);await putRecord("sync",meta);updateStatus();
alert(remoteFL?"Datos actualizados desde FL Core.":"Conexión verificada. No hay datos compartidos previos.");
location.reload();return;
}
if(JSON.stringify(remoteFL)!==JSON.stringify(meta.baseSnapshot)){
throw Error("Hay cambios en otro dispositivo. Se conservó esta copia local y no se sobrescribió el servidor.");
}
const merged={...remoteState,flPwa:state};
const put=await fetch(API_BASE+"/management/state",{method:"PUT",headers,body:JSON.stringify({revision:Number(remote.revision||0),state:merged})});
const result=await put.json().catch(()=>({}));
if(!put.ok)throw Error(result.error||"El servidor rechazó la actualización (HTTP "+put.status+").");
meta={baseRevision:Number(result.revision),baseSnapshot:JSON.parse(JSON.stringify(state)),pending:false};
await putRecord("sync",meta);updateStatus();alert("Sincronización confirmada por FL Core.");
}catch(e){alert("No se pudo sincronizar: "+e.message+"\nLos datos locales permanecen guardados.");}}
async function saveOfflineCredential(username,password,activeSession){
try{
const iterations=250000,salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveKey"]);
const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
const payload=JSON.stringify({token:activeSession.token,user:activeSession.user,expires_at:activeSession.expires_at});
const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(payload));
await putRecord("offlineAuth",{version:1,username:String(username).toLowerCase(),salt:Array.from(salt),iv:Array.from(iv),cipher:Array.from(new Uint8Array(encrypted)),iterations,updatedAt:new Date().toISOString()});
}catch(err){console.warn("No se pudo preparar el acceso offline cifrado:",err)}
}
async function unlockOfflineCredential(username,password){
try{
const record=await getRecord("offlineAuth");if(!record||record.version!==1||record.username!==String(username).toLowerCase())return null;
const salt=new Uint8Array(record.salt),iv=new Uint8Array(record.iv),cipher=new Uint8Array(record.cipher);
const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveKey"]);
const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:Number(record.iterations)||250000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["decrypt"]);
const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv},key,cipher);
const value=JSON.parse(new TextDecoder().decode(plain));
if(!value.token||!value.user)return null;
return {token:value.token,user:value.user,expires_at:value.expires_at,offline:true};
}catch{return null}
}
async function login(e){
e.preventDefault();const out=$("#login-result"),d=Object.fromEntries(new FormData(e.target).entries());
if(!navigator.onLine){
const cached=await unlockOfflineCredential(d.username,d.password);
if(!cached){out.textContent="No existe un acceso offline para esta cuenta o la contraseña no coincide. Conéctate para iniciar sesión por primera vez.";return}
if(role==="staff"&&Number(cached.user.access_level)!==1){out.textContent="Esta cuenta no tiene el perfil de trabajadora.";return}
if(role==="owner"&&Number(cached.user.access_level)===1){out.textContent="Esta cuenta debe entrar por FL Equipo.";return}
session=cached;sessionStorage.setItem("fl_gestion_session",JSON.stringify(session));out.textContent="Acceso local offline validado. Los cambios quedarán pendientes de sincronización.";location.reload();return;
}
if(!API_BASE){out.textContent="No hay conexión segura con el servidor en este entorno.";return}
try{
const r=await fetch(API_BASE+"/auth/login",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({username:d.username,password:d.password,device_label:"FL Gestión Android/PC"})});
const data=await r.json();if(!r.ok)throw Error(data.error||"Credenciales no válidas");
session={token:data.access_token,user:data.user,expires_at:data.expires_at};sessionStorage.setItem("fl_gestion_session",JSON.stringify(session));
await saveOfflineCredential(d.username,d.password,session);
if(Number(data.user?.access_level)===1){
if(role!=="staff"){session=null;sessionStorage.removeItem("fl_gestion_session");out.textContent="Este perfil debe entrar por FL Equipo.";return}
if(data.user.must_change_password){out.textContent="Debes cambiar tu contraseña temporal.";location.reload();return}
await loadStaffWorkspace();out.textContent="Acceso validado. Espacio de trabajo cargado.";location.reload();return;
}
if(role==="staff"){session=null;sessionStorage.removeItem("fl_gestion_session");out.textContent="Esta interfaz está reservada a cuentas de trabajadoras.";return}
if(data.user.must_change_password){out.textContent="Debes cambiar tu contraseña temporal antes de continuar.";location.reload();return}
out.textContent="Sesión iniciada. Comprueba la sincronización antes de usar datos compartidos.";await syncNow();
}catch(err){out.textContent=err.message}
}
async function init(){
db=await openDB();
state={...EMPTY(),...(await getRecord("state")||{})};
state.workOrders=Array.isArray(state.workOrders)?state.workOrders:[];
state.inventoryMovements=Array.isArray(state.inventoryMovements)?state.inventoryMovements:[];
state.vipRequests=Array.isArray(state.vipRequests)?state.vipRequests:[];
state.bookingQueue=Array.isArray(state.bookingQueue)?state.bookingQueue:[];
state.pendingStaffOperations=Array.isArray(state.pendingStaffOperations)?state.pendingStaffOperations:[];
meta=await getRecord("sync")||meta;
try{session=JSON.parse(sessionStorage.getItem("fl_gestion_session")||"null")}catch{}
if(session?.token&&API_BASE&&navigator.onLine&&role!=="client"){
try{const endpoint=session.master?"/owner/me":"/auth/me";const vr=await fetch(API_BASE+endpoint,{headers:{"Authorization":"Bearer "+session.token}});if(!vr.ok)throw Error("Sesión vencida");const vd=await vr.json();session.user=vd.user;session.expires_at=vd.expires_at;sessionStorage.setItem("fl_gestion_session",JSON.stringify(session))}
catch{session=null;sessionStorage.removeItem("fl_gestion_session")}
}
if(role==="owner"&&session?.master&&page!=="home"){location.replace("index.html");return}
if(session?.user?.access_level===1&&role!=="staff"){location.replace("app-equipo.html");return}
if(role==="staff"&&session?.user&&Number(session.user.access_level)!==1){location.replace("direccion.html");return}
if(role==="owner"&&!session?.token&&!state.demo&&page!=="home"){location.replace("index.html");return}
if(role==="owner"&&session?.user?.must_change_password&&page!=="home"){location.replace("index.html");return}
if(role==="owner"&&Number(session?.user?.access_level)===2&&page==="team"){location.replace("direccion.html");return}
const pages={home,agenda,clients,cash,services,inventory,team,reports,operations};
if(role==="staff"){
if(!session?.token){staffHome()}
else if(session.user?.must_change_password){staffHome()}
else{
try{if(API_BASE&&navigator.onLine)await loadStaffWorkspace();if(["cash","services","team","reports"].includes(page)){staffHome()}else pages[page]()}
catch(err){session=null;sessionStorage.removeItem("fl_gestion_session");staffHome();const m=$("#login-result");if(m)m.textContent="La sesión venció o no tienes permiso: "+err.message}
}
}else pages[page]();
bindForms();
if(!API_BASE){const b=$("#login-form button");if(b)b.disabled=true;const m=$("#login-result");if(m)m.textContent="La conexión con el servidor está desactivada en este entorno."}
$("#sync-button")?.addEventListener("click",syncNow);
$("#login-form")?.addEventListener("submit",login);
if($("#master-login-form")&&!API_BASE){const b=$("#master-login-form button[type=submit]");if(b)b.disabled=true;$("#master-login-result").textContent="La conexión con el servidor está desactivada en este entorno."}
$("#change-password-form")?.addEventListener("submit",async e=>{
e.preventDefault();const out=$("#change-password-result");if(!API_BASE||!session?.token){if(out)out.textContent="No hay una sesión válida.";return}
const d=Object.fromEntries(new FormData(e.target).entries());
try{
const r=await fetch(API_BASE+"/auth/change-password",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.token},body:JSON.stringify(d)}),v=await r.json();
if(!r.ok)throw Error(v.error||"No se pudo actualizar la contraseña.");
session.user.must_change_password=false;sessionStorage.setItem("fl_gestion_session",JSON.stringify(session));await saveOfflineCredential(session.user.username,d.new_password,session);
if(role==="staff")await loadStaffWorkspace();else await syncNow();location.reload();
}catch(err){if(out)out.textContent=err.message}
});
$("#load-demo")?.addEventListener("click",async()=>{if(state.demo&&!confirm("Reemplazar el conjunto de demostración actual?"))return;state=demoData();await persist();location.reload()});
$("#clear-demo")?.addEventListener("click",async()=>{if(!state.demo){alert("No hay datos de demostración activos.");return}if(!confirm("Borrar los datos de demostración de este dispositivo?"))return;state=EMPTY();meta.pending=true;await persist();location.reload()});
window.addEventListener("online",()=>{updateStatus();if(role==="client"){loadPublicServices();flushBookingQueue()}else if(role==="staff"&&session?.token&&(state.pendingStaffOperations||[]).length)syncStaffNow();else if(role==="owner"&&session?.token&&!session?.master&&meta.pending)syncNow()});
window.addEventListener("offline",updateStatus);
updateStatus();
if(role==="client"&&navigator.onLine)flushBookingQueue();
if(role==="owner"&&navigator.onLine&&session?.token&&meta.pending&&!state.demo)syncNow();
if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});
}
init().catch(e=>{document.querySelector("#app").innerHTML='<div class="notice bad">No se pudo iniciar el almacenamiento local: '+esc(e.message)+'</div>'});
})();