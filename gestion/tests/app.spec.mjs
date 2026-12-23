
import {test,expect} from "@playwright/test";
async function loadDemo(page){await Promise.all([page.waitForNavigation({waitUntil:"load"}),page.getByRole("button",{name:"Cargar mes de demostración"}).click()]);}
test("inicio carga y ofrece los ocho módulos",async({page})=>{await page.goto("/gestion/");await expect(page.getByRole("heading",{name:"Inicio"})).toBeVisible();for(const label of ["Citas","Clientas","Caja","Servicios","Inventario","Equipo","Informes"])await expect(page.getByRole("link",{name:new RegExp(label)}).first()).toBeVisible();});
test("la demo carga y los registros sobreviven al modo offline",async({page,context})=>{await page.goto("/gestion/");await loadDemo(page);await expect(page.getByText("Modo de prueba disponible")).toBeVisible();await page.evaluate(()=>navigator.serviceWorker.ready);await page.goto("/gestion/clientes.html");await expect(page.getByText("Ana Pérez")).toBeVisible();await context.setOffline(true);await page.reload();await expect(page.getByText("Ana Pérez")).toBeVisible();});
test("permite registrar un cobro local sin Internet",async({page,context})=>{await page.goto("/gestion/");await loadDemo(page);await page.goto("/gestion/caja.html");await context.setOffline(true);await page.locator('select[name="type"]').selectOption("income");await page.locator('input[name="amount"]').fill("975");await page.locator('input[name="note"]').fill("Simulación offline");await page.getByRole("button",{name:"Guardar movimiento"}).click();await expect(page.getByText("Simulación offline")).toBeVisible();await page.reload();await expect(page.getByText("Simulación offline")).toBeVisible();});
test("separa las monedas en informes",async({page})=>{await page.goto("/gestion/");await loadDemo(page);await page.goto("/gestion/informes.html");await expect(page.getByRole("cell",{name:"CUP",exact:true})).toBeVisible();await expect(page.getByRole("cell",{name:"USD",exact:true})).toBeVisible();});

test("la vista previa no permite conectar datos reales",async({page})=>{await page.goto("/gestion/");await expect(page.getByRole("button",{name:"Iniciar sesión y comprobar conexión"})).toBeDisabled();await expect(page.getByText(/Vista previa aislada/)).toBeVisible();});

test("las tres entradas por perfil están separadas",async({page})=>{
 await page.goto("/gestion/clientas.html");
 await expect(page.getByRole("heading",{name:"Mi Flor de Loto"})).toBeVisible();
 await expect(page.getByRole("link",{name:"Web pública"})).toBeVisible();
 await expect(page.getByRole("link",{name:"Caja"})).toHaveCount(0);
 await page.goto("/gestion/app-equipo.html");
 await expect(page.getByRole("heading",{name:"Área de trabajo"})).toBeVisible();
 await expect(page.getByRole("link",{name:/Operaciones/}).first()).toBeVisible();
 await expect(page.getByRole("link",{name:"Caja"})).toHaveCount(0);
 await page.goto("/gestion/direccion.html");
 await expect(page.getByRole("heading",{name:"Inicio"})).toBeVisible();
 await expect(page.getByRole("link",{name:"Caja"})).toBeVisible();
});
test("FL Equipo registra una operación en almacenamiento local",async({page})=>{
 await page.goto("/gestion/direccion.html");
 await loadDemo(page);
 await page.goto("/gestion/app-equipo.html");
 await page.goto("/gestion/operaciones.html");
 await page.locator('select[name="client"]').selectOption({index:1});
 await page.locator('select[name="service"]').selectOption({index:1});
 await page.locator('input[name="start"]').fill("09:00");
 await page.getByRole("button",{name:"Guardar inicio"}).click();
 await expect(page.getByText("En curso")).toBeVisible();
 await page.locator('select[name="workOrder"]').selectOption({index:1});
 await page.locator('select[name="item"]').selectOption({index:1});
 await page.locator('input[name="quantity"]').fill("1");
 await page.getByRole("button",{name:"Finalizar y guardar consumo"}).click();
 await expect(page.getByText("Finalizado")).toBeVisible();
});
