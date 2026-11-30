// Plataforma (fase 2): alta, ingreso, panel en la nube, aislamiento entre salones, seña con el MP de cada salón,
// aviso de pago y plan vencido. Usa la base en memoria (misma interfaz que Supabase) y un ASSETS falso.
import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { atender } from "../servidor/worker.mjs";
import { baseMemoria } from "../servidor/base.mjs";
import Q from "../cotizador.js";

const ORIGEN = "https://salones.test";
const fetchReal = globalThis.fetch;
const ADMIN = readFileSync(new URL("../admin.html", import.meta.url), "utf8");
const ASSETS = {
  fetch: async (req) => {
    const ruta = new URL(req.url).pathname;
    return new Response(ruta === "/admin.html" ? ADMIN : `asset ${ruta}`, { headers: { "Content-Type": "text/html" } });
  },
};

function entorno(extra = {}) {
  return { ASSETS, __base: baseMemoria(), AUTH_SECRET: "secreto-de-prueba", __ip: `10.0.0.${Math.floor(Math.random() * 250)}-${Math.random()}`, ...extra };
}
function pedir(env, ruta, { metodo = "GET", cuerpo, cookie, cabeceras = {}, crudo } = {}) {
  const h = { "x-salon": "1", origin: ORIGEN, "cf-connecting-ip": env.__ip, ...cabeceras };
  if (cookie) h.cookie = cookie;
  if (cuerpo !== undefined && !crudo) h["content-type"] = "application/json";
  return atender(new Request(ORIGEN + ruta, { method: metodo, headers: h, body: crudo || (cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined) }), env);
}
const cookieDe = (r) => (r.headers.get("set-cookie") || "").split(";")[0];
const alta = (env, extra = {}) =>
  pedir(env, "/api/registro", { metodo: "POST", cuerpo: { nombre: "Quinta Los Aromos", ciudad: "Córdoba", whatsapp: "5493511234567", email: "aromos@ejemplo.com", password: "clave1234", acepto: true, ...extra } });

function fechaLibre(dias = 40) {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return Q.isoDe(d);
}
async function configDe(env, slug) {
  const js = await (await pedir(env, `/${slug}/config.js`)).text();
  const sandbox = {};
  new Function("window", js + "\nwindow.C = SALON_CONFIG;")(sandbox);
  return sandbox.C;
}
async function panelDe(env, slug, cookie) {
  const html = await (await pedir(env, `/${slug}/admin`, { cookie })).text();
  const m = html.match(/window\.PANEL_NUBE = (.*?);<\/script>/);
  return JSON.parse(m[1]);
}

test.afterEach(() => {
  globalThis.fetch = fetchReal;
});

test("alta: crea el salón con prueba gratis, sesión y web propia", async () => {
  const env = entorno();
  const r = await alta(env);
  assert.equal(r.status, 201);
  const d = await r.json();
  assert.equal(d.slug, "quinta-los-aromos");
  assert.match(r.headers.get("set-cookie"), /HttpOnly; SameSite=Lax/);
  const dias = (new Date(d.prueba_hasta) - Date.now()) / 86400000;
  assert.ok(dias > 13 && dias <= 14);
  const c = await configDe(env, "quinta-los-aromos");
  assert.equal(c.marca.nombre, "Quinta Los Aromos");
  assert.equal(c.marca.whatsapp, "5493511234567");
  assert.equal(c.demo.activa, false);
  assert.equal(c.pagos.sena.activa, false, "sin Mercado Pago del salón no se ofrece seña");
});

test("alta: valida datos, direcciones reservadas o repetidas y pedidos de otra página", async () => {
  const env = entorno();
  assert.equal((await alta(env, { slug: "api" })).status, 400);
  assert.equal((await alta(env, { whatsapp: "123" })).status, 400);
  assert.equal((await alta(env, { acepto: false })).status, 400);
  assert.equal((await alta(env, { password: "corta" })).status, 400);
  assert.equal((await alta(env)).status, 201);
  const otra = await alta(env, { email: "otro@ejemplo.com" });
  assert.equal(otra.status, 409);
  assert.equal((await otra.json()).campo, "slug");
  assert.equal((await alta(env, { slug: "otro-salon" })).status, 409, "email repetido");
  const ajena = await pedir(env, "/api/registro", { metodo: "POST", cuerpo: {}, cabeceras: { origin: "https://malo.test" } });
  assert.equal(ajena.status, 403);
});

test("ingreso: contraseña mala no entra; buena da sesión; sin sesión el panel manda a ingresar", async () => {
  const env = entorno();
  await alta(env);
  const mala = await pedir(env, "/api/ingresar", { metodo: "POST", cuerpo: { email: "aromos@ejemplo.com", password: "otra-cosa" } });
  assert.equal(mala.status, 401);
  const buena = await pedir(env, "/api/ingresar", { metodo: "POST", cuerpo: { email: "AROMOS@ejemplo.com", password: "clave1234" } });
  assert.equal(buena.status, 200);
  const sin = await pedir(env, "/quinta-los-aromos/admin");
  assert.equal(sin.status, 302);
  assert.match(sin.headers.get("location"), /\/ingresar\?salon=quinta-los-aromos/);
  const nube = await panelDe(env, "quinta-los-aromos", cookieDe(buena));
  assert.equal(nube.slug, "quinta-los-aromos");
  assert.equal(nube.cuenta.activa, true);
});

