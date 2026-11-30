// Plataforma Salón Eventos: muchos salones en un mismo Worker, cada uno con su web en /<salon>/
// y su panel en /<salon>/admin. Venta 100 % automática:
// - El dueño se registra en /registro y arranca con DIAS_PRUEBA días gratis, con la plantilla lista.
// - Paga la suscripción mensual con Mercado Pago (cuenta de la plataforma, PLATAFORMA_MP_TOKEN).
// - Configura todo desde su panel (datos, fotos, espacios, precios, seña) y conecta SU Mercado Pago
//   para cobrar señas: la plata de las señas va directo al salón.
// - Sin plan activo la web muestra "volvemos pronto"; el panel sigue abierto para pagar.
import PLANTILLA from "../config.js";
import P from "../panel-datos.js";
import { prepararSena, crearPreferencia } from "./sena.js";
import { crearBase, Conflicto } from "./base.mjs";
import * as S from "./sesion.mjs";

export const DIAS_PRUEBA = 14;
const PRECIO_PLAN = 49900;
export const RESERVADOS = new Set([
  "api", "registro", "ingresar", "salir", "admin", "img", "docs", "demo", "plataforma", "www", "static", "assets", "servidor",
  "tests", "netlify", "fotos-memoria", "precios", "ayuda", "soporte", "login", "panel", "salon", "salones", "app", "web", "index",
]);
export const SLUG_OK = /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/;
const MAX_DATOS = 600 * 1024;
const MAX_FOTO = 1536 * 1024;

const precio = (env) => Number(env.PLAN_PRECIO) || PRECIO_PLAN;
const texto = (v, max) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max);
const SEGURIDAD = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" };

export function json(datos, status = 200, extra = {}) {
  return new Response(JSON.stringify(datos), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...SEGURIDAD, ...extra } });
}
const error = (status, mensaje, extra) => json({ error: mensaje, ...(extra || {}) }, status);

async function leerJson(request, max = 20000) {
  const t = await request.text();
  if (t.length > max) return null;
  try {
    const d = JSON.parse(t || "{}");
    return d && typeof d === "object" && !Array.isArray(d) ? d : null;
  } catch {
    return null;
  }
}

// ---------- Límite de intentos (por instancia del Worker; alcanza para frenar abusos simples) ----------
const intentos = new Map();
export function limite(clave, max, ventanaMs, ahora = Date.now()) {
  const lista = (intentos.get(clave) || []).filter((t) => ahora - t < ventanaMs);
  lista.push(ahora);
  intentos.set(clave, lista);
  if (intentos.size > 5000) intentos.clear();
  return lista.length > max;
}
const ip = (request) => request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "local";

// Los pedidos que cambian algo tienen que venir de esta misma web (evita que otra página use la sesión)
export function mismoOrigen(request, url) {
  if (request.headers.get("x-salon") !== "1") return false;
  const o = request.headers.get("origin");
  return !o || o === url.origin;
}

// ---------- Estado del plan ----------
export const activa = (s) => s.estado === "activa" || (s.estado === "prueba" && !!s.prueba_hasta && new Date(s.prueba_hasta) > new Date());
const diasQuedan = (s) => (s.prueba_hasta ? Math.max(0, Math.ceil((new Date(s.prueba_hasta) - Date.now()) / 86400000)) : 0);

// ---------- Config de cada salón ----------
// Base: la plantilla (config.js) sin la franja de demo ni datos de Salón Aurora que no sirven para otro salón
export function configBase() {
  const c = P.copia(PLANTILLA);
  c.demo = { activa: false };
  c.fechasOcupadas = [];
  c.marca.direccion = "";
  c.marca.instagram = "";
  c.marca.aliasTransferencia = "";
  c.marca.logo = "";
  return c;
}

export function configPublica(salon) {
  const c = P.aplicar(configBase(), salon.datos);
  // Sin el Mercado Pago del salón, el botón de seña no aparece (el cliente manda el presupuesto por WhatsApp)
  if (!salon.mp_token && c.pagos?.sena) c.pagos.sena.activa = false;
  return c;
}

