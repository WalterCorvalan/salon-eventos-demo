/* ══════════════════════════════════════════════════════════════
   Seña con Mercado Pago (Checkout Pro), compartida por el Worker y la
   función de Netlify. Recibe la SELECCIÓN del cotizador, nunca el monto:
   recalcula con cotizador.js y la config del salón (leída en el servidor).
   Sin dependencias: API REST de Mercado Pago con fetch.
   ══════════════════════════════════════════════════════════════ */
const Cotizador = require("../cotizador.js");

/* Valida la selección y calcula la seña. Devuelve { error, status } o { r, descripcion } */
function prepararSena(config, entrada, ahora) {
  const sena = config.pagos && config.pagos.sena;
  if (!sena || !sena.activa) return { status: 400, error: "La seña online no está activa." };
  const seleccion = entrada && entrada.seleccion;
  if (!seleccion || typeof seleccion !== "object" || Array.isArray(seleccion)) return { status: 400, error: "Falta la selección." };
  const motivo = Cotizador.motivoFechaInvalida(config, seleccion.fecha, ahora || new Date());
  if (motivo) return { status: 400, error: motivo };
  const r = Cotizador.cotizar(config, seleccion);
  if (!r || !(r.sena > 0)) return { status: 400, error: "El presupuesto no tiene monto para señar." };
  const [a, m, d] = r.seleccion.fecha.split("-");
  const descripcion = `Seña ${r.senaPorcentaje}% · ${config.marca.nombre} · ${r.espacio.nombre} · ${d}/${m}/${a} · ${r.turno ? r.turno.nombre : ""} · ${r.seleccion.personas} invitados`;
  return { r, descripcion };
}

/* Crea la preferencia. op: { token, volver(estado) → url, referencia, notificar } */
async function crearPreferencia(listo, op) {
  const { r, descripcion } = listo;
  try {
    const res = await fetch("https://api.mercadopago.com/checkout/preferences", {
      method: "POST",
      headers: { Authorization: `Bearer ${op.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [{ title: descripcion.slice(0, 250), quantity: 1, unit_price: r.sena, currency_id: "ARS" }],
        back_urls: { success: op.volver("approved"), pending: op.volver("pending"), failure: op.volver("failure") },
        auto_return: "approved",
        external_reference: op.referencia || `${r.seleccion.espacio}|${r.seleccion.fecha}|${r.seleccion.turno}|${r.seleccion.personas}`,
        notification_url: op.notificar || undefined,
        metadata: { seleccion: r.seleccion, total: r.total, sena: r.sena },
      }),
    });
    const datos = await res.json().catch(() => ({}));
    if (!res.ok || !datos.init_point) return { status: 502, cuerpo: { error: "Mercado Pago no respondió bien. Probá de nuevo." } };
    return { status: 200, cuerpo: { init_point: datos.init_point, sena: r.sena, total: r.total }, preferencia: datos.id };
  } catch (e) {
    return { status: 502, cuerpo: { error: "No pudimos conectar con Mercado Pago." } };
  }
}

module.exports = { prepararSena, crearPreferencia };
