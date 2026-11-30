/* ══════════════════════════════════════════════════════════════
   Seña de la DEMO (un solo salón, el de config.js) en Mercado Pago.
   - Recibe la selección del cotizador, NO el monto, y recalcula en el servidor.
   - La lógica está en servidor/sena.js (la misma que usan los salones de la plataforma).
   Variable de entorno: MP_ACCESS_TOKEN (sin ella responde "sin_token").
   ══════════════════════════════════════════════════════════════ */
const config = require("../../config.js");
const { prepararSena, crearPreferencia } = require("../../servidor/sena.js");

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Método no permitido" });
  const sena = config.pagos && config.pagos.sena;
  if (!sena || !sena.activa) return json(400, { error: "La seña online no está activa." });
  if (!process.env.MP_ACCESS_TOKEN) return json(503, { codigo: "sin_token", error: "Pago online todavía no configurado." });

  let entrada;
  try {
    entrada = JSON.parse(event.body || "{}");
  } catch (e) {
    return json(400, { error: "Datos inválidos." });
  }
  const listo = prepararSena(config, entrada, new Date());
  if (listo.error) return json(listo.status, { error: listo.error });

  const origen = event.headers.origin || `https://${event.headers.host}`;
  const r = await crearPreferencia(listo, {
    token: process.env.MP_ACCESS_TOKEN,
    volver: (estado) => `${origen}/?pago=${estado}#cotizador`,
  });
  return json(r.status, r.cuerpo);
};
