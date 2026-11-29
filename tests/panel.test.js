const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../panel-datos.js");
const Q = require("../cotizador.js");

const nuevaConfig = () => JSON.parse(JSON.stringify(require("../config.js")));

test("el estado inicial copia precios, opciones, fotos y trae eventos de ejemplo en la demo", () => {
  const C = nuevaConfig();
  const e = P.estadoInicial(C);
  assert.equal(e.espacios.length, C.espacios.length);
  assert.equal(e.espacios[0].turnos[0].valor, C.espacios[0].turnos[0].valor);
  assert.equal(e.adicionales.length, C.adicionales.length);
  assert.equal(e.galeria.length, C.galeria.fotos.length);
  assert.ok(e.eventos.length > 10);
});

test("sin demo, el salón arranca sin eventos", () => {
  const C = nuevaConfig();
  C.demo.activa = false;
  assert.equal(P.estadoInicial(C).eventos.length, 0);
});

test("un precio cambiado en el panel lo usa el cotizador", () => {
  const C = nuevaConfig();
  const e = P.estadoInicial(C);
  e.espacios[0].turnos[0].valor = 20000;
  P.aplicar(C, e);
  const r = Q.cotizar(C, { espacio: "salon", fecha: "2026-12-02", turno: "dia", personas: 50, items: {} });
  assert.equal(r.lineas[0].monto, 20000 * 50);
});

test("una opción nueva aparece y una oculta desaparece de la web", () => {
  const C = nuevaConfig();
  const e = P.estadoInicial(C);
  e.adicionales[0].items.push({ id: "quesos", icono: "salad", nombre: "Mesa de quesos", desc: "", precio: { tipo: "fijo", valor: 50000 } });
  e.adicionales[0].items.find((i) => i.id === "pizza").oculto = true;
  P.aplicar(C, e);
  const ids = C.adicionales[0].items.map((i) => i.id);
  assert.ok(ids.includes("quesos"));
  assert.ok(!ids.includes("pizza"));
  const r = Q.cotizar(C, { espacio: "salon", fecha: "2026-12-02", turno: "dia", personas: 50, items: { quesos: 1 } });
  assert.ok(r.lineas.some((l) => l.monto === 50000));
});

test("una categoría sin opciones visibles no se muestra", () => {
  const C = nuevaConfig();
  const e = P.estadoInicial(C);
  e.adicionales.push({ id: "deco", titulo: "Decoración", icono: "flower-2", items: [] });
  P.aplicar(C, e);
  assert.ok(!C.adicionales.some((c) => c.id === "deco"));
});

test("los eventos señados o confirmados bloquean la fecha; las consultas y cancelados no", () => {
  const C = nuevaConfig();
  const e = P.estadoInicial(C);
  e.eventos = [
    { id: "a", fecha: "2027-03-06", estado: "senado", invitados: 50, total: 1, sena: 0, tipo: "cumple", espacio: "salon", turno: "noche" },
    { id: "b", fecha: "2027-03-13", estado: "consulta", invitados: 50, total: 1, sena: 0, tipo: "cumple", espacio: "salon", turno: "noche" },
    { id: "c", fecha: "2027-03-20", estado: "cancelado", invitados: 50, total: 1, sena: 0, tipo: "cumple", espacio: "salon", turno: "noche" },
  ];
  P.aplicar(C, e);
  assert.equal(Q.esOcupada(C, "2027-03-06"), true);
  assert.equal(Q.esOcupada(C, "2027-03-13"), false);
  assert.equal(Q.esOcupada(C, "2027-03-20"), false);
});

test("datos guardados rotos o viejos vuelven al estado inicial sin romper", () => {
  const C = nuevaConfig();
  assert.equal(P.normalizar(C, null).version, 1);
  assert.equal(P.normalizar(C, { version: 99 }).eventos.length, P.estadoInicial(C).eventos.length);
  const e = P.normalizar(C, { version: 1, espacios: [{ id: "salon", turnos: [{ id: "dia", valor: "abc" }] }], eventos: "x" });
  assert.equal(e.espacios[0].turnos[0].valor, C.espacios[0].turnos[0].valor);
  assert.ok(Array.isArray(e.eventos));
});