export function salonInicial({ nombre, whatsapp, ciudad }) {
  return P.limpiarSalon({
    marca: { nombre, whatsapp, ciudad, mapaQuery: ciudad ? `${ciudad}, Argentina` : "", hero: { etiqueta: ciudad || "Salón de eventos" } },
  });
}

// ---------- Limpieza de lo que manda el panel ----------
const TIPOS_PRECIO = new Set(P.TIPOS_PRECIO.map((t) => t.id));
const ESTADOS = new Set(P.ESTADOS.map((e) => e.id));
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

// Recorta textos largos, saca valores raros y limita el tamaño (nada de funciones, profundidad acotada)
function podar(v, nivel = 0) {
  if (nivel > 7) return null;
  if (typeof v === "string") return v.slice(0, 400);
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "boolean" || v === null) return v;
  if (Array.isArray(v)) return v.slice(0, 400).map((x) => podar(x, nivel + 1));
  if (typeof v === "object") {
    const o = {};
    for (const k of Object.keys(v).slice(0, 60)) if (/^[\w-]{1,40}$/.test(k)) o[k] = podar(v[k], nivel + 1);
    return o;
  }
  return null;
}

const num = (v) => Math.max(0, Math.round(Number(v) || 0));

function limpiarPrecio(p) {
  p = p && typeof p === "object" ? p : {};
  const tipo = TIPOS_PRECIO.has(p.tipo) ? p.tipo : "consultar";
  const out = { tipo };
  if (["fijo", "por_persona", "por_cantidad", "por_persona_cantidad"].includes(tipo)) out.valor = num(p.valor);
  if (tipo === "por_cantidad") {
    out.unidad = texto(p.unidad, 20) || "unidad";
    out.max = Math.min(100, Math.max(1, num(p.max) || 10));
    if (p.sugerido) out.sugerido = Math.min(500, num(p.sugerido));
  }
  if (tipo === "por_turno") {
    out.valores = {};
    for (const [k, v] of Object.entries(p.valores || {}).slice(0, 12)) if (/^[\w-]{1,40}$/.test(k)) out.valores[k] = num(v);
  }
  return out;
}

export function limpiarDatos(salon, entrada, base) {
  const crudo = podar(entrada);
  if (!crudo || typeof crudo !== "object") return null;
  const e = P.normalizar(configBase(), crudo);
  e.adicionales = (Array.isArray(e.adicionales) ? e.adicionales : []).filter((c) => c && typeof c === "object").slice(0, 20).map((c) => ({
    ...c,
    id: texto(c.id, 40) || P.idNuevo("cat"),
    titulo: texto(c.titulo, 60) || "Opciones",
    nota: c.nota ? texto(c.nota, 160) : undefined,
    oculta: c.oculta === true,
    items: (Array.isArray(c.items) ? c.items : []).filter((it) => it && typeof it === "object").slice(0, 40).map((it) => ({
      ...it,
      id: texto(it.id, 40) || P.idNuevo("op"),
      nombre: texto(it.nombre, 60) || "Opción",
      desc: texto(it.desc, 120),
      icono: texto(it.icono, 30),
      precio: limpiarPrecio(it.precio),
      espacios: Array.isArray(it.espacios) ? it.espacios.map((x) => texto(x, 40)).filter(Boolean) : undefined,
      oculto: it.oculto === true,
      preseleccionado: it.preseleccionado === true,
      fijo: it.fijo === true,
    })),
  }));
  e.eventos = e.eventos.filter((ev) => ev && FECHA.test(ev.fecha)).slice(0, 3000).map((ev) => ({
    ...ev,
    id: texto(ev.id, 40) || P.idNuevo("ev"),
    nombre: texto(ev.nombre, 80),
    cliente: texto(ev.cliente, 80),
    telefono: texto(ev.telefono, 30),
    notas: texto(ev.notas, 400),
    estado: ESTADOS.has(ev.estado) ? ev.estado : "consulta",
    invitados: num(ev.invitados),
    total: num(ev.total),
    sena: num(ev.sena),
  }));
  // Fotos: solo las de la plantilla o las que subió este salón (nunca fotos pegadas como texto ni de otros sitios)
  const propias = base.prefijoFotos(salon.id);
  const ok = (src) => {
    const s = String(src || "");
    if (/^img\/demo\/[\w.-]+$/.test(s)) return s;
    if (s.startsWith(propias) && /^[\w.-]+$/.test(s.slice(propias.length))) return s;
    return "";
  };
  P.fotosDe(e, ok);
  if (!e.hero) e.hero = PLANTILLA.marca.hero.imagen;
  if (JSON.stringify(e).length > MAX_DATOS) return null;
  return e;
}

