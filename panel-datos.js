/* ══════════════════════════════════════════════════════════════
   PANEL — datos del panel del dueño (fase 1: se guardan en el navegador).
   Mismo archivo en el navegador y en Node (tests), sin DOM.

   La web pública carga este archivo después de config.js: si el dueño
   cambió algo en el panel (precios, opciones, fotos, eventos), se aplica
   sobre SALON_CONFIG antes de dibujar la página.

   Fase 2: estos datos pasan a la base (ver docs/PANEL-FASE-2.md) y el
   servidor los usa también para recalcular la seña.
   ══════════════════════════════════════════════════════════════ */
(function (raiz) {
  "use strict";

  var CLAVE = "salon-panel-v1";
  var VERSION = 1;

  var TIPOS_EVENTO = [
    { id: "casamiento", nombre: "Casamiento", icono: "heart" },
    { id: "quince", nombre: "Fiesta de 15", icono: "crown" },
    { id: "cumple", nombre: "Cumpleaños", icono: "cake" },
    { id: "infantil", nombre: "Cumple infantil", icono: "party-popper" },
    { id: "empresa", nombre: "Empresa", icono: "briefcase" },
    { id: "bautismo", nombre: "Bautismo o comunión", icono: "baby" },
    { id: "otro", nombre: "Otro", icono: "sparkles" },
  ];

  var ESTADOS = [
    { id: "consulta", nombre: "Consulta" },
    { id: "senado", nombre: "Señado" },
    { id: "confirmado", nombre: "Confirmado" },
    { id: "realizado", nombre: "Realizado" },
    { id: "cancelado", nombre: "Cancelado" },
  ];

  /* Estos estados toman la fecha: no se puede elegir en el cotizador de la web */
  var BLOQUEAN = ["senado", "confirmado", "realizado"];

  var TIPOS_PRECIO = [
    { id: "por_persona", nombre: "Por invitado" },
    { id: "fijo", nombre: "Precio fijo" },
    { id: "por_cantidad", nombre: "Por unidad (mozos, máquinas…)" },
    { id: "por_persona_cantidad", nombre: "Por persona, elige cuántas" },
    { id: "por_turno", nombre: "Distinto según el horario" },
    { id: "incluido", nombre: "Incluido sin cargo" },
    { id: "consultar", nombre: "A consultar" },
  ];

  /* Organización de cada evento: personal, música/shows, juegos y lugares */
  var ROLES = [
    { id: "mozo", nombre: "Mozo", plural: "mozos", icono: "concierge-bell" },
    { id: "bartender", nombre: "Bartender", plural: "bartenders", icono: "martini" },
    { id: "cocina", nombre: "Cocina", plural: "de cocina", icono: "utensils" },
    { id: "seguridad", nombre: "Seguridad", plural: "de seguridad", icono: "shield-check" },
    { id: "limpieza", nombre: "Limpieza", plural: "de limpieza", icono: "sparkles" },
    { id: "otro", nombre: "Otro", plural: "otros", icono: "users" },
  ];
  var TIPOS_SHOW = [
    { id: "dj", nombre: "DJ", icono: "headphones" },
    { id: "animacion", nombre: "Animación", icono: "party-popper" },
    { id: "banda", nombre: "Banda en vivo", icono: "mic" },
    { id: "foto", nombre: "Foto y video", icono: "camera" },
    { id: "otro", nombre: "Otro show", icono: "sparkles" },
  ];
  var INVITADOS_POR_MOZO = 20;

  function stockDemo() {
    return [
      { id: "pelotero", nombre: "Pelotero chico", icono: "castle", cantidad: 1 },
      { id: "metegol", nombre: "Metegol", icono: "gamepad-2", cantidad: 2 },
      { id: "pingpong", nombre: "Mesa de ping pong", icono: "gamepad-2", cantidad: 1 },
      { id: "sonido", nombre: "Equipo de sonido", icono: "music", cantidad: 1 },
      { id: "luces", nombre: "Luces de pista", icono: "sparkles", cantidad: 1 },
    ];
  }
  function lugaresDemo() {
    return [
      { id: "pileta", nombre: "Pileta", icono: "waves" },
      { id: "parque", nombre: "Parque", icono: "trees" },
      { id: "quincho", nombre: "Quincho y parrilla", icono: "flame" },
      { id: "pista", nombre: "Pista de baile", icono: "music" },
      { id: "juegos", nombre: "Sector de juegos", icono: "castle" },
    ];
  }
  function orgVacia() {
    return { personal: [], shows: [], juegos: [], lugares: [] };
  }

  /* Organización de ejemplo para algunos eventos de la demo (nombres inventados) */
  function orgDemo() {
    var n = 0;
    var per = function (rol, nombre, servicio, horas, pago) {
      return { id: "pe" + ++n, rol: rol, nombre: nombre, servicio: servicio, horas: horas, pago: pago };
    };
    var sh = function (tipo, nombre, horas, pago, nota) {
      return { id: "sh" + ++n, tipo: tipo, nombre: nombre, horas: horas, pago: pago, nota: nota || "" };
    };
    var ju = function (origen, nombre, cantidad, stock, costo, proveedor) {
      return { id: "ju" + ++n, origen: origen, nombre: nombre, cantidad: cantidad, stock: stock || "", costo: costo || 0, proveedor: proveedor || "" };
    };
    return {
      ev11: {
        personal: [
          per("mozo", "Ramiro Ojeda", "Mesa principal y recepción", 7, 65000),
          per("mozo", "Belén Castro", "Salón, sector A", 7, 60000),
          per("mozo", "Iván Moreno", "Salón, sector B", 7, 60000),
          per("mozo", "Daiana Ríos", "Salón, sector C", 7, 60000),
          per("mozo", "Kevin Suárez", "Parque y mesa dulce", 7, 60000),
          per("mozo", "Ana Prieto", "Postre y café", 6, 55000),
          per("bartender", "Leo Giménez", "Barra de tragos", 6, 80000),
          per("seguridad", "Carlos Medina", "Puerta y estacionamiento", 8, 70000),
        ],
        shows: [sh("dj", "DJ Fran Villalba", 6, 420000, "Con pantalla LED para el vals"), sh("foto", "Estudio Luz Norte", 5, 380000, "Fotos y video resumen")],
        juegos: [ju("alquilado", "Cabina de fotos 360°", 1, "", 180000, "Eventos Giro")],
        lugares: ["parque", "pista"],
      },
      ev12: {
        personal: [
          per("mozo", "Belén Castro", "Mesas del salón", 6, 60000),
          per("mozo", "Iván Moreno", "Mesas del salón", 6, 60000),
          per("mozo", "Ana Prieto", "Recepción y café", 6, 55000),
        ],
        shows: [sh("dj", "DJ Fran Villalba", 4, 300000)],
        juegos: [ju("propio", "Equipo de sonido", 1, "sonido")],
        lugares: ["pista"],
      },
      ev13: {
        personal: [
          per("mozo", "Ramiro Ojeda", "Mesa principal", 8, 70000),
          per("mozo", "Belén Castro", "Salón, sector A", 8, 65000),
          per("mozo", "Iván Moreno", "Salón, sector B", 8, 65000),
          per("mozo", "Daiana Ríos", "Salón, sector C", 8, 65000),
          per("mozo", "Kevin Suárez", "Ceremonia y parque", 8, 65000),
          per("mozo", "Ana Prieto", "Recepción", 8, 65000),
          per("bartender", "Leo Giménez", "Barra libre", 7, 90000),
          per("cocina", "Marta Funes", "Ayudante de cocina", 9, 75000),
        ],
        shows: [sh("banda", "Los del Patio", 2, 650000, "Entrada y primera tanda"), sh("dj", "DJ Fran Villalba", 5, 450000), sh("foto", "Estudio Luz Norte", 8, 520000)],
        juegos: [ju("propio", "Luces de pista", 1, "luces")],
        lugares: ["parque", "quincho", "pista"],
      },
      ev14: {
        personal: [per("mozo", "Kevin Suárez", "Mesas de grandes", 5, 45000), per("mozo", "Ana Prieto", "Mesa de chicos y pizza", 5, 45000)],
        shows: [sh("animacion", "Animación Burbujas", 3, 160000, "2 animadoras, juegos y burbujas")],
        juegos: [
          ju("propio", "Pelotero chico", 1, "pelotero"),
          ju("propio", "Metegol", 2, "metegol"),
          ju("alquilado", "Castillo inflable grande", 1, "", 95000, "Inflables del Sur"),
          ju("alquilado", "Cama elástica", 1, "", 60000, "Inflables del Sur"),
        ],
        lugares: ["pileta", "parque", "juegos"],
      },
    };
  }

  function numeroOk(v) {
    var n = Math.round(Number(v));
    return isFinite(n) && n >= 0 ? n : 0;
  }
  /* Deja la organización de un evento siempre con la misma forma */
  function normalizarOrg(o) {
    o = o && typeof o === "object" ? o : {};
    var lista = function (x) {
      return Array.isArray(x) ? x.filter(function (i) { return i && typeof i === "object"; }) : [];
    };
    return {
      personal: lista(o.personal).map(function (p) {
        return { id: String(p.id || idNuevo("pe")), rol: String(p.rol || "mozo"), nombre: String(p.nombre || ""), servicio: String(p.servicio || ""), horas: numeroOk(p.horas), pago: numeroOk(p.pago) };
      }),
      shows: lista(o.shows).map(function (s) {
        return { id: String(s.id || idNuevo("sh")), tipo: String(s.tipo || "dj"), nombre: String(s.nombre || ""), horas: numeroOk(s.horas), pago: numeroOk(s.pago), nota: String(s.nota || "") };
      }),
      juegos: lista(o.juegos).map(function (j) {
        var propio = j.origen === "propio";
        return { id: String(j.id || idNuevo("ju")), origen: propio ? "propio" : "alquilado", nombre: String(j.nombre || ""), cantidad: Math.max(1, numeroOk(j.cantidad)), stock: propio ? String(j.stock || "") : "", costo: propio ? 0 : numeroOk(j.costo), proveedor: propio ? "" : String(j.proveedor || "") };
      }),
      lugares: Array.isArray(o.lugares) ? o.lugares.map(String) : [],
    };
  }

  /* Cuánto cuesta organizar el evento y cuánto le queda al salón */
  function costos(ev) {
    var o = normalizarOrg(ev && ev.org);
    var suma = function (l, k) {
      return l.reduce(function (s, x) { return s + x[k]; }, 0);
    };
    var personal = suma(o.personal, "pago");
    var shows = suma(o.shows, "pago");
    var juegos = suma(o.juegos, "costo");
    var total = personal + shows + juegos;
    return {
      personal: personal,
      shows: shows,
      juegos: juegos,
      total: total,
      cobra: numeroOk(ev && ev.total),
      queda: numeroOk(ev && ev.total) - total,
      mozos: o.personal.filter(function (p) { return p.rol === "mozo"; }).length,
      gente: o.personal.length,
    };
  }

  function mozosSugeridos(invitados) {
    return Math.max(1, Math.ceil(numeroOk(invitados) / INVITADOS_POR_MOZO));
  }

  /* Cuántas unidades de un juego propio ya usan OTROS eventos ese mismo día */
  function enUso(estado, fecha, stockId, sinEvento) {
    return (estado.eventos || []).reduce(function (s, ev) {
      if (ev.id === sinEvento || ev.fecha !== fecha || ev.estado === "cancelado") return s;
      return s + normalizarOrg(ev.org).juegos.reduce(function (t, j) {
        return t + (j.origen === "propio" && j.stock === stockId ? j.cantidad : 0);
      }, 0);
    }, 0);
  }

  function copia(x) {
    return JSON.parse(JSON.stringify(x));
  }

  function idNuevo(prefijo) {
    return (prefijo || "n") + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /* Eventos de ejemplo de la demo (nombres inventados) */
  function eventosDemo() {
    var e = function (id, fecha, nombre, tipo, cliente, espacio, turno, invitados, total, sena, estado, notas) {
      return { id: id, fecha: fecha, nombre: nombre, tipo: tipo, cliente: cliente, telefono: "", espacio: espacio, turno: turno, invitados: invitados, total: total, sena: sena, estado: estado, notas: notas || "", org: org[id] || orgVacia() };
    };
    var org = orgDemo();
    return [
      e("ev01", "2026-06-13", "Casamiento de Lucía y Tomás", "casamiento", "Lucía Fernández", "parque", "noche", 140, 8250000, 8250000, "realizado"),
      e("ev02", "2026-07-04", "Cumple 40 de Diego", "cumple", "Diego Sosa", "salon", "noche", 70, 2980000, 2980000, "realizado"),
      e("ev03", "2026-07-25", "Egresados Colegio Norte", "otro", "Comisión de padres", "parque", "noche", 120, 5640000, 5640000, "realizado"),
      e("ev04", "2026-08-22", "15 de Valentina", "quince", "Carla Gómez", "salon", "noche", 80, 3900000, 3900000, "realizado"),
      e("ev05", "2026-09-12", "Cierre de trimestre Nexo", "empresa", "Nexo Consultores", "terraza", "tarde", 30, 980000, 980000, "realizado"),
      e("ev06", "2026-09-26", "Bautismo de Benja", "bautismo", "Romina Paz", "parque", "dia", 60, 2150000, 2150000, "realizado"),
      e("ev07", "2026-10-10", "Casamiento de Sofía y Martín", "casamiento", "Sofía Ledesma", "parque", "noche", 150, 8900000, 8900000, "realizado"),
      e("ev08", "2026-10-24", "Cumple 50 de Graciela", "cumple", "Graciela Ruiz", "salon", "noche", 75, 3350000, 3350000, "realizado"),
      e("ev09", "2026-11-07", "15 de Camila", "quince", "Andrea Molina", "parque", "noche", 120, 6200000, 6200000, "realizado"),
      e("ev10", "2026-11-28", "Cumple 30 de Nico", "cumple", "Nicolás Herrera", "salon", "noche", 65, 2760000, 2760000, "realizado"),
      e("ev11", "2026-12-05", "15 de Martina", "quince", "Laura Benítez", "parque", "noche", 130, 6850000, 3425000, "confirmado", "Entrada con chispas frías. Vals a las 00:30."),
      e("ev12", "2026-12-12", "Fin de año Estudio Ríos", "empresa", "Estudio Contable Ríos", "salon", "noche", 60, 2640000, 528000, "senado", "Factura A. Piden menú sin TACC para 3 personas."),
      e("ev13", "2026-12-19", "Casamiento de Agustina y Fede", "casamiento", "Agustina Correa", "parque", "noche", 150, 9100000, 4550000, "confirmado", "Ceremonia en el parque a las 20 hs."),
      e("ev14", "2026-12-20", "Cumple de Thiago (6)", "infantil", "Julieta Vera", "parque", "dia", 45, 1480000, 296000, "senado", "Castillo inflable y pizza party."),
      e("ev15", "2026-12-31", "Fiesta de Año Nuevo", "otro", "Evento propio", "salon", "noche", 80, 4400000, 2200000, "confirmado"),
      e("ev16", "2027-01-09", "Casamiento de Paula y Joaquín", "casamiento", "Paula Domínguez", "parque", "noche", 140, 8600000, 1720000, "senado"),
      e("ev17", "2027-01-23", "Cumple 18 de Mora", "cumple", "Silvana Acosta", "terraza", "noche", 30, 1150000, 0, "consulta", "Preguntó por barra libre."),
      e("ev18", "2027-02-06", "Aniversario Grupo Delta", "empresa", "Grupo Delta", "salon", "dia", 50, 1900000, 0, "consulta"),
    ];
  }

  /* Estado inicial del panel: una copia de lo editable de config.js */
  function estadoInicial(config) {
    return {
      version: VERSION,
      hero: (config.marca && config.marca.hero && config.marca.hero.imagen) || "",
      espacios: (config.espacios || []).map(function (e) {
        return {
          id: e.id,
          fotos: (e.fotos || []).slice(),
          turnos: e.turnos.map(function (t) {
            return { id: t.id, valor: t.valor };
          }),
        };
      }),
      adicionales: copia(config.adicionales || []),
      galeria: copia((config.galeria && config.galeria.fotos) || []),
      eventos: config.demo && config.demo.activa ? eventosDemo() : [],
      stock: config.demo && config.demo.activa ? stockDemo() : [],
      lugares: config.demo && config.demo.activa ? lugaresDemo() : [],
    };
  }

  /* Completa lo que falte (por ejemplo, un espacio nuevo en config.js) */
  function normalizar(config, estado) {
    var base = estadoInicial(config);
    if (!estado || typeof estado !== "object" || estado.version !== VERSION) return base;
    var e = Object.assign({}, base, estado);
    e.espacios = base.espacios.map(function (b) {
      var g = (estado.espacios || []).filter(function (x) {
        return x && x.id === b.id;
      })[0];
      if (!g) return b;
      return {
        id: b.id,
        fotos: Array.isArray(g.fotos) ? g.fotos : b.fotos,
        turnos: b.turnos.map(function (t) {
          var gt = (g.turnos || []).filter(function (x) {
            return x && x.id === t.id;
          })[0];
          var v = gt ? Math.round(Number(gt.valor)) : t.valor;
          return { id: t.id, valor: isFinite(v) && v >= 0 ? v : t.valor };
        }),
      };
    });
    ["adicionales", "galeria", "eventos", "stock", "lugares"].forEach(function (k) {
      if (!Array.isArray(e[k])) e[k] = base[k];
    });
    e.eventos = e.eventos.map(function (ev) {
      return Object.assign({}, ev, { org: normalizarOrg(ev && ev.org) });
    });
    e.stock = e.stock.filter(function (x) { return x && x.id; }).map(function (x) {
      return { id: String(x.id), nombre: String(x.nombre || ""), icono: String(x.icono || "package"), cantidad: numeroOk(x.cantidad) };
    });
    e.lugares = e.lugares.filter(function (x) { return x && x.id; }).map(function (x) {
      return { id: String(x.id), nombre: String(x.nombre || ""), icono: String(x.icono || "trees") };
    });
    return e;
  }

  function eventoBloquea(ev) {
    return BLOQUEAN.indexOf(ev.estado) !== -1;
  }

  /* Aplica lo del panel sobre la config (la modifica y la devuelve) */
  function aplicar(config, estado) {
    var e = normalizar(config, estado);
    if (e.hero && config.marca && config.marca.hero) config.marca.hero.imagen = e.hero;
    (config.espacios || []).forEach(function (esp) {
      var g = e.espacios.filter(function (x) {
        return x.id === esp.id;
      })[0];
      if (!g) return;
      esp.fotos = g.fotos.slice();
      esp.turnos.forEach(function (t) {
        var gt = g.turnos.filter(function (x) {
          return x.id === t.id;
        })[0];
        if (gt) t.valor = gt.valor;
      });
    });
    // Las opciones ocultas no se muestran en la web
    config.adicionales = e.adicionales
      .filter(function (cat) {
        return cat && !cat.oculta;
      })
      .map(function (cat) {
        var c = copia(cat);
        c.items = (c.items || []).filter(function (it) {
          return it && !it.oculto;
        });
        return c;
      })
      .filter(function (cat) {
        return cat.items.length;
      });
    if (config.galeria) config.galeria.fotos = copia(e.galeria);
    var ocupadas = (config.fechasOcupadas || []).slice();
    e.eventos.forEach(function (ev) {
      if (eventoBloquea(ev) && ocupadas.indexOf(ev.fecha) === -1) ocupadas.push(ev.fecha);
    });
    config.fechasOcupadas = ocupadas.sort();
    return config;
  }

  /* ── Números para el inicio del panel ── */
  function hoyIso(hoy) {
    var d = hoy || new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function resumen(estado, hoy) {
    var h = hoyIso(hoy);
    var anio = h.slice(0, 4);
    var vivos = estado.eventos.filter(function (ev) {
      return ev.estado !== "cancelado";
    });
    var delAnio = vivos.filter(function (ev) {
      return ev.fecha.slice(0, 4) === anio && ev.estado !== "consulta";
    });
    var proximos = vivos
      .filter(function (ev) {
        return ev.fecha >= h;
      })
      .sort(function (a, b) {
        return a.fecha < b.fecha ? -1 : 1;
      });
    var reservados = proximos.filter(eventoBloquea);
    return {
      eventosAnio: delAnio.length,
      invitadosAnio: delAnio.reduce(function (s, ev) {
        return s + (Number(ev.invitados) || 0);
      }, 0),
      facturadoAnio: delAnio.reduce(function (s, ev) {
        return s + (Number(ev.total) || 0);
      }, 0),
      porCobrar: reservados.reduce(function (s, ev) {
        return s + Math.max(0, (Number(ev.total) || 0) - (Number(ev.sena) || 0));
      }, 0),
      proximo: reservados[0] || null,
      proximos: proximos,
      consultas: proximos.filter(function (ev) {
        return ev.estado === "consulta";
      }).length,
    };
  }

  /* Eventos por mes: los 12 meses que terminan 2 meses después de hoy */
  function porMes(estado, hoy) {
    var d = hoy || new Date();
    var meses = [];
    for (var i = -9; i <= 2; i++) {
      var m = new Date(d.getFullYear(), d.getMonth() + i, 1);
      var clave = m.getFullYear() + "-" + String(m.getMonth() + 1).padStart(2, "0");
      meses.push({ clave: clave, anio: m.getFullYear(), mes: m.getMonth(), realizados: 0, proximos: 0, futuro: i > 0 });
    }
    var h = hoyIso(d);
    estado.eventos.forEach(function (ev) {
      if (ev.estado === "cancelado" || ev.estado === "consulta") return;
      var m = meses.filter(function (x) {
        return x.clave === ev.fecha.slice(0, 7);
      })[0];
      if (!m) return;
      if (ev.fecha < h) m.realizados++;
      else m.proximos++;
    });
    return meses;
  }

  var API = {
    CLAVE: CLAVE,
    TIPOS_EVENTO: TIPOS_EVENTO,
    ESTADOS: ESTADOS,
    TIPOS_PRECIO: TIPOS_PRECIO,
    BLOQUEAN: BLOQUEAN,
    ROLES: ROLES,
    TIPOS_SHOW: TIPOS_SHOW,
    INVITADOS_POR_MOZO: INVITADOS_POR_MOZO,
    orgVacia: orgVacia,
    normalizarOrg: normalizarOrg,
    costos: costos,
    mozosSugeridos: mozosSugeridos,
    enUso: enUso,
    copia: copia,
    idNuevo: idNuevo,
    eventosDemo: eventosDemo,
    estadoInicial: estadoInicial,
    normalizar: normalizar,
    aplicar: aplicar,
    eventoBloquea: eventoBloquea,
    resumen: resumen,
    porMes: porMes,
    hoyIso: hoyIso,
  };

  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else raiz.PanelDatos = API;

  /* En la web: aplicar lo que el dueño guardó en el panel (fase 1, este navegador) */
  if (typeof window !== "undefined" && typeof SALON_CONFIG !== "undefined" && !window.ES_PANEL) {
    try {
      var guardado = localStorage.getItem(CLAVE);
      if (guardado) aplicar(SALON_CONFIG, JSON.parse(guardado));
    } catch (e) {}
  }
})(typeof window !== "undefined" ? window : globalThis);
