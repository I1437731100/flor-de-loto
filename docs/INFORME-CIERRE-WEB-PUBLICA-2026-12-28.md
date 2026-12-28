# Informe de cierre funcional — Web pública Flor de Loto
**Fecha:** 28 de diciembre de 2026  
**Alcance:** puesta en marcha y validación de la página web pública. Las aplicaciones Android Clientas y Gestión quedan expresamente fuera de esta entrega.

## 1. Decisión
La web pública queda desplegada en producción y supera los recorridos públicos de navegación y consulta probados. Se considera **puesta en marcha funcional de la web**, con aceptación limitada a los recorridos efectivamente verificados. No se certifica todavía el envío y persistencia de una solicitud real de cita, ni la cobertura visual en un dispositivo móvil físico.

- Web pública: https://flor-de-loto-d0q.pages.dev/
- API pública: https://flor-de-loto-api.isnielbh88.workers.dev/
- PR de correcciones: https://github.com/I1437731100/flor-de-loto/pull/24
- Commit de producción de la corrección: `20fc2311fc8cf599e43a1f69ccea8145a2ff7f0c`
- Despliegue Cloudflare Pages: `2bca0a02-8436-43fb-883b-0757c53050aa` — estado `success`.

## 2. Correcciones publicadas
1. Eliminado el enlace duplicado «Beneficios» de la navegación principal.
2. Retirada la referencia rota a `fondo-loto-2.jpg`; el panel del modal de reserva utiliza un recurso visual ya incorporado en el sitio.
3. Retirado el enlace genérico a Facebook al no existir una URL oficial verificada del salón.
4. La guía flotante se oculta mientras la sección Contacto está visible para no tapar los controles.
5. El control del menú móvil expone `aria-expanded` y `aria-controls` y actualiza su estado al abrir/cerrar.

## 3. Validación de interfaz
La validación se realizó con navegador automatizado en modo público, sin iniciar sesión y sin introducir ni enviar datos personales.

| Recorrido | Resultado | Evidencia |
|---|---|---|
| Carga de portada y renderizado | Aprobado | https://flor-de-loto-d0q.pages.dev/ |
| Navegación principal y anclas | Aprobado | Servicios, Galería, Experiencia, Beneficios, Contacto y Sala VIP |
| Servicios y selector de reserva | Aprobado | 71 servicios recibidos desde la API |
| Galería, filtros y visor | Aprobado | Filtros y lightbox interactivos en la web |
| Modal público de reserva | Aprobado en apertura/cierre | Formulario accesible sin login; no se envió |
| Panel visual del modal | Aprobado | Sin solicitud a `fondo-loto-2.jpg` ni hueco vacío en preview |
| Contacto y guía flotante | Aprobado | Guía oculta al entrar en Contacto |
| WhatsApp e Instagram | Aprobado | Enlaces del salón verificados |
| Enlace Facebook genérico | Corregido | Ausente en el despliegue inmutable y en la URL estable con cache-buster |
| Viewport móvil físico/emulado | No probado | La herramienta de QA no permitió cambiar el viewport |

La versión estable se comparó con el despliegue inmutable de producción usando `?closeout=20fc2311`; ambos sirvieron el mismo contenido corregido. La primera lectura automatizada que encontró el Facebook genérico fue una observación inconsistente con el contenido servido en la comparación posterior; se repitió la comprobación y quedó resuelta.

## 4. Validación de API en producción (solo GET)
| Endpoint | Resultado | Observación |
|---|---|---|
| `GET /health` | Aprobado | `ok=true`, base de datos `connected` |
| `GET /public/services` | Aprobado | 71 servicios activos con nombre y precio |
| `GET /public/site` | JSON válido, contenido incompleto | Solo `business_name` tiene valor; teléfono, WhatsApp, Instagram, dirección y horarios llegan como `null`. La web muestra estos datos desde su contenido estático local. |
| `GET /public/gallery` | JSON válido, sin contenido | Devuelve `photos: []`; la galería visible utiliza recursos estáticos externos. |

## 5. Límites de aceptación
- El formulario está disponible y la interfaz de reserva abre/cierra correctamente. El código envía la solicitud a `POST /public/booking-requests` y diferencia entre registro exitoso y fallo, con alternativa de contacto por WhatsApp. **No se ejecutó un POST en producción**, por lo que la persistencia de una solicitud real queda pendiente de una prueba controlada.
- La agenda muestra «Por consultar»; no se presenta disponibilidad en tiempo real ni se confirma una cita automáticamente.
- El contenido del endpoint público de configuración y el catálogo de galería API están incompletos, como se detalla arriba.
- No se pudo medir la experiencia en viewport móvil mediante la herramienta disponible. El código conserva reglas responsive y menú móvil, pero eso no equivale a una prueba en dispositivo real.
- La observabilidad de logs y trazas del Worker aparece desactivada; no se cambió para evitar alterar la configuración operativa sin necesidad.
- No se validaron métricas Lighthouse/Core Web Vitals ni auditoría completa de accesibilidad.

## 6. Seguridad e integridad de datos
- No se enviaron formularios de reserva.
- No se crearon cuentas, reservas ni solicitudes de prueba en producción.
- No se ejecutaron escrituras ni migraciones sobre D1 de producción.
- No se modificaron secretos, credenciales ni permisos.
- No se desplegaron ni distribuyeron APKs.

## 7. Estado final
**Web pública desplegada y operativa para consulta, navegación, catálogo de servicios, galería, contacto y apertura del formulario de solicitud.** El primer cierre funcional de la web queda realizado con las limitaciones explícitas de la sección 5. La compilación, integración y distribución de las aplicaciones Android permanecen aplazadas y no condicionan esta entrega web.
