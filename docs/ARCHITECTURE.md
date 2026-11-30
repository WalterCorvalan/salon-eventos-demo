# Arquitectura

## 01 Visión general
Un solo Worker de Cloudflare atiende dos cosas:
- **La demo** (Salón Aurora) en `/`, igual que siempre: `config.js` + panel en `/admin.html` que guarda en el navegador.
- **La plataforma** (fase 2): cada salón se registra solo en `/registro`, tiene su web en `/<salon>/` y su panel en `/<salon>/admin`. Sus datos viven en Supabase (proyecto AppsYa, schema `salon`); paga el plan por Mercado Pago (suscripción a la cuenta de Walter) y cobra sus señas con **su** Mercado Pago.

Navegador → Worker (`servidor/worker.mjs`) → Supabase (API REST con la clave secreta) / Mercado Pago (API REST). Sin SDKs: todo con `fetch`.

## 02 Stack
| Área | Herramienta | Costo |
|---|---|---|
| Frontend | HTML, CSS y JavaScript sin framework ni build | gratis |
| Configuración del cliente | `config.js` (un archivo por cliente) | gratis |
| Lógica de precios | `cotizador.js` (mismo archivo en navegador y servidor) | gratis |
| Pagos | Mercado Pago Checkout Pro vía API REST (sin SDK) | comisión de MP, la paga el cliente |
| Funciones | `worker.js` en Cloudflare Workers (reusa la función de Netlify) | gratis (100.000 pedidos/día) |
| Deploy | Cloudflare Workers (uso comercial gratis); Netlify queda como alternativa | USD 0 |
| Fotos demo | Fotos reales con licencia libre (CC0 / Unsplash) en `img/demo/`, ver `img/demo/CREDITOS.md` | gratis |
| Íconos | Lucide (ISC) copiados en `iconos.js` | gratis, sin dependencias |
| Panel del dueño | `admin.html` + `admin.js` + `admin.css`; datos en `panel-datos.js` (demo: `localStorage`; salón real: Supabase) | gratis |
| Base de datos | Supabase, proyecto AppsYa, schema `salon` (`supabase/001_salon.sql`), RLS sin políticas: solo el Worker con la clave secreta | gratis (plan free, compartido) |
| Fotos de cada salón | Supabase Storage, bucket público `salon-fotos/<id del salón>/` (las achica el navegador antes de subir, máx. 1,5 MB) | gratis hasta 1 GB |
| Sesiones | Cookie HttpOnly firmada (HMAC) + contraseñas PBKDF2, con WebCrypto (`servidor/sesion.mjs`) | gratis |
| Cobro del plan | Suscripción de Mercado Pago (`preapproval`) a la cuenta de la plataforma, ARS 49.900/mes, 14 días gratis | comisión de MP |
| Tests | `node --test` (sin dependencias) | gratis |

## 03 Estructura de carpetas
```
index.html            esqueleto; todo el contenido sale de config.js
config.js             TODOS los datos del cliente (marca, espacios, precios, fechas, módulos)
cotizador.js          cálculo puro del presupuesto (navegador + Node)
app.js                arma la página y maneja el cotizador
panel-datos.js        datos del panel (navegador + Node): estado inicial, eventos demo, aplicar() sobre la config
admin.html/js/css     panel del dueño: inicio, eventos, menú y precios, fotos
style.css             estilos + 3 temas por variables CSS
img/demo/             imágenes ficticias de la demo (reemplazar por las del cliente)
netlify/functions/    crear-pago.js (seña con Mercado Pago)
netlify.toml          redirección /api/crear-pago → función (si se usa Netlify)
worker.js             entrada del Worker (reexporta servidor/worker.mjs)
servidor/             Worker: rutas (worker.mjs), plataforma (alta, panel, plan, señas), base (Supabase o memoria), sesiones, seña
supabase/             migraciones del schema "salon" (se corren en el SQL Editor de Supabase)
registro.html, ingresar.html, plataforma.css/js   alta y entrada de los dueños
wrangler.jsonc        configuración de Cloudflare
.assetsignore         lo que NO se publica (docs, tests, archivos internos)
tests/                tests del cotizador
docs/                 PRD, diseño y arquitectura
```

