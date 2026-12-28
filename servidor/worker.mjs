// Worker de Cloudflare: la demo (Salón Aurora) en la raíz, y la plataforma de salones.
//   /                       demo con franja "tu marca acá" (config.js tal cual)
//   /admin.html             panel de la demo (guarda en el navegador)
//   /registro, /ingresar    alta y entrada de los dueños
//   /<salon>/               web de cada salón (config armada en el servidor con lo de su panel)
//   /<salon>/admin          panel del salón (con sesión; guarda en Supabase)
//   /<salon>/api/...        guardar panel, subir fotos, cuenta y plan, seña
//   /api/crear-pago         seña de la demo (MP_ACCESS_TOKEN opcional; sin él, "Modo demo")
//   /api/mp/sena            aviso de Mercado Pago cuando se paga una seña
//   /api/plataforma/...     aviso de la suscripción y lista de salones para Walter
import crearPagoDemo from "../netlify/functions/crear-pago.js";
import * as PL from "./plataforma.mjs";
import { crearBase } from "./base.mjs";

const HTML = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" };
// Lo que se puede pedir desde /<salon>/... (se sirve el mismo archivo de la raíz)
const ARCHIVO_PUBLICO = /^(?:(?:app|cotizador|panel-datos|iconos|admin)\.js|(?:style|admin)\.css|img\/[\w./-]+\.(?:webp|jpg|jpeg|png|svg|ico))$/;

async function asset(env, request, ruta) {
  const u = new URL(request.url);
  u.pathname = ruta;
  u.search = "";
  let r = await env.ASSETS.fetch(new Request(u, { headers: request.headers }));
  if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
    r = await env.ASSETS.fetch(new Request(new URL(r.headers.get("location"), u), { headers: request.headers }));
  }
  return r;
}

const paraScript = (datos) => JSON.stringify(datos).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const escHtml = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

async function demoCrearPago(request, env, url) {
  if (env.MP_ACCESS_TOKEN) process.env.MP_ACCESS_TOKEN = env.MP_ACCESS_TOKEN;
  else delete process.env.MP_ACCESS_TOKEN;
  const r = await crearPagoDemo.handler({
    httpMethod: request.method,
    body: request.method === "POST" ? (await request.text()).slice(0, 20000) : "",
    headers: { origin: request.headers.get("origin") || "", host: url.host },
  });
  return new Response(r.body, { status: r.statusCode, headers: r.headers });
}

// Página simple con el estilo de la plataforma (salón pausado o inexistente)
function pagina(titulo, cuerpo, status = 200) {
  return new Response(
    `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${escHtml(titulo)}</title>` +
      `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Caveat:wght@600&family=Manrope:wght@400;600;700&display=swap"><link rel="stylesheet" href="/plataforma.css"></head>` +
      `<body class="pla pla-simple"><main class="pla-tarjeta pla-centro"><span class="pla-banderines" aria-hidden="true"></span>${cuerpo}</main></body></html>`,
    { status, headers: HTML }
  );
}

