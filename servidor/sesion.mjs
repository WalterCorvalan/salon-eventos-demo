// Contraseñas y sesiones del panel, solo con WebCrypto (anda igual en Cloudflare y en Node 22).
// - Contraseña: PBKDF2-SHA256 con sal propia (100.000 vueltas, el máximo que permite Cloudflare).
// - Sesión: cookie HttpOnly firmada con HMAC (AUTH_SECRET). Si el dueño cambia la contraseña,
//   las sesiones viejas dejan de valer (la cookie lleva una huella del hash).
const enc = new TextEncoder();
const VUELTAS = 100000;
export const COOKIE = "salon_sesion";
const DURACION_S = 30 * 24 * 3600;

const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (bytes) => b64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64url = (s) => deB64(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));

async function pbkdf2(password, sal, vueltas) {
  const clave = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: vueltas }, clave, 256);
}

function igual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

export async function hashPassword(password) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const h = await pbkdf2(String(password), sal, VUELTAS);
  return `pbkdf2$${VUELTAS}$${b64(sal)}$${b64(h)}`;
}

export async function passwordCoincide(password, guardado) {
  const [tipo, vueltas, sal, hash] = String(guardado || "").split("$");
  if (tipo !== "pbkdf2" || !sal || !hash) return false;
  const n = Math.min(VUELTAS, Number(vueltas) || VUELTAS);
  const h = new Uint8Array(await pbkdf2(String(password), deB64(sal), n));
  return igual(h, deB64(hash));
}

async function hmac(secreto, texto) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(texto)));
}

const huella = (passHash) => String(passHash || "").slice(-12);

export async function crearSesion(secreto, salon, ahora = Date.now()) {
  const datos = b64url(enc.encode(JSON.stringify({ s: salon.id, h: huella(salon.pass_hash), e: Math.floor(ahora / 1000) + DURACION_S })));
  return `${datos}.${b64url(await hmac(secreto, datos))}`;
}

// Devuelve { s: id del salón, h, e } si la firma es buena y no venció (la huella se revisa con validarHuella)
export async function leerSesion(secreto, token, ahora = Date.now()) {
  const [datos, firma] = String(token || "").split(".");
  if (!datos || !firma) return null;
  try {
    if (!igual(await hmac(secreto, datos), deB64url(firma))) return null;
    const d = JSON.parse(new TextDecoder().decode(deB64url(datos)));
    if (!d.s || !d.e || d.e * 1000 < ahora) return null;
    return d;
  } catch {
    return null;
  }
}

export const validarHuella = (sesion, salon) => !!sesion && !!salon && sesion.s === salon.id && sesion.h === huella(salon.pass_hash);

export function leerCookie(request, nombre = COOKIE) {
  const c = request.headers.get("cookie") || "";
  for (const parte of c.split(/;\s*/)) {
    const i = parte.indexOf("=");
    if (i > 0 && parte.slice(0, i) === nombre) {
      try { return decodeURIComponent(parte.slice(i + 1)); } catch { return ""; }
    }
  }
  return "";
}

export function cookieSesion(token, segura = true) {
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DURACION_S}${segura ? "; Secure" : ""}`;
}
export function cookieBorrar(segura = true) {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${segura ? "; Secure" : ""}`;
}

export function azar(bytes = 32) {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