// ---------- Sesión ----------
let secretoGuardado = null;
async function secreto(env, base) {
  if (env.AUTH_SECRET) return env.AUTH_SECRET;
  if (!secretoGuardado) secretoGuardado = await base.ajuste("auth_secret", S.azar(32));
  return secretoGuardado;
}

export async function salonDeSesion(request, env, base) {
  const ses = await S.leerSesion(await secreto(env, base), S.leerCookie(request));
  if (!ses) return null;
  const s = await base.salonPorId(ses.s);
  return S.validarHuella(ses, s) ? s : null;
}

const segura = (url) => url.protocol === "https:";

function cuentaDe(s, env, origen) {
  return {
    slug: s.slug,
    nombre: s.nombre,
    email: s.email,
    estado: s.estado,
    activa: activa(s),
    prueba_hasta: s.prueba_hasta,
    dias_prueba: diasQuedan(s),
    precio: precio(env),
    pagos_listos: !!env.PLATAFORMA_MP_TOKEN,
    tiene_mp: !!s.mp_token,
    web: `${origen}/${s.slug}/`,
    soporte: PLANTILLA.demo?.whatsappVendedor || "",
  };
}

// ---------- Registro e ingreso (públicos) ----------
export function normalizarSlug(v) {
  return texto(v, 40).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30).replace(/-+$/, "");
}

export async function registro(request, env, url) {
  const base = crearBase(env);
  if (!base) return error(503, "El alta todavía no está habilitada. Escribinos por WhatsApp y te lo armamos.");
  if (!mismoOrigen(request, url)) return error(403, "Pedido no permitido");
  if (limite(`reg:${ip(request)}`, 10, 3600000)) return error(429, "Hiciste muchos intentos. Probá de nuevo en un rato.");
  const b = await leerJson(request);
  if (!b) return error(400, "Datos inválidos");
  const nombre = texto(b.nombre, 50);
  const slug = normalizarSlug(b.slug || nombre);
  const email = texto(b.email, 120).toLowerCase();
  const whatsapp = String(b.whatsapp || "").replace(/\D/g, "");
  const ciudad = texto(b.ciudad, 50);
  const password = String(b.password || "");
  if (nombre.length < 2) return error(400, "Escribí el nombre de tu salón", { campo: "nombre" });
  if (!SLUG_OK.test(slug) || RESERVADOS.has(slug)) return error(400, "Elegí otra dirección para tu web (3 letras o más, sin espacios)", { campo: "slug" });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return error(400, "Revisá el email", { campo: "email" });
  if (whatsapp.length < 10 || whatsapp.length > 15) return error(400, "Revisá el WhatsApp: con código de área, sin 0 ni 15 (ej: 5493511234567)", { campo: "whatsapp" });
  if (password.length < 8 || password.length > 200) return error(400, "La contraseña tiene que tener 8 caracteres o más", { campo: "password" });
  if (b.acepto !== true) return error(400, "Tenés que aceptar las condiciones", { campo: "acepto" });

  const ahora = new Date();
  const hasta = new Date(ahora.getTime() + DIAS_PRUEBA * 86400000);
  const salon = salonInicial({ nombre, whatsapp, ciudad });
  const datos = P.estadoInicial(configBase(), salon);
  let s;
  try {
    s = await base.crearSalon({
      slug, nombre, email, whatsapp, pass_hash: await S.hashPassword(password), datos, estado: "prueba", prueba_hasta: hasta.toISOString(),
    });
  } catch (e) {
    if (e instanceof Conflicto && e.campo === "slug") return error(409, "Esa dirección ya está en uso: probá con otra", { campo: "slug" });
    if (e instanceof Conflicto) return error(409, "Ya hay un salón con ese email. Entrá desde \"Ingresar\".", { campo: "email" });
    throw e;
  }
  const token = await S.crearSesion(await secreto(env, base), s);
  return json({ slug, admin: `/${slug}/admin`, web: `/${slug}/`, prueba_hasta: hasta.toISOString() }, 201, { "Set-Cookie": S.cookieSesion(token, segura(url)) });
}