async function webSalon(request, env, url, salon, resto) {
  if (resto === "" || resto === "index.html") {
    if (!PL.activa(salon)) {
      return pagina(salon.nombre, `<p class="pla-sobre">Volvemos pronto</p><h1>${escHtml(salon.nombre)}</h1><p>La web de este salón está en pausa por unos días. Mientras tanto podés escribirle directo.</p>` +
        (salon.whatsapp ? `<a class="pla-btn wa" href="https://wa.me/${escHtml(salon.whatsapp)}" rel="noopener">Escribir por WhatsApp</a>` : ""), 200);
    }
    const r = await asset(env, request, "/");
    return new Response(r.body, { status: r.status, headers: { ...HTML, "Cache-Control": "no-cache" } });
  }
  if (resto === "config.js") {
    const base = url.searchParams.get("base") === "1";
    const config = base ? PL.configBase() : PL.configPublica(salon);
    const js = `window.SALON_NUBE = ${paraScript({ slug: salon.slug })};\nvar SALON_CONFIG = ${paraScript(config)};\n`;
    return new Response(js, { headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" } });
  }
  if (resto === "admin" || resto === "admin.html" || resto === "admin/") {
    if (resto !== "admin") return Response.redirect(`${url.origin}/${salon.slug}/admin`, 302);
    const base = crearBase(env);
    const yo = await PL.salonDeSesion(request, env, base);
    if (!yo || yo.id !== salon.id) return Response.redirect(`${url.origin}/ingresar?salon=${encodeURIComponent(salon.slug)}`, 302);
    const r = await asset(env, request, "/admin.html");
    let html = await r.text();
    const nube = { slug: yo.slug, datos: yo.datos, version: yo.version, cuenta: PL.cuentaDe(yo, env, url.origin) };
    html = html
      .replace("<script>window.ES_PANEL = true;</script>", `<script>window.ES_PANEL = true; window.PANEL_NUBE = ${paraScript(nube)};</script>`)
      .replace('<script src="config.js"></script>', '<script src="config.js?base=1"></script>');
    return new Response(html, { headers: { ...HTML, "X-Frame-Options": "DENY" } });
  }
  if (resto.startsWith("api/")) {
    const ruta = resto.slice(4);
    if (ruta === "crear-pago") return PL.crearSena(request, env, url, salon);
    return PL.apiPanel(ruta, request, env, url, salon);
  }
  if (ARCHIVO_PUBLICO.test(resto)) return asset(env, request, "/" + resto);
  return Response.redirect(`${url.origin}/${salon.slug}/`, 302);
}

export async function atender(request, env) {
  const url = new URL(request.url);
  const p = url.pathname;

  if (p === "/api/crear-pago") return demoCrearPago(request, env, url);
  if (p === "/api/registro" && request.method === "POST") return PL.registro(request, env, url);
  if (p === "/api/ingresar" && request.method === "POST") return PL.ingresar(request, env, url);
  if (p === "/api/salir" && request.method === "POST") return PL.salir(url);
  if (p === "/api/mp/sena") return PL.webhookSena(request, env, url);
  if (p === "/api/plataforma/mp-webhook") return PL.webhookPlan(request, env, url);
  if (p === "/api/plataforma/salones") return PL.listado(request, env);
  if (p === "/api/plataforma/estado") return PL.json({ alta: !!crearBase(env), base: (await crearBase(env)?.probar?.()) || null, pagos: !!env.PLATAFORMA_MP_TOKEN, dias_prueba: PL.DIAS_PRUEBA, precio: Number(env.PLAN_PRECIO) || 49900 });
  if (p.startsWith("/api/")) return PL.json({ error: "No existe" }, 404);

  // Fotos de la base en memoria (solo para probar en la compu)
  if (p.startsWith("/fotos-memoria/") && env.BASE_MEMORIA === "1") {
    const f = crearBase(env)._fotos?.get(p.slice("/fotos-memoria/".length));
    return f ? new Response(f.bytes, { headers: { "Content-Type": f.tipo } }) : new Response("", { status: 404 });
  }

  const m = p.match(/^\/([a-z0-9-]{3,30})(\/(.*))?$/);
  if (m && PL.SLUG_OK.test(m[1]) && !PL.RESERVADOS.has(m[1])) {
    const base = crearBase(env);
    const salon = base && (await base.salonPorSlug(m[1]));
    if (salon) {
      if (m[2] === undefined) return Response.redirect(`${url.origin}/${salon.slug}/`, 301);
      return webSalon(request, env, url, salon, m[3] || "");
    }
  }
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env) {
    try {
      return await atender(request, env);
    } catch (e) {
      console.error("Error:", e?.stack || e);
      return PL.json({ error: "Algo falló de nuestro lado. Probá de nuevo en un rato." }, 500);
    }
  },
};
