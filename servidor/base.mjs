// Base de datos de la plataforma: Supabase (proyecto AppsYa, schema "salon") por su API REST, solo con fetch.
// La clave secreta (SUPABASE_SECRET_KEY) vive solo en el Worker; las tablas tienen RLS sin políticas,
// así que con la clave pública nadie puede leer nada.
// Para pruebas y para `wrangler dev` sin Supabase hay una versión en memoria con las mismas funciones.
const ESQUEMA = "salon";
const BUCKET = "salon-fotos";

export class Conflicto extends Error {
  constructor(campo) {
    super("conflicto");
    this.campo = campo;
  }
}

export function crearBase(env) {
  if (env.__base) return env.__base;
  const url = String(env.SUPABASE_URL || "").replace(/\/+$/, "");
  const clave = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && clave) return baseSupabase(url, clave);
  if (env.BASE_MEMORIA === "1") return (globalThis.__salonMemoria ||= baseMemoria());
  return null;
}

function baseSupabase(url, clave) {
  // Las claves nuevas (sb_secret_…) no son JWT: van solo en "apikey". Las viejas (eyJ…) van también como Bearer.
  const acceso = clave.startsWith("eyJ") ? { apikey: clave, Authorization: `Bearer ${clave}` } : { apikey: clave };
  const cabeceras = (extra = {}) => ({
    ...acceso,
    "Accept-Profile": ESQUEMA,
    "Content-Profile": ESQUEMA,
    "Content-Type": "application/json",
    ...extra,
  });

  async function rest(metodo, ruta, cuerpo, prefer) {
    const r = await fetch(`${url}/rest/v1/${ruta}`, {
      method: metodo,
      headers: cabeceras(prefer ? { Prefer: prefer } : {}),
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    const texto = await r.text();
    let datos = null;
    try { datos = texto ? JSON.parse(texto) : null; } catch { datos = texto; }
    if (r.status === 409 || datos?.code === "23505") {
      const m = String(datos?.message || datos?.details || "");
      throw new Conflicto(/email/.test(m) ? "email" : /slug/.test(m) ? "slug" : "otro");
    }
    if (!r.ok) {
      console.error("Supabase", metodo, ruta.split("?")[0], r.status, datos?.message || "");
      throw new Error("base");
    }
    return datos;
  }
  const uno = async (ruta) => (await rest("GET", ruta + "&limit=1"))?.[0] || null;
  const q = encodeURIComponent;
  const publica = `${url}/storage/v1/object/public/${BUCKET}/`;

  return {
    tipo: "supabase",
    // Prueba de conexión para /api/plataforma/estado: devuelve el código de error de Supabase (nunca la clave)
    async probar() {
      const r = await fetch(`${url}/rest/v1/salones?select=id&limit=1`, { headers: cabeceras() });
      if (r.ok) return "ok";
      const d = await r.json().catch(() => ({}));
      return `error ${r.status} ${d.code || ""} ${String(d.message || d.msg || "").slice(0, 120)}`.trim();
    },
    salonPorSlug: (slug) => uno(`salones?select=*&slug=eq.${q(slug)}`),
    salonPorEmail: (email) => uno(`salones?select=*&email=eq.${q(email)}`),
    salonPorId: (id) => (/^[0-9a-f-]{36}$/i.test(id) ? uno(`salones?select=*&id=eq.${q(id)}`) : null),
    async crearSalon(fila) {
      const [f] = await rest("POST", "salones", fila, "return=representation");
      return f;
    },
    async actualizarSalon(id, cambios) {
      const [f] = await rest("PATCH", `salones?id=eq.${q(id)}`, { ...cambios, actualizado: new Date().toISOString() }, "return=representation");
      return f || null;
    },
    // Guarda el panel solo si nadie lo cambió mientras tanto (otra compu, o una seña que entró)
    async guardarDatos(id, datos, version) {
      const filas = await rest(
        "PATCH",
        `salones?id=eq.${q(id)}&version=eq.${Number(version) || 0}`,
        { datos, version: (Number(version) || 0) + 1, actualizado: new Date().toISOString() },
        "return=representation"
      );
      return filas?.[0]?.version || null;
    },
    agregarEvento: (id, evento) => rest("POST", "rpc/agregar_evento", { p_salon: id, p_evento: evento }),
    async crearSena(fila) {
      const [f] = await rest("POST", "senas", fila, "return=representation");
      return f;
    },
    senaPorId: (id) => (/^[0-9a-f-]{36}$/i.test(id) ? uno(`senas?select=*&id=eq.${q(id)}`) : null),
    async marcarSenaPagada(id, pagoId) {
      const filas = await rest("PATCH", `senas?id=eq.${q(id)}&estado=neq.pagada`, { estado: "pagada", pago_id: String(pagoId) }, "return=representation");
      return !!filas?.length;
    },
    async ajuste(clave, nuevo) {
      await rest("POST", "ajustes_servidor?on_conflict=clave", { clave, valor: nuevo }, "resolution=ignore-duplicates,return=minimal");
      return (await uno(`ajustes_servidor?select=valor&clave=eq.${q(clave)}`))?.valor;
    },
    listarSalones: () => rest("GET", "salones?select=slug,nombre,email,whatsapp,estado,prueba_hasta,creado&order=creado.desc"),
    prefijoFotos: (salonId) => `${publica}${salonId}/`,
    async subirFoto(ruta, bytes, tipo) {
      const r = await fetch(`${url}/storage/v1/object/${BUCKET}/${ruta}`, {
        method: "POST",
        headers: { ...acceso, "Content-Type": tipo, "Cache-Control": "31536000", "x-upsert": "false" },
        body: bytes,
      });
      if (!r.ok) {
        console.error("Supabase Storage", r.status, (await r.text()).slice(0, 200));
        throw new Error("foto");
      }
      return publica + ruta;
    },
  };
}

// Misma interfaz, en memoria (tests y prueba local)
export function baseMemoria() {
  const salones = new Map();
  const senas = new Map();
  const ajustes = new Map();
  const fotos = new Map();
  const copia = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
  const buscar = (fn) => copia([...salones.values()].find(fn) || null);
  return {
    tipo: "memoria",
    _salones: salones,
    _fotos: fotos,
    salonPorSlug: async (slug) => buscar((s) => s.slug === slug),
    salonPorEmail: async (email) => buscar((s) => s.email === email),
    salonPorId: async (id) => buscar((s) => s.id === id),
    async crearSalon(fila) {
      for (const s of salones.values()) {
        if (s.slug === fila.slug) throw new Conflicto("slug");
        if (s.email === fila.email) throw new Conflicto("email");
      }
      const f = { id: crypto.randomUUID(), version: 1, estado: "prueba", mp_token: null, suscripcion_id: null, creado: new Date().toISOString(), ...copia(fila) };
      salones.set(f.id, f);
      return copia(f);
    },
    async actualizarSalon(id, cambios) {
      const s = salones.get(id);
      if (!s) return null;
      Object.assign(s, copia(cambios));
      return copia(s);
    },
    async guardarDatos(id, datos, version) {
      const s = salones.get(id);
      if (!s || s.version !== Number(version)) return null;
      s.datos = copia(datos);
      s.version++;
      return s.version;
    },
    async agregarEvento(id, evento) {
      const s = salones.get(id);
      if (!s) return false;
      s.datos = s.datos || {};
      s.datos.eventos = s.datos.eventos || [];
      if (s.datos.eventos.some((e) => e.id === evento.id)) return false;
      s.datos.eventos.push(copia(evento));
      s.version++;
      return true;
    },
    async crearSena(fila) {
      const f = { id: crypto.randomUUID(), estado: "pendiente", pago_id: null, creado: new Date().toISOString(), ...copia(fila) };
      senas.set(f.id, f);
      return copia(f);
    },
    senaPorId: async (id) => copia(senas.get(id) || null),
    async marcarSenaPagada(id, pagoId) {
      const f = senas.get(id);
      if (!f || f.estado === "pagada") return false;
      f.estado = "pagada";
      f.pago_id = String(pagoId);
      return true;
    },
    async ajuste(clave, nuevo) {
      if (!ajustes.has(clave)) ajustes.set(clave, nuevo);
      return ajustes.get(clave);
    },
    listarSalones: async () => [...salones.values()].map(({ slug, nombre, email, whatsapp, estado, prueba_hasta, creado }) => ({ slug, nombre, email, whatsapp, estado, prueba_hasta, creado })),
    prefijoFotos: (salonId) => `/fotos-memoria/${salonId}/`,
    async subirFoto(ruta, bytes, tipo) {
      fotos.set(ruta, { bytes, tipo });
      return `/fotos-memoria/${ruta}`;
    },
  };
}