export async function ingresar(request, env, url) {
  const base = crearBase(env);
  if (!base) return error(503, "El ingreso todavía no está habilitado.");
  if (!mismoOrigen(request, url)) return error(403, "Pedido no permitido");
  const b = await leerJson(request);
  if (!b) return error(400, "Datos inválidos");
  const email = texto(b.email, 120).toLowerCase();
  if (limite(`ing:${ip(request)}`, 10, 600000) || limite(`ing:${email}`, 8, 600000)) return error(429, "Muchos intentos. Esperá unos minutos y probá de nuevo.");
  const s = email && (await base.salonPorEmail(email));
  const ok = s && (await S.passwordCoincide(String(b.password || ""), s.pass_hash));
  if (!ok) return error(401, "El email o la contraseña no coinciden");
  const token = await S.crearSesion(await secreto(env, base), s);
  return json({ slug: s.slug, admin: `/${s.slug}/admin` }, 200, { "Set-Cookie": S.cookieSesion(token, segura(url)) });
}

export function salir(url) {
  return json({ ok: true }, 200, { "Set-Cookie": S.cookieBorrar(segura(url)) });
}

// ---------- API del panel de cada salón (con sesión) ----------
export async function apiPanel(ruta, request, env, url, salon) {
  const base = crearBase(env);
  const yo = await salonDeSesion(request, env, base);
  if (!yo || yo.id !== salon.id) return error(401, "Tu sesión se cerró. Ingresá de nuevo.", { codigo: "sesion" });
  if (request.method !== "GET" && !mismoOrigen(request, url)) return error(403, "Pedido no permitido");

  if (ruta === "panel" && request.method === "PUT") {
    const b = await leerJson(request, MAX_DATOS + 20000);
    if (!b || !b.datos) return error(413, "Hay demasiados datos para guardar de una vez.");
    const datos = limpiarDatos(yo, b.datos, base);
    if (!datos) return error(413, "Hay demasiados datos para guardar. Borrá algunas fotos o eventos viejos.");
    const version = await base.guardarDatos(yo.id, datos, b.version);
    if (!version) {
      const fresco = await base.salonPorId(yo.id);
      return error(409, "Hubo cambios desde otro lado (otra compu o una seña que entró). Cargamos lo último.", { datos: fresco.datos, version: fresco.version });
    }
    return json({ ok: true, version });
  }

  if (ruta === "foto" && request.method === "POST") {
    if (limite(`foto:${yo.id}`, 80, 600000)) return error(429, "Subiste muchas fotos seguidas. Esperá unos minutos.");
    const tipo = (request.headers.get("content-type") || "").split(";")[0];
    if (!["image/webp", "image/jpeg", "image/png"].includes(tipo)) return error(400, "La foto tiene que ser JPG, PNG o WebP");
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_FOTO) return error(413, "La foto es muy pesada");
    const firma = [...bytes.slice(0, 12)];
    const esWebp = firma[0] === 0x52 && firma[1] === 0x49 && firma[8] === 0x57 && firma[9] === 0x45;
    const esJpg = firma[0] === 0xff && firma[1] === 0xd8;
    const esPng = firma[0] === 0x89 && firma[1] === 0x50;
    if (!(esWebp || esJpg || esPng)) return error(400, "Ese archivo no es una foto");
    const ext = esWebp ? "webp" : esJpg ? "jpg" : "png";
    const ruta = `${yo.id}/${Date.now().toString(36)}-${S.azar(4)}.${ext}`;
    const src = await base.subirFoto(ruta, bytes, esWebp ? "image/webp" : esJpg ? "image/jpeg" : "image/png");
    return json({ src }, 201);
  }

  if (ruta === "cuenta" && request.method === "GET") {
    let s = yo;
    if (s.suscripcion_id && s.estado !== "activa") s = (await revisarSuscripcion(env, base, s.suscripcion_id)) || s;
    return json(cuentaDe(s, env, url.origin));
  }

  if (ruta === "cuenta" && request.method === "POST") {
    const b = await leerJson(request);
    if (!b) return error(400, "Datos inválidos");
    if (b.accion === "mp_token") {
      const tok = texto(b.valor, 200);
      if (tok && !/^(APP_USR|TEST)-[\w-]{20,}$/.test(tok)) return error(400, "Ese no parece un Access Token de Mercado Pago (empieza con APP_USR-)");
      await base.actualizarSalon(yo.id, { mp_token: tok || null });
      return json({ ok: true, tiene_mp: !!tok });
    }
    if (b.accion === "password") {
      if (!(await S.passwordCoincide(String(b.actual || ""), yo.pass_hash))) return error(400, "La contraseña actual no es correcta", { campo: "actual" });
      const nueva = String(b.nueva || "");
      if (nueva.length < 8 || nueva.length > 200) return error(400, "La contraseña nueva tiene que tener 8 caracteres o más", { campo: "nueva" });
      const s = await base.actualizarSalon(yo.id, { pass_hash: await S.hashPassword(nueva) });
      const token = await S.crearSesion(await secreto(env, base), s);
      return json({ ok: true }, 200, { "Set-Cookie": S.cookieSesion(token, segura(url)) });
    }
    if (b.accion === "suscribir") return suscribir(env, base, yo, url.origin);
    return error(400, "Acción desconocida");
  }

  return error(404, "No existe");
}