test("el resumen del inicio suma eventos, invitados y saldo por cobrar", () => {
  const C = nuevaConfig();
  const e = P.estadoInicial(C);
  e.eventos = [
    { id: "1", fecha: "2026-10-10", estado: "realizado", invitados: 100, total: 5000000, sena: 5000000, tipo: "casamiento" },
    { id: "2", fecha: "2026-12-05", estado: "senado", invitados: 80, total: 3000000, sena: 600000, tipo: "quince" },
    { id: "3", fecha: "2026-12-12", estado: "consulta", invitados: 40, total: 1000000, sena: 0, tipo: "cumple" },
  ];
  const r = P.resumen(e, new Date(2026, 10, 29));
  assert.equal(r.eventosAnio, 2);
  assert.equal(r.invitadosAnio, 180);
  assert.equal(r.facturadoAnio, 8000000);
  assert.equal(r.porCobrar, 2400000);
  assert.equal(r.proximo.id, "2");
  assert.equal(r.consultas, 1);
  const meses = P.porMes(e, new Date(2026, 10, 29));
  assert.equal(meses.length, 12);
  assert.equal(meses.find((m) => m.clave === "2026-12").proximos, 1);
});

test("la organización suma personal, shows y alquileres, y dice cuánto le queda al salón", () => {
  const ev = {
    total: 2000000,
    org: {
      personal: [{ rol: "mozo", nombre: "A", pago: 50000 }, { rol: "mozo", nombre: "B", pago: 50000 }, { rol: "bartender", pago: 80000 }],
      shows: [{ tipo: "dj", pago: 300000 }],
      juegos: [{ origen: "propio", stock: "pelotero", cantidad: 1, costo: 999 }, { origen: "alquilado", nombre: "Metegol", cantidad: 1, costo: 40000 }],
      lugares: ["pileta"],
    },
  };
  const c = P.costos(ev);
  assert.equal(c.personal, 180000);
  assert.equal(c.shows, 300000);
  assert.equal(c.juegos, 40000); // lo propio no suma costo
  assert.equal(c.queda, 2000000 - 520000);
  assert.equal(c.mozos, 2);
  assert.equal(P.mozosSugeridos(130), 7);
  assert.equal(P.mozosSugeridos(0), 1);
});

test("un juego propio usado en otro evento el mismo día cuenta como ocupado", () => {
  const C = nuevaConfig();
  const e = P.estadoInicial(C);
  e.eventos = [
    { id: "a", fecha: "2027-03-06", estado: "senado", org: { juegos: [{ origen: "propio", stock: "metegol", cantidad: 1 }] } },
    { id: "b", fecha: "2027-03-06", estado: "cancelado", org: { juegos: [{ origen: "propio", stock: "metegol", cantidad: 1 }] } },
    { id: "c", fecha: "2027-03-07", estado: "senado", org: { juegos: [{ origen: "propio", stock: "metegol", cantidad: 1 }] } },
  ];
  assert.equal(P.enUso(e, "2027-03-06", "metegol", "x"), 1);
  assert.equal(P.enUso(e, "2027-03-06", "metegol", "a"), 0);
});

test("datos guardados antes de la organización se completan sin perder eventos", () => {
  const C = nuevaConfig();
  const viejo = P.estadoInicial(C);
  delete viejo.stock;
  delete viejo.lugares;
  viejo.eventos = [{ id: "z", fecha: "2027-01-01", nombre: "Viejo", estado: "senado", invitados: 50, total: 1, sena: 0 }];
  const e = P.normalizar(C, JSON.parse(JSON.stringify(viejo)));
  assert.equal(e.eventos.length, 1);
  assert.deepEqual(e.eventos[0].org, { personal: [], shows: [], juegos: [], lugares: [] });
  assert.ok(e.stock.length > 0);
  assert.ok(e.lugares.some((l) => l.id === "pileta"));
});
