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
  function estadoInicial(config, salon) {
    config = conSalon(config, salon);
    return {
      version: VERSION,
      salon: limpiarSalon(salon),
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
    var salon = estado && typeof estado === "object" ? estado.salon : null;
    var base = estadoInicial(config, salon);
    if (!estado || typeof estado !== "object" || estado.version !== VERSION) return base;
    var e = Object.assign({}, base, estado);
    e.salon = base.salon;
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


  /* ══════════ "Mi salón": datos, portada, estilo, espacios, reglas y seña ══════════
     Lo que el dueño cambia en la sección "Mi salón" queda en estado.salon y se aplica
     sobre config.js (en la nube, sobre la plantilla). Todo se recorta y valida acá,
     así el servidor usa exactamente la misma limpieza. */
  var TEMAS = ["claro", "oscuro", "elegante"];
  var COLOR = /^#[0-9a-fA-F]{6}$/;
  var ICONOS_ESPACIO = ["landmark", "trees", "wine", "waves", "flame", "music", "castle", "tent", "house", "building-2", "armchair", "sun", "star", "heart", "gem", "flower-2"];
  var ICONOS_TURNO = ["sun", "sunset", "moon", "clock", "star", "coffee"];

  function txt(v, max) {
    return String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  }
  function entero(v, min, max, porDefecto) {
    var n = Math.round(Number(v));
    if (!isFinite(n)) return porDefecto;
    return Math.min(max, Math.max(min, n));
  }
  function idLimpio(v, prefijo) {
    var s = String(v == null ? "" : v).toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40);
    return s || idNuevo(prefijo);
  }
  function soloDigitos(v, max) {
    return String(v == null ? "" : v).replace(/\D/g, "").slice(0, max);
  }

  /* Deja estado.salon con la misma forma siempre (o vacío si no hay nada) */
  function limpiarSalon(s) {
    s = s && typeof s === "object" ? s : {};
    var out = {};
    var m = s.marca && typeof s.marca === "object" ? s.marca : null;
    if (m) {
      var marca = {};
      [["nombre", 50], ["eslogan", 70], ["ciudad", 50], ["direccion", 100], ["mapaQuery", 120], ["aliasTransferencia", 40]].forEach(function (k) {
        if (k[0] in m) marca[k[0]] = txt(m[k[0]], k[1]);
      });
      if ("whatsapp" in m) marca.whatsapp = soloDigitos(m.whatsapp, 15);
      if ("instagram" in m) {
        var ig = txt(m.instagram, 120);
        var usuario = ig.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[/?#].*$/, "").replace(/[^\w.]/g, "").slice(0, 30);
        marca.instagram = usuario ? "https://instagram.com/" + usuario : "";
      }
      if ("logo" in m) marca.logo = typeof m.logo === "string" ? m.logo.slice(0, 400) : "";
      if (m.hero && typeof m.hero === "object") {
        marca.hero = {};
        [["etiqueta", 40], ["titulo", 40], ["tituloDestacado", 40], ["texto", 260]].forEach(function (k) {
          if (k[0] in m.hero) marca.hero[k[0]] = txt(m.hero[k[0]], k[1]);
        });
      }
      if (Array.isArray(m.porQue)) {
        marca.porQue = m.porQue
          .filter(function (q) { return q && typeof q === "object" && txt(q.titulo, 30); })
          .slice(0, 4)
          .map(function (q) {
            return { icono: /^[a-z0-9-]{2,30}$/.test(q.icono || "") ? q.icono : "sparkles", titulo: txt(q.titulo, 30), texto: txt(q.texto, 50) };
          });
      }
      if (m.colores && typeof m.colores === "object") {
        marca.colores = {};
        ["primario", "acento"].forEach(function (k) {
          if (COLOR.test(m.colores[k] || "")) marca.colores[k] = m.colores[k];
        });
      }
      out.marca = marca;
    }
    if (TEMAS.indexOf(s.tema) !== -1) out.tema = s.tema;
    if (Array.isArray(s.espacios) && s.espacios.length) {
      var vistos = {};
      out.espacios = s.espacios
        .filter(function (e) { return e && typeof e === "object"; })
        .slice(0, 8)
        .map(function (e) {
          var id = idLimpio(e.id, "esp");
          while (vistos[id]) id = idNuevo("esp");
          vistos[id] = true;
          var min = entero(e.min, 1, 2000, 10);
          var tv = {};
          var turnos = (Array.isArray(e.turnos) ? e.turnos : [])
            .filter(function (t) { return t && typeof t === "object"; })
            .slice(0, 6)
            .map(function (t) {
              var tid = idLimpio(t.id, "t");
              while (tv[tid]) tid = idNuevo("t");
              tv[tid] = true;
              return {
                id: tid,
                icono: ICONOS_TURNO.indexOf(t.icono) !== -1 ? t.icono : "clock",
                nombre: txt(t.nombre, 30) || "Turno",
                horario: txt(t.horario, 40),
                valor: entero(t.valor, 0, 1000000000, 0),
              };
            });
          if (!turnos.length) turnos = [{ id: "noche", icono: "moon", nombre: "De noche", horario: "", valor: 0 }];
          return {
            id: id,
            icono: ICONOS_ESPACIO.indexOf(e.icono) !== -1 ? e.icono : "landmark",
            nombre: txt(e.nombre, 50) || "Espacio",
            descripcion: txt(e.descripcion, 120),
            min: min,
            max: Math.max(min, entero(e.max, 1, 5000, min)),
            precio: { modelo: e.precio && e.precio.modelo === "fijo" ? "fijo" : "por_persona" },
            turnos: turnos,
            fotos: (Array.isArray(e.fotos) ? e.fotos : []).filter(function (f) { return typeof f === "string"; }).slice(0, 12),
          };
        });
    }
    var r = s.reglas && typeof s.reglas === "object" ? s.reglas : null;
    if (r) {
      out.reglas = {};
      if ("recargoFindePct" in r) out.reglas.recargoFindePct = entero(r.recargoFindePct, 0, 100, 0);
      if ("diasAnticipacionMin" in r) out.reglas.diasAnticipacionMin = entero(r.diasAnticipacionMin, 0, 365, 0);
      if ("minimoCobro" in r) out.reglas.minimoCobro = entero(r.minimoCobro, 0, 1000000000, 0);
      if ("personasPorMesa" in r) out.reglas.personasPorMesa = entero(r.personasPorMesa, 1, 30, 10);
      if (Array.isArray(r.diasFinde)) {
        out.reglas.diasFinde = r.diasFinde.map(Number).filter(function (d, i, a) { return d >= 0 && d <= 6 && d === Math.round(d) && a.indexOf(d) === i; });
      }
      if (Array.isArray(r.feriados)) {
        out.reglas.feriados = r.feriados.filter(function (f) { return /^\d{4}-\d{2}-\d{2}$/.test(f); }).slice(0, 60);
      }
    }
    var p = s.pagos && typeof s.pagos === "object" ? s.pagos : null;
    if (p) {
      out.pagos = {};
      if (p.sena && typeof p.sena === "object") out.pagos.sena = { activa: p.sena.activa === true, porcentaje: entero(p.sena.porcentaje, 1, 100, 20) };
      if ("cuotas" in p) out.pagos.cuotas = entero(p.cuotas, 0, 12, 0);
    }
    return out;
  }

  /* La config con lo de "Mi salón" encima (devuelve una copia, no toca la original) */
  function conSalon(config, salon) {
    var c = copia(config);
    var s = limpiarSalon(salon);
    if (s.marca) {
      c.marca = c.marca || {};
      var m = s.marca;
      Object.keys(m).forEach(function (k) {
        if (k === "hero") c.marca.hero = Object.assign({}, c.marca.hero || {}, m.hero);
        else if (k === "colores") c.marca.colores = Object.assign({}, m.colores);
        else c.marca[k] = m[k];
      });
      if (m.nombre) {
        c.marca.nombreCorto = m.nombre.length > 18 ? m.nombre.split(" ").slice(-1)[0].slice(0, 18) : m.nombre;
        c.marca.seo = {
          titulo: m.nombre + (c.marca.eslogan ? " — " + c.marca.eslogan : ""),
          descripcion: (c.marca.hero && c.marca.hero.texto) || (c.marca.seo && c.marca.seo.descripcion) || "",
        };
      }
    }
    if (s.tema) c.tema = s.tema;
    if (s.espacios) {
      c.espacios = s.espacios.map(function (e) {
        return copia(e);
      });
    }
    if (s.reglas) c.reglas = Object.assign({}, c.reglas || {}, s.reglas);
    if (s.pagos) {
      c.pagos = Object.assign({}, c.pagos || {}, s.pagos);
      if (s.pagos.sena) c.pagos.sena = Object.assign({}, (config.pagos && config.pagos.sena) || {}, s.pagos.sena);
    }
    return c;
  }

  /* Recorre todas las fotos del estado (para validarlas en el servidor o subir las del navegador) */
  function fotosDe(estado, fn) {
    if (!estado || typeof estado !== "object") return;
    if (typeof estado.hero === "string") estado.hero = fn(estado.hero);
    (estado.espacios || []).forEach(function (e) {
      if (Array.isArray(e.fotos)) e.fotos = e.fotos.map(fn).filter(Boolean);
    });
    if (Array.isArray(estado.galeria)) {
      estado.galeria = estado.galeria.filter(function (f) {
        if (!f || typeof f !== "object") return false;
        f.src = fn(f.src);
        f.alt = txt(f.alt, 70);
        f.categoria = txt(f.categoria, 30);
        return !!f.src;
      });
    }
    var s = estado.salon;
    if (s && s.marca && "logo" in s.marca) s.marca.logo = fn(s.marca.logo) || "";
    if (s && Array.isArray(s.espacios)) {
      s.espacios.forEach(function (e) {
        if (Array.isArray(e.fotos)) e.fotos = e.fotos.map(fn).filter(Boolean);
      });
    }
  }

  function eventoBloquea(ev) {
    return BLOQUEAN.indexOf(ev.estado) !== -1;
  }

  /* Aplica lo del panel sobre la config (la modifica y la devuelve) */
  function aplicar(config, estado) {
    var e = normalizar(config, estado);
    var conDatos = conSalon(config, e.salon);
    Object.keys(conDatos).forEach(function (k) {
      config[k] = conDatos[k];
    });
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
    limpiarSalon: limpiarSalon,
    conSalon: conSalon,
    fotosDe: fotosDe,
    TEMAS: TEMAS,
    ICONOS_ESPACIO: ICONOS_ESPACIO,
    ICONOS_TURNO: ICONOS_TURNO,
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
  if (typeof window !== "undefined" && typeof SALON_CONFIG !== "undefined" && !window.ES_PANEL && !window.SALON_NUBE) {
    try {
      var guardado = localStorage.getItem(CLAVE);
      if (guardado) aplicar(SALON_CONFIG, JSON.parse(guardado));
    } catch (e) {}
  }
})(typeof window !== "undefined" ? window : globalThis);