// ---------- Suscripción mensual (Mercado Pago, cuenta de la plataforma) ----------
async function suscribir(env, base, s, origen) {
  if (!env.PLATAFORMA_MP_TOKEN) return error(503, "Los pagos todavía no están habilitados. Escribinos y lo activamos a mano.");
  const r = await fetch("https://api.mercadopago.com/preapproval", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.PLATAFORMA_MP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      reason: `Salón Eventos · ${s.nombre}`.slice(0, 60),
      external_reference: s.slug,
      payer_email: s.email,
      back_url: `${origen}/${s.slug}/admin?plan=1#salon`,
      auto_recurring: { frequency: 1, frequency_type: "months", transaction_amount: precio(env), currency_id: "ARS" },
      status: "pending",
    }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.init_point) {
    console.error("Mercado Pago preapproval:", r.status, d.message);
    return error(502, "Mercado Pago no respondió. Probá de nuevo en un rato.");
  }
  await base.actualizarSalon(s.id, { suscripcion_id: d.id });
  return json({ url: d.init_point });
}

// Mercado Pago es la fuente de verdad: se consulta la suscripción con la clave propia
async function revisarSuscripcion(env, base, id) {
  if (!env.PLATAFORMA_MP_TOKEN || !/^[\w-]{6,64}$/.test(String(id))) return null;
  const r = await fetch(`https://api.mercadopago.com/preapproval/${id}`, { headers: { Authorization: `Bearer ${env.PLATAFORMA_MP_TOKEN}` } });
  if (!r.ok) return null;
  const sus = await r.json();
  const slug = String(sus.external_reference || "");
  const s = SLUG_OK.test(slug) && (await base.salonPorSlug(slug));
  if (!s) return null;
  let estado = s.estado;
  if (sus.status === "authorized") estado = "activa";
  else if (["paused", "cancelled"].includes(sus.status) && s.estado === "activa") estado = "vencida";
  return base.actualizarSalon(s.id, { estado, suscripcion_id: sus.id });
}

// Aviso de Mercado Pago (suscripción): no se confía en el cuerpo, se vuelve a consultar
export async function webhookPlan(request, env, url) {
  const base = crearBase(env);
  if (!base) return json({ ok: true });
  const b = (await leerJson(request)) || {};
  const tipo = b.type || url.searchParams.get("type") || url.searchParams.get("topic");
  const id = b.data?.id || url.searchParams.get("data.id") || url.searchParams.get("id");
  if (/preapproval/.test(String(tipo)) && id) await revisarSuscripcion(env, base, id);
  return json({ ok: true });
}