test("panel: guarda en la nube, la web usa los precios nuevos y avisa si hubo cambios de otro lado", async () => {
  const env = entorno();
  const cookie = cookieDe(await alta(env));
  const nube = await panelDe(env, "quinta-los-aromos", cookie);
  const datos = nube.datos;
  datos.espacios[0].turnos[1].valor = 25000;
  datos.salon.tema = "oscuro";
  datos.hero = "data:image/png;base64,AAAA"; // nunca fotos pegadas como texto
  datos.galeria.push({ src: "https://otro-sitio.test/x.jpg", categoria: "salon", alt: "x" });
  const r = await pedir(env, "/quinta-los-aromos/api/panel", { metodo: "PUT", cuerpo: { datos, version: nube.version }, cookie });
  assert.equal(r.status, 200);
  const c = await configDe(env, "quinta-los-aromos");
  assert.equal(c.espacios[0].turnos[1].valor, 25000);
  assert.equal(c.tema, "oscuro");
  assert.match(c.marca.hero.imagen, /^img\/demo\//);
  assert.ok(!c.galeria.fotos.some((f) => /otro-sitio/.test(f.src)));
  const viejo = await pedir(env, "/quinta-los-aromos/api/panel", { metodo: "PUT", cuerpo: { datos, version: nube.version }, cookie });
  assert.equal(viejo.status, 409);
  assert.ok((await viejo.json()).datos);
});

test("aislamiento: un salón no puede tocar el panel ni las fotos de otro", async () => {
  const env = entorno();
  await alta(env);
  const otro = cookieDe(await alta(env, { nombre: "Salón Luna", email: "luna@ejemplo.com" }));
  const r = await pedir(env, "/quinta-los-aromos/api/panel", { metodo: "PUT", cuerpo: { datos: {}, version: 1 }, cookie: otro });
  assert.equal(r.status, 401);
  const f = await pedir(env, "/quinta-los-aromos/api/foto", { metodo: "POST", crudo: new Uint8Array([0xff, 0xd8, 1, 2]), cabeceras: { "content-type": "image/jpeg" }, cookie: otro });
  assert.equal(f.status, 401);
  const admin = await pedir(env, "/quinta-los-aromos/admin", { cookie: otro });
  assert.equal(admin.status, 302);
});

test("fotos: solo imágenes de verdad, guardadas en la carpeta del salón", async () => {
  const env = entorno();
  const cookie = cookieDe(await alta(env));
  const mala = await pedir(env, "/quinta-los-aromos/api/foto", { metodo: "POST", crudo: new TextEncoder().encode("<script>"), cabeceras: { "content-type": "image/png" }, cookie });
  assert.equal(mala.status, 400);
  const jpg = new Uint8Array(200).fill(7);
  jpg[0] = 0xff;
  jpg[1] = 0xd8;
  const ok = await pedir(env, "/quinta-los-aromos/api/foto", { metodo: "POST", crudo: jpg, cabeceras: { "content-type": "image/jpeg" }, cookie });
  assert.equal(ok.status, 201);
  const { src } = await ok.json();
  const nube = await panelDe(env, "quinta-los-aromos", cookie);
  assert.ok(src.startsWith(`/fotos-memoria/`));
  nube.datos.hero = src;
  await pedir(env, "/quinta-los-aromos/api/panel", { metodo: "PUT", cuerpo: { datos: nube.datos, version: nube.version }, cookie });
  assert.equal((await configDe(env, "quinta-los-aromos")).marca.hero.imagen, src);
});

test("seña: cobra con el Mercado Pago del salón y recalcula con SUS precios", async () => {
  const env = entorno();
  const cookie = cookieDe(await alta(env));
  const tok = await pedir(env, "/quinta-los-aromos/api/cuenta", { metodo: "POST", cuerpo: { accion: "mp_token", valor: "APP_USR-1234567890-abcdefghijklmnopqrst" }, cookie });
  assert.equal(tok.status, 200);
  const nube = await panelDe(env, "quinta-los-aromos", cookie);
  nube.datos.espacios[0].turnos[1].valor = 30000;
  await pedir(env, "/quinta-los-aromos/api/panel", { metodo: "PUT", cuerpo: { datos: nube.datos, version: nube.version }, cookie });

  let enviado;
  globalThis.fetch = async (url, op) => {
    enviado = { url, auth: op.headers.Authorization, cuerpo: JSON.parse(op.body) };
    return new Response(JSON.stringify({ id: "pref1", init_point: "https://mp.test/pagar" }));
  };
  const seleccion = { espacio: "salon", fecha: fechaLibre(), turno: "noche", personas: 50, items: {} };
  const r = await pedir(env, "/quinta-los-aromos/api/crear-pago", { metodo: "POST", cuerpo: { seleccion, total: 1 } });
  assert.equal(r.status, 200);
  assert.equal(enviado.auth, "Bearer APP_USR-1234567890-abcdefghijklmnopqrst");
  const config = await configDe(env, "quinta-los-aromos");
  assert.equal(enviado.cuerpo.items[0].unit_price, Q.cotizar(config, seleccion).sena);
  assert.ok(enviado.cuerpo.items[0].unit_price >= 30000 * 50 * 0.2);
  assert.match(enviado.cuerpo.notification_url, /\/api\/mp\/sena\?s=/);
  assert.match(enviado.cuerpo.back_urls.success, /\/quinta-los-aromos\/\?pago=approved/);
});

test("aviso de pago: la seña aprobada crea el evento «Señado» una sola vez y bloquea la fecha", async () => {
  const env = entorno();
  const cookie = cookieDe(await alta(env));
  await pedir(env, "/quinta-los-aromos/api/cuenta", { metodo: "POST", cuerpo: { accion: "mp_token", valor: "APP_USR-1234567890-abcdefghijklmnopqrst" }, cookie });
  const fecha = fechaLibre(50);
  let pref;
  globalThis.fetch = async (url, op) => {
    if (/checkout\/preferences/.test(url)) {
      pref = JSON.parse(op.body);
      return new Response(JSON.stringify({ id: "pref1", init_point: "https://mp.test/pagar" }));
    }
    if (/v1\/payments\/777/.test(url)) {
      return new Response(JSON.stringify({ id: 777, status: "approved", external_reference: pref.external_reference, transaction_amount: pref.items[0].unit_price, payer: { first_name: "Lucía", last_name: "Paz" } }));
    }
    return new Response("{}", { status: 404 });
  };
  await pedir(env, "/quinta-los-aromos/api/crear-pago", { metodo: "POST", cuerpo: { seleccion: { espacio: "parque", fecha, turno: "noche", personas: 80 } } });
  const salon = await env.__base.salonPorSlug("quinta-los-aromos");
  for (let i = 0; i < 2; i++) {
    const w = await pedir(env, `/api/mp/sena?s=${salon.id}`, { metodo: "POST", cuerpo: { type: "payment", data: { id: "777" } } });
    assert.equal(w.status, 200);
  }
  const fila = await env.__base.salonPorSlug("quinta-los-aromos");
  const evs = fila.datos.eventos.filter((e) => e.id === "mp777");
  assert.equal(evs.length, 1);
  assert.equal(evs[0].estado, "senado");
  assert.equal(evs[0].cliente, "Lucía Paz");
  assert.ok((await configDe(env, "quinta-los-aromos")).fechasOcupadas.includes(fecha));
});

test("plan: sin pagar al terminar la prueba la web queda en pausa, el panel sigue abierto", async () => {
  const env = entorno();
  const cookie = cookieDe(await alta(env));
  const s = await env.__base.salonPorSlug("quinta-los-aromos");
  await env.__base.actualizarSalon(s.id, { prueba_hasta: new Date(Date.now() - 1000).toISOString() });
  const web = await (await pedir(env, "/quinta-los-aromos/")).text();
  assert.match(web, /Volvemos pronto/);
  const pago = await pedir(env, "/quinta-los-aromos/api/crear-pago", { metodo: "POST", cuerpo: { seleccion: {} } });
  assert.equal(pago.status, 403);
  const nube = await panelDe(env, "quinta-los-aromos", cookie);
  assert.equal(nube.cuenta.activa, false);
  const sus = await pedir(env, "/quinta-los-aromos/api/cuenta", { metodo: "POST", cuerpo: { accion: "suscribir" }, cookie });
  assert.equal(sus.status, 503, "sin PLATAFORMA_MP_TOKEN avisa que los pagos no están habilitados");
});

test("cambiar la contraseña cierra las otras sesiones", async () => {
  const env = entorno();
  const vieja = cookieDe(await alta(env));
  const r = await pedir(env, "/quinta-los-aromos/api/cuenta", { metodo: "POST", cuerpo: { accion: "password", actual: "clave1234", nueva: "nueva-clave-99" }, cookie: vieja });
  assert.equal(r.status, 200);
  assert.equal((await pedir(env, "/quinta-los-aromos/admin", { cookie: vieja })).status, 302);
  assert.equal((await pedir(env, "/quinta-los-aromos/admin", { cookie: cookieDe(r) })).status, 200);
});

test("la demo de la raíz sigue igual y la seña de la demo sigue en «modo demo»", async () => {
  const env = entorno();
  assert.equal(await (await pedir(env, "/")).text(), "asset /");
  const r = await pedir(env, "/api/crear-pago", { metodo: "POST", cuerpo: { seleccion: { espacio: "salon", fecha: fechaLibre(), personas: 40 } } });
  assert.equal((await r.json()).codigo, "sin_token");
});