## 04 Flujo de datos
1. La página carga `config.js`, `cotizador.js` y `app.js`; `app.js` dibuja todo desde la config.
2. El cliente elige espacio, fecha, turno, invitados y adicionales; `cotizar(config, seleccion)` devuelve líneas y total.
3. "Enviar por WhatsApp" abre `wa.me` con el presupuesto en texto.
4. "Señar" manda la **selección** (no el monto) a `/api/crear-pago`; la función recalcula con el mismo `cotizador.js` y `config.js`, valida fecha y cantidades, y crea la preferencia de Mercado Pago por el % de seña.
5. Panel: `admin.js` guarda los cambios en `localStorage` (`salon-panel-v1`); `panel-datos.js`, cargado después de `config.js` en la web, los aplica sobre `SALON_CONFIG` (precios, opciones, fotos, fechas tomadas por eventos señados/confirmados). Fase 2 en `docs/PANEL-FASE-2.md`.
6. Mercado Pago devuelve al sitio con `?pago=approved|pending|failure` y se muestra el aviso.

7. **Salón real:** `/<salon>/config.js` lo arma el Worker: plantilla (`config.js` sin franja demo) + lo de "Mi salón" (`estado.salon`) + precios, fotos y fechas tomadas del panel (`PanelDatos.aplicar`). El panel recibe sus datos en `window.PANEL_NUBE` y cada cambio hace `PUT /<salon>/api/panel` con la versión: si cambió desde otro lado (otra compu o una seña), responde 409 con lo último.
8. **Seña de un salón:** `POST /<salon>/api/crear-pago` recalcula con la config del salón y crea la preferencia con **su** token; guarda la fila en `salon.senas`. Mercado Pago avisa a `/api/mp/sena?s=<id>`: se consulta el pago con el token del salón y, si está aprobado, se suma el evento "Señado" (`salon.agregar_evento`, una sola vez por pago) y la fecha queda bloqueada.
9. **Plan:** `prueba` (14 días) → `activa` cuando Mercado Pago autoriza la suscripción (aviso en `/api/plataforma/mp-webhook` o al abrir el panel). Sin plan, la web muestra "Volvemos pronto" y el panel sigue abierto para pagar.

## 05 Crecimiento
- Bot de WhatsApp + CRM: módulo aparte (`modulos.bot`), se suma después.
- Fechas ocupadas desde Google Sheets o el panel: reemplazar `fechasOcupadas` por un fetch.
- No agregar herramientas ni servicios sin actualizar este archivo (y su costo).

## 06 Variables de entorno (secretos del Worker `salon-eventos`)
- `SUPABASE_URL` y `SUPABASE_SECRET_KEY` (clave secreta / service_role del proyecto AppsYa): sin ellas el alta dice "todavía no está habilitada" y la demo sigue andando.
- `PLATAFORMA_MP_TOKEN`: Access Token de Mercado Pago **de Walter** (cobra los planes). Sin él, el botón "Activar plan" avisa que los pagos no están habilitados.
- `PLATAFORMA_PASSWORD`: para ver la lista de salones en `GET /api/plataforma/salones` (encabezado `Authorization: Bearer ...`).
- Opcionales: `PLAN_PRECIO` (por defecto 49900), `AUTH_SECRET` (si falta, se genera uno y queda en `salon.ajustes_servidor`), `MP_ACCESS_TOKEN` (solo la seña de la demo).
- Webhook del plan en Mercado Pago (cuenta de Walter → Tus integraciones → Webhooks, evento "Planes y suscripciones"): `https://salon-eventos.waltercorvalan505.workers.dev/api/plataforma/mp-webhook`. Las señas no necesitan configurar nada: cada pago lleva su `notification_url`.
- Prueba local sin Supabase: `.dev.vars` con `BASE_MEMORIA=1` y `npx wrangler dev` (base en memoria, se borra al reiniciar).