// ---------- Seña de un salón (cobra con SU Mercado Pago) ----------
export async function crearSena(request, env, url, salon) {
  if (request.method !== "POST") return error(405, "Método no permitido");
  if (limite(`sena:${ip(request)}`, 20, 600000)) return error(429, "Muchos intentos. Probá de nuevo en unos minutos.");
  if (!activa(salon)) return error(403, "Este salón no está tomando reservas online por ahora.");
  if (!salon.mp_token) return error(503, "Este salón todavía no tiene el pago online. Mandá el presupuesto por WhatsApp.", { codigo: "sin_token_salon" });
  const entrada = await leerJson(request);
  if (!entrada) return error(400, "Datos inválidos.");
  const config = configPublica(salon);
  const listo = prepararSena(config, entrada, new Date());
  if (listo.error) return error(listo.status, listo.error);
  const base = crearBase(env);
  const fila = await base.crearSena({ salon_id: salon.id, seleccion: listo.r.seleccion, total: listo.r.total, monto: listo.r.sena });
  const r = await crearPreferencia(listo, {
    token: salon.mp_token,
    volver: (estado) => `${url.origin}/${salon.slug}/?pago=${estado}#cotizador`,
    referencia: fila.id,
    notificar: `${url.origin}/api/mp/sena?s=${salon.id}`,
  });
  return json(r.cuerpo, r.status);
}

// Aviso de pago de una seña: se consulta el pago con el token del salón y, si está aprobado,
// queda el evento "Señado" en su panel (y la fecha se bloquea en la web)
export async function webhookSena(request, env, url) {
  const base = crearBase(env);
  if (!base) return json({ ok: true });
  const b = (await leerJson(request)) || {};
  const tipo = b.type || b.topic || url.searchParams.get("type") || url.searchParams.get("topic");
  const pagoId = String(b.data?.id || url.searchParams.get("data.id") || url.searchParams.get("id") || "");
  const salon = await base.salonPorId(String(url.searchParams.get("s") || ""));
  if (!/payment/.test(String(tipo)) || !/^\d{1,20}$/.test(pagoId) || !salon?.mp_token) return json({ ok: true });

  const r = await fetch(`https://api.mercadopago.com/v1/payments/${pagoId}`, { headers: { Authorization: `Bearer ${salon.mp_token}` } });
  if (!r.ok) return json({ ok: true });
  const pago = await r.json();
  if (pago.status !== "approved") return json({ ok: true });
  const sena = await base.senaPorId(String(pago.external_reference || ""));
  if (!sena || sena.salon_id !== salon.id) return json({ ok: true });
  if (Number(pago.transaction_amount) + 1 < Number(sena.monto)) return json({ ok: true });
  if (!(await base.marcarSenaPagada(sena.id, pagoId))) return json({ ok: true });

  const sel = sena.seleccion || {};
  const payer = pago.payer || {};
  const cliente = texto([payer.first_name, payer.last_name].filter(Boolean).join(" "), 80) || texto(payer.email, 80) || "Cliente de la web";
  const tel = payer.phone ? texto(`${payer.phone.area_code || ""}${payer.phone.number || ""}`, 30) : "";
  await base.agregarEvento(salon.id, {
    id: `mp${pagoId}`,
    fecha: sel.fecha,
    nombre: `Reserva online · ${cliente}`.slice(0, 80),
    tipo: "otro",
    cliente,
    telefono: tel,
    espacio: sel.espacio,
    turno: sel.turno,
    invitados: num(sel.personas),
    total: num(sena.total),
    sena: num(pago.transaction_amount),
    estado: "senado",
    notas: `Seña pagada online con Mercado Pago (operación ${pagoId}). Escribile para confirmar los detalles.`,
    org: P.orgVacia(),
  });
  return json({ ok: true });
}

// ---------- Lista de salones para Walter (Authorization: Bearer PLATAFORMA_PASSWORD) ----------
export async function listado(request, env) {
  const base = crearBase(env);
  const clave = env.PLATAFORMA_PASSWORD;
  const enviada = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
  const h = async (v) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(v))));
  const [a, c] = await Promise.all([h(enviada), h(clave || S.azar(8))]);
  // Con una contraseña corta (fácil de adivinar) la lista queda apagada.
  if (!clave || String(clave).length < 12 || !base || a.some((x, i) => x !== c[i])) return error(401, "No autorizado");
  const salones = await base.listarSalones();
  return json({ total: salones.length, salones });
}

export { crearBase, cuentaDe };
