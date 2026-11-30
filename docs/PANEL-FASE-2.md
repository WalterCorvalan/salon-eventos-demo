# Panel del salón · fase 2 — HECHA (30/11/2026)

La fase 2 ya está en el código: plataforma con alta automática, panel guardando en Supabase, "Mi salón", suscripción y señas con el Mercado Pago de cada salón. Ver `docs/ARCHITECTURE.md` (§01, §04 y §06) y `docs/PUBLICAR-FASE-2.md`.

Diferencias con el plan original de abajo: el panel se guarda como un solo documento por salón (`salon.salones.datos`, misma forma que `estadoInicial()`) en lugar de tablas separadas, el login es propio (email + contraseña, cookie firmada) en vez de Supabase Auth, y las señas se guardan en `salon.senas`.

---

# Panel del salón · fase 2 (base de datos)

Hoy (fase 1) el panel (`admin.html`) guarda todo **en el navegador** del dueño (`localStorage`, clave `salon-panel-v1`) y la web lo toma de ahí con `panel-datos.js`. Sirve para mostrar y vender, pero:
- lo que cambia el dueño solo se ve en **su** navegador;
- la seña (`/api/crear-pago`) sigue calculando con los precios de `config.js`;
- no hay usuario ni contraseña.

## Prompt listo para pegar en Claude Code (dentro de este repo)

```
Leé AGENTS.md, docs/PRD.md, docs/ARCHITECTURE.md y docs/PANEL-FASE-2.md. El panel del salón
(admin.html + admin.js + panel-datos.js) funciona guardando en localStorage. Pasalo a la base,
sin cambiar cómo se ve:

1. Supabase (proyecto appsya, schema propio "salon", RLS en todo). Migración numerada que se pueda
   volver a correr con: salones (id, slug, nombre, dueño_id), ajustes_panel (salon_id, datos jsonb,
   actualizado_en) con la misma forma que estadoInicial() de panel-datos.js, eventos (id, salon_id,
   fecha, nombre, tipo, cliente, telefono, espacio, turno, invitados, total, sena, estado, notas, org jsonb con personal/shows/juegos/lugares como normalizarOrg()),
   stock (id, salon_id, nombre, icono, cantidad), lugares (id, salon_id, nombre, icono),
   y un bucket de Storage "salon-fotos" (público para leer, escribir solo el dueño).
2. Login del dueño con Supabase Auth (email + enlace mágico). admin.html sin sesión → pantalla de
   ingreso. Cada salón ve y edita solo lo suyo.
3. worker.js: GET /api/panel (público, cache 60 s) devuelve precios, opciones, fotos y fechas
   tomadas; la web lo pide al cargar y lo aplica con PanelDatos.aplicar(). Si falla, usa config.js.
4. Fotos: subirlas al bucket (ya achicadas en el navegador) y guardar la URL, no el dataURL.
5. crear-pago.js: recalcular con la config + ajustes del salón leídos en el servidor (nunca del
   navegador). Al aprobarse la seña (webhook de MP, ya planeado en PROXIMOS-PASOS.md) crear el
   evento en estado "senado".
6. Tests de aplicar() con datos de la base, de RLS (un salón no ve a otro) y del cobro con precios
   nuevos. Actualizar docs/ARCHITECTURE.md (stack, costos USD 0 y variables).

Variables: SUPABASE_URL, SUPABASE_ANON_KEY (navegador), SUPABASE_SERVICE_ROLE_KEY (solo worker),
SALON_ID, MP_ACCESS_TOKEN. Sin SDKs pesados si alcanza con fetch. Abrí un PR.
```

## Lo que hace falta de Walter
- Que el schema `salon` se cree en el Supabase de AppsYa (lo puede correr Claude desde el navegador).
- Los secretos en Cloudflare (`salon-eventos` → Settings → Variables and Secrets).
