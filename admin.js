/* ══════════════════════════════════════════════════════════════
   PANEL DEL SALÓN — fotos de la web, historial de eventos y precios.
   Fase 1: todo se guarda en este navegador (localStorage) y la web
   pública lo toma de ahí. Fase 2: base de datos (docs/PANEL-FASE-2.md).
   Avisos con "Deshacer": nunca confirm() ni alert().
   ══════════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  /* global SALON_CONFIG */
  var C = SALON_CONFIG;
  var Q = window.Cotizador;
  var P = window.PanelDatos;
  var ico = window.icono;
  var $ = function (id) {
    return document.getElementById(id);
  };
  var pesos = Q.formatoPesos;
  var MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  var MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  var DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
  var DIAS_LARGOS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

  var SECCIONES = [
    { id: "inicio", nombre: "Inicio", corto: "Inicio", icono: "layout-dashboard", sobre: "Tu salón hoy" },
    { id: "eventos", nombre: "Eventos", corto: "Eventos", icono: "calendar-heart", sobre: "Historial y próximas fechas" },
    { id: "precios", nombre: "Menú y precios", corto: "Precios", icono: "tag", sobre: "Lo que ve el cliente en el cotizador" },
    { id: "fotos", nombre: "Fotos de la web", corto: "Fotos", icono: "images", sobre: "Portada, galería y espacios" },
  ];

  var ICONOS_OPCION = ["utensils", "utensils-crossed", "croissant", "pizza", "beef", "drumstick", "fish", "salad", "sandwich", "soup", "cake-slice", "cake", "cookie", "ice-cream-cone", "candy", "popcorn", "coffee", "cup-soda", "martini", "wine", "beer", "headphones", "music", "mic", "camera", "aperture", "concierge-bell", "shield-check", "party-popper", "sparkles", "flame", "gift", "flower-2", "gem", "crown", "castle", "gamepad-2", "baby", "armchair", "lamp", "tent", "car", "star", "heart"];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function recortar(s, max) {
    return String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, max || 120);
  }
  function numero(s) {
    var n = parseInt(String(s == null ? "" : s).replace(/\D/g, ""), 10);
    return isFinite(n) ? n : 0;
  }
  function miles(n) {
    return Math.round(Number(n) || 0).toLocaleString("es-AR");
  }

  /* ══════════ Estado: se guarda en este navegador ══════════ */
  var estado = cargar();
  var vista = "inicio";
  var filtroEventos = "proximos";
  var busqueda = "";

  function cargar() {
    try {
      var g = localStorage.getItem(P.CLAVE);
      if (g) return P.normalizar(C, JSON.parse(g));
    } catch (e) {}
    return P.estadoInicial(C);
  }
  function guardar() {
    try {
      localStorage.setItem(P.CLAVE, JSON.stringify(estado));
      return true;
    } catch (e) {
      return false;
    }
  }
  function bytesUsados() {
    try {
      return (localStorage.getItem(P.CLAVE) || "").length * 2;
    } catch (e) {
      return 0;
    }
  }

  /* Cambia algo, guarda y muestra el aviso con "Deshacer" */
  function cambiar(fn, mensaje) {
    var antes = JSON.stringify(estado);
    fn();
    if (!guardar()) {
      estado = JSON.parse(antes);
      aviso("No entra más en este navegador. Borrá alguna foto y probá de nuevo.", { tipo: "error" });
      return false;
    }
    render();
    aviso(mensaje || "Guardado. Ya se ve en tu web.", { deshacer: antes });
    return true;
  }

  /* La config tal como la ve la web (con lo del panel aplicado) */
  function configActual() {
    return P.aplicar(P.copia(C), estado);
  }

  /* ══════════ Ayudas ══════════ */
  function hoyIso() {
    return P.hoyIso(new Date());
  }
  function fechaLarga(iso) {
    var d = Q.parseFecha(iso);
    if (!d) return "Sin fecha";
    return DIAS_LARGOS[d.getDay()] + " " + d.getDate() + " de " + MESES[d.getMonth()];
  }
  function diasHasta(iso) {
    var d = Q.parseFecha(iso);
    var h = Q.parseFecha(hoyIso());
    if (!d || !h) return null;
    return Math.round((d - h) / 86400000);
  }
  function textoFaltan(iso) {
    var n = diasHasta(iso);
    if (n === null) return "";
    if (n === 0) return "Es hoy";
    if (n === 1) return "Mañana";
    if (n > 1) return "En " + n + " días";
    if (n === -1) return "Ayer";
    return "Hace " + -n + " días";
  }
  function espacio(id) {
    return Q.buscarEspacio(C, id) || { nombre: "Espacio", turnos: [], min: 1, max: 500 };
  }
  function turnoNombre(espId, turnoId) {
    var t = Q.buscarTurno(espacio(espId), turnoId);
    return t ? t.nombre : "";
  }
  function fotoEspacio(id) {
    var i = C.espacios.findIndex(function (e) { return e.id === id; });
    var f = i !== -1 && estado.espacios[i] ? estado.espacios[i].fotos[0] : "";
    return f || estado.hero || "";
  }
  function cssUrl(src) {
    return esc(String(src || "").replace(/['\\()\s]/g, function (c) { return "%" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0"); }));
  }
  function tipoEvento(id) {
    return P.TIPOS_EVENTO.filter(function (t) {
      return t.id === id;
    })[0] || P.TIPOS_EVENTO[P.TIPOS_EVENTO.length - 1];
  }
  function estadoNombre(id) {
    var e = P.ESTADOS.filter(function (x) {
      return x.id === id;
    })[0];
    return e ? e.nombre : id;
  }
  function pildoraEstado(ev) {
    return '<span class="pnl-estado est-' + esc(ev.estado) + '">' + esc(estadoNombre(ev.estado)) + "</span>";
  }
  var FLORES = ["rosa", "salvia", "mostaza", "cielo"];
  function flor(i) {
    return FLORES[((i % 4) + 4) % 4];
  }
  function baldosa(nombre, tono, tam) {
    return '<span class="pnl-baldosa' + (tono ? " t-" + tono : "") + (tam ? " " + tam : "") + '">' + ico(nombre) + "</span>";
  }
  function eventosOrdenados() {
    return estado.eventos.slice().sort(function (a, b) {
      return a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0;
    });
  }

  /* ══════════ Marco: marca, menú, barra ══════════ */
  function iniciarMarco() {
    var m = C.marca;
    document.title = "Panel · " + m.nombre;
    var colores = m.colores || {};
    if (colores.primario) document.documentElement.style.setProperty("--p-marca", colores.primario);
    if (colores.acento) document.documentElement.style.setProperty("--p-acento", colores.acento);
    var logo = m.logo ? '<img src="' + esc(m.logo) + '" alt="">' : ico(m.logoEmoji || "sparkles");
    $("pnl-marca").innerHTML =
      '<span class="pnl-logo">' + logo + '</span><span class="pnl-marca-txt"><strong>' + esc(m.nombre) + "</strong><small>Panel del salón</small></span>";
    $("pnl-barra-marca").innerHTML = '<span class="pnl-logo chico">' + logo + "</span>";
    $("pnl-ver-web-lat").innerHTML = ico("external-link") + "<span>Ver mi web</span>";

    var d = C.demo || {};
    if (d.activa) {
      var f = $("pnl-demo");
      f.hidden = false;
      f.innerHTML =
        '<span class="pnl-demo-txt"><b>Demo</b> Lo que cambies se guarda en este navegador y se ve en la web.</span>' +
        '<button type="button" id="pnl-reiniciar">' + ico("rotate-ccw") + "Volver a la demo</button>";
      $("pnl-reiniciar").addEventListener("click", function () {
        cambiar(function () {
          estado = P.estadoInicial(C);
        }, "Volvió todo a como estaba en la demo.");
      });
    }

    var nav = SECCIONES.map(function (s) {
      return '<button type="button" class="pnl-nav-item" data-vista="' + s.id + '">' + baldosa(s.icono, null, "nav") + "<span>" + esc(s.nombre) + "</span></button>";
    }).join("");
    $("pnl-nav").innerHTML = '<span class="pnl-nav-grupo">Tu salón</span>' + nav;
    $("pnl-tabs").innerHTML = SECCIONES.map(function (s) {
      return '<button type="button" class="pnl-tab" data-vista="' + s.id + '">' + ico(s.icono) + "<span>" + esc(s.corto) + "</span></button>";
    }).join("");
    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-vista]");
      if (b) irA(b.getAttribute("data-vista"));
    });
    window.addEventListener("hashchange", function () {
      var v = location.hash.slice(1);
      if (v !== vista && SECCIONES.some(function (s) { return s.id === v; })) {
        cerrarHoja();
        vista = v;
        render();
      }
    });
    var inicial = location.hash.slice(1);
    if (SECCIONES.some(function (s) { return s.id === inicial; })) vista = inicial;
  }

  function irA(v) {
    if (!SECCIONES.some(function (s) { return s.id === v; })) return;
    cerrarHoja();
    vista = v;
    if (location.hash.slice(1) !== v) history.replaceState(null, "", "#" + v);
    render();
    window.scrollTo(0, 0);
  }

  function render() {
    var s = SECCIONES.filter(function (x) {
      return x.id === vista;
    })[0];
    document.querySelectorAll("[data-vista]").forEach(function (b) {
      var activo = b.getAttribute("data-vista") === vista;
      b.classList.toggle("activo", activo);
      if (b.matches(".pnl-nav-item, .pnl-tab")) b.setAttribute("aria-current", activo ? "page" : "false");
    });
    $("pnl-titulo").innerHTML = '<span class="solo-escritorio-i">' + esc(s.nombre) + '</span><span class="solo-movil-i">' + esc(s.corto) + "</span>";
    $("pnl-sobre").textContent = s.sobre;
    var verWeb = '<a class="pnl-btn sec solo-escritorio" href="index.html" target="_blank" rel="noopener">' + ico("external-link") + "Ver mi web</a>";
    var verWebMovil = '<a class="pnl-icono-btn solo-movil" href="index.html" target="_blank" rel="noopener" aria-label="Ver mi web">' + ico("external-link") + "</a>";
    var accion = "";
    if (vista === "inicio" || vista === "eventos") accion = '<button type="button" class="pnl-btn pri" data-accion="nuevo-evento">' + ico("plus") + '<span>Nuevo <span class="solo-escritorio-i">evento</span></span></button>';
    if (vista === "precios") accion = '<button type="button" class="pnl-btn pri" data-accion="nueva-categoria">' + ico("plus") + '<span>Nueva <span class="solo-escritorio-i">categoría</span></span></button>';
    if (vista === "fotos") accion = '<button type="button" class="pnl-btn pri" data-accion="subir-galeria">' + ico("upload") + '<span>Subir <span class="solo-escritorio-i">fotos</span></span></button>';
    $("pnl-acciones").innerHTML = verWeb + verWebMovil + accion;

    var html = "";
    if (vista === "inicio") html = vistaInicio();
    if (vista === "eventos") html = vistaEventos();
    if (vista === "precios") html = vistaPrecios();
    if (vista === "fotos") html = vistaFotos();
    $("pnl-contenido").innerHTML = html;
    if (vista === "eventos") {
      var b = $("pnl-buscar");
      if (b && busqueda) {
        b.focus();
        b.setSelectionRange(b.value.length, b.value.length);
      }
    }
  }

  /* ══════════ INICIO ══════════ */
  function vistaInicio() {
    var r = P.resumen(estado, new Date());
    var anio = new Date().getFullYear();
    var html = '<div class="pnl-inicio">';

    // Próximo evento
    var p = r.proximo;
    if (p) {
      var saldo = Math.max(0, (p.total || 0) - (p.sena || 0));
      html +=
        '<article class="pnl-proximo" style="--foto:url(\'' + cssUrl(fotoEspacio(p.espacio)) + '\')" data-evento="' + esc(p.id) + '" tabindex="0" role="button" aria-label="Abrir ' + esc(p.nombre) + '">' +
        '<div class="pnl-proximo-cab"><span class="pnl-sobre-claro">' + ico("calendar-check") + "Próximo evento</span><span class=\"pnl-proximo-faltan\">" + esc(textoFaltan(p.fecha)) + "</span></div>" +
        "<h2>" + esc(p.nombre) + "</h2>" +
        '<p class="pnl-proximo-fecha">' + esc(fechaLarga(p.fecha)) + " · " + esc(espacio(p.espacio).nombre) + " · " + esc(turnoNombre(p.espacio, p.turno)) + "</p>" +
        '<div class="pnl-proximo-datos">' +
        "<div><small>Invitados</small><strong>" + miles(p.invitados) + "</strong></div>" +
        "<div><small>Total</small><strong>" + pesos(p.total) + "</strong></div>" +
        "<div><small>" + (saldo ? "Falta cobrar" : "Pagado") + "</small><strong>" + (saldo ? pesos(saldo) : ico("circle-check")) + "</strong></div>" +
        "</div></article>";
    } else {
      html +=
        '<article class="pnl-proximo vacio" style="--foto:url(\'' + cssUrl(estado.hero) + '\')"><span class="pnl-sobre-claro">' + ico("calendar-check") + "Próximo evento</span><h2>No hay fechas reservadas</h2>" +
        '<p class="pnl-proximo-fecha">Cuando un cliente señe, cargalo acá y la fecha se bloquea sola en tu web.</p>' +
        '<button type="button" class="pnl-btn claro" data-accion="nuevo-evento">' + ico("plus") + "Cargar un evento</button></article>";
    }

    // Números del año
    var kpis = [
      { ico: "calendar-heart", tono: "rosa", txt: "Eventos " + anio, val: miles(r.eventosAnio), sub: r.consultas ? r.consultas + " consulta" + (r.consultas === 1 ? "" : "s") + " sin cerrar" : "Sin consultas pendientes" },
      { ico: "users", tono: "salvia", txt: "Invitados " + anio, val: miles(r.invitadosAnio), sub: r.eventosAnio ? "Promedio " + miles(r.invitadosAnio / r.eventosAnio) + " por evento" : "Todavía sin eventos" },
      { ico: "trending-up", tono: "mostaza", txt: "Facturado " + anio, val: pesos(r.facturadoAnio), sub: "Eventos realizados y reservados" },
      { ico: "hand-coins", tono: "cielo", txt: "Saldo por cobrar", val: pesos(r.porCobrar), sub: "De los eventos que vienen" },
    ];
    html +=
      '<div class="pnl-kpis">' +
      kpis
        .map(function (k) {
          return '<article class="pnl-kpi">' + baldosa(k.ico, k.tono) + '<div><span class="pnl-kpi-txt">' + esc(k.txt) + '</span><strong class="pnl-kpi-val">' + k.val + '</strong><span class="pnl-kpi-sub">' + esc(k.sub) + "</span></div></article>";
        })
        .join("") +
      "</div>";

    html += '<div class="pnl-inicio-grilla">' + graficoMeses() + listaProximos(r.proximos) + tiposEvento() + "</div>";
    return html + "</div>";
  }

  function graficoMeses() {
    var meses = P.porMes(estado, new Date());
    var max = Math.max(1, Math.max.apply(null, meses.map(function (m) { return m.realizados + m.proximos; })));
    var tope = Math.max(2, Math.ceil(max / 2) * 2);
    var cols = meses
      .map(function (m) {
        var tot = m.realizados + m.proximos;
        var hR = (m.realizados / tope) * 100;
        var hP = (m.proximos / tope) * 100;
        var etiqueta = MESES[m.mes] + " " + m.anio + ": " + (tot ? (m.realizados ? m.realizados + " realizado" + (m.realizados > 1 ? "s" : "") : "") + (m.realizados && m.proximos ? " y " : "") + (m.proximos ? m.proximos + " reservado" + (m.proximos > 1 ? "s" : "") : "") : "sin eventos");
        return (
          '<div class="pnl-col" tabindex="0" aria-label="' + esc(etiqueta) + '" data-tip="' + esc(etiqueta) + '">' +
          '<div class="pnl-col-barras">' +
          (m.proximos ? '<span class="pnl-barra-p" style="height:' + hP + '%"></span>' : "") +
          (m.realizados ? '<span class="pnl-barra-r" style="height:' + hR + '%"></span>' : "") +
          "</div><span class=\"pnl-col-mes\">" + MESES_CORTOS[m.mes] + "</span></div>"
        );
      })
      .join("");
    return (
      '<article class="pnl-tarjeta pnl-grafico"><div class="pnl-tarjeta-cab"><div><h3>Eventos por mes</h3><p>Últimos 10 meses y lo que viene</p></div>' +
      '<div class="pnl-leyenda"><span><i class="ley-r"></i>Realizados</span><span><i class="ley-p"></i>Reservados</span></div></div>' +
      '<div class="pnl-grafico-area"><div class="pnl-grafico-ejes"><span>' + tope + "</span><span>" + tope / 2 + "</span><span>0</span></div>" +
      '<div class="pnl-grafico-cols">' + cols + "</div></div></article>"
    );
  }

  function listaProximos(proximos) {
    var lista = proximos.slice(0, 5);
    return (
      '<article class="pnl-tarjeta pnl-prox-lista"><div class="pnl-tarjeta-cab"><div><h3>Lo que viene</h3><p>Próximas fechas y consultas</p></div>' +
      '<button type="button" class="pnl-link" data-vista="eventos">Ver todos ' + ico("arrow-right") + "</button></div>" +
      (lista.length
        ? '<ul class="pnl-mini-lista">' + lista.map(filaMini).join("") + "</ul>"
        : '<div class="pnl-vacio">' + baldosa("calendar-heart", "suave") + "<p>No hay eventos por delante.</p></div>") +
      "</article>"
    );
  }

  function filaMini(ev) {
    var d = Q.parseFecha(ev.fecha);
    return (
      '<li><button type="button" class="pnl-mini" data-evento="' + esc(ev.id) + '">' +
      '<span class="pnl-dia"><b>' + (d ? d.getDate() : "") + "</b><small>" + (d ? MESES_CORTOS[d.getMonth()] : "") + "</small></span>" +
      '<span class="pnl-mini-txt"><strong>' + esc(ev.nombre) + "</strong><small>" + esc(textoFaltan(ev.fecha)) + " · " + miles(ev.invitados) + " invitados</small></span>" +
      pildoraEstado(ev) + "</button></li>"
    );
  }

  function tiposEvento() {
    var cuenta = {};
    var total = 0;
    estado.eventos.forEach(function (ev) {
      if (ev.estado === "cancelado" || ev.estado === "consulta") return;
      cuenta[ev.tipo] = (cuenta[ev.tipo] || 0) + 1;
      total++;
    });
    var filas = P.TIPOS_EVENTO.filter(function (t) {
      return cuenta[t.id];
    }).sort(function (a, b) {
      return cuenta[b.id] - cuenta[a.id];
    });
    return (
      '<article class="pnl-tarjeta pnl-tipos"><div class="pnl-tarjeta-cab"><div><h3>Qué festejan</h3><p>Eventos por tipo</p></div></div>' +
      (filas.length
        ? '<ul class="pnl-tipos-lista">' +
          filas
            .map(function (t, i) {
              var pct = Math.round((cuenta[t.id] / total) * 100);
              return '<li>' + baldosa(t.icono, flor(i), "chica") + '<div class="pnl-tipo-txt"><span><b>' + esc(t.nombre) + "</b><em>" + cuenta[t.id] + "</em></span>" +
                '<span class="pnl-tipo-barra"><i style="width:' + pct + '%"></i></span></div></li>';
            })
            .join("") +
          "</ul>"
        : '<div class="pnl-vacio">' + baldosa("party-popper", "suave") + "<p>Todavía no hay eventos cargados.</p></div>") +
      "</article>"
    );
  }

  /* ══════════ EVENTOS ══════════ */
  function filtrarEventos() {
    var h = hoyIso();
    var q = busqueda.toLowerCase();
    return eventosOrdenados().filter(function (ev) {
      if (q && (ev.nombre + " " + ev.cliente + " " + tipoEvento(ev.tipo).nombre).toLowerCase().indexOf(q) === -1) return false;
      if (filtroEventos === "proximos") return ev.fecha >= h && ev.estado !== "cancelado";
      if (filtroEventos === "realizados") return ev.fecha < h && ev.estado !== "cancelado" && ev.estado !== "consulta";
      if (filtroEventos === "consultas") return ev.estado === "consulta";
      return true;
    });
  }

  function vistaEventos() {
    var h = hoyIso();
    var cuentas = {
      proximos: estado.eventos.filter(function (e) { return e.fecha >= h && e.estado !== "cancelado"; }).length,
      realizados: estado.eventos.filter(function (e) { return e.fecha < h && e.estado !== "cancelado" && e.estado !== "consulta"; }).length,
      consultas: estado.eventos.filter(function (e) { return e.estado === "consulta"; }).length,
      todos: estado.eventos.length,
    };
    var filtros = [
      { id: "proximos", nombre: "Próximos" },
      { id: "realizados", nombre: "Realizados" },
      { id: "consultas", nombre: "Consultas" },
      { id: "todos", nombre: "Todos" },
    ];
    var lista = filtrarEventos();
    if (filtroEventos === "realizados") lista.reverse();

    var html =
      '<div class="pnl-filtros-fila"><div class="pnl-chips" role="tablist">' +
      filtros
        .map(function (f) {
          return '<button type="button" role="tab" class="pnl-chip' + (f.id === filtroEventos ? " activo" : "") + '" aria-selected="' + (f.id === filtroEventos) + '" data-filtro="' + f.id + '">' + f.nombre + "<em>" + cuentas[f.id] + "</em></button>";
        })
        .join("") +
      '</div><label class="pnl-buscar">' + ico("search") + '<input id="pnl-buscar" type="search" placeholder="Buscar por nombre o cliente" value="' + esc(busqueda) + '" maxlength="60"></label></div>';

    if (!lista.length) {
      html +=
        '<div class="pnl-tarjeta pnl-vacio grande">' + baldosa("calendar-heart", "marca", "grande") +
        "<h3>" + (busqueda ? "No encontramos eventos con «" + esc(busqueda) + "»" : "No hay eventos acá") + "</h3>" +
        "<p>Cargá cada fiesta con su fecha, invitados y lo que pagaron: así llevás tu historial y la fecha se bloquea en la web.</p>" +
        '<button type="button" class="pnl-btn pri" data-accion="nuevo-evento">' + ico("plus") + "Nuevo evento</button></div>";
      return html;
    }

    var mesActual = "";
    html += '<div class="pnl-eventos">';
    lista.forEach(function (ev) {
      var d = Q.parseFecha(ev.fecha);
      var clave = d ? MESES[d.getMonth()] + " " + d.getFullYear() : "Sin fecha";
      if (clave !== mesActual) {
        if (mesActual) html += "</div>";
        html += '<h3 class="pnl-mes">' + esc(clave.charAt(0).toUpperCase() + clave.slice(1)) + '</h3><div class="pnl-tarjeta pnl-lista">';
        mesActual = clave;
      }
      var tipo = tipoEvento(ev.tipo);
      var saldo = Math.max(0, (ev.total || 0) - (ev.sena || 0));
      html +=
        '<button type="button" class="pnl-evento" data-evento="' + esc(ev.id) + '">' +
        '<span class="pnl-dia grande' + (ev.fecha < hoyIso() ? " pasado" : "") + '"><b>' + (d ? d.getDate() : "–") + "</b><small>" + (d ? DIAS[d.getDay()] : "") + "</small></span>" +
        '<span class="pnl-evento-txt"><strong>' + esc(ev.nombre) + "</strong>" +
        '<small><span class="pnl-tipo-chip">' + ico(tipo.icono) + esc(tipo.nombre) + "</span>" + esc(espacio(ev.espacio).nombre) + " · " + esc(turnoNombre(ev.espacio, ev.turno)) + "</small></span>" +
        '<span class="pnl-evento-inv">' + ico("users") + "<b>" + miles(ev.invitados) + "</b></span>" +
        '<span class="pnl-evento-plata"><b>' + pesos(ev.total) + "</b><small>" + (ev.estado === "consulta" ? "Presupuestado" : saldo ? "Falta " + pesos(saldo) : "Pagado") + "</small></span>" +
        pildoraEstado(ev) +
        "</button>";
    });
    html += "</div></div>";
    return html;
  }

  function abrirEvento(id) {
    var ev = id
      ? P.copia(estado.eventos.filter(function (e) { return e.id === id; })[0])
      : { id: "", fecha: "", nombre: "", tipo: "cumple", cliente: "", telefono: "", espacio: C.espacios[0].id, turno: C.espacios[0].turnos[0].id, invitados: C.espacios[0].min, total: 0, sena: 0, estado: "senado", notas: "" };
    if (!ev) return;
    var opciones = function (lista, actual) {
      return lista
        .map(function (o) {
          return '<option value="' + esc(o.id) + '"' + (o.id === actual ? " selected" : "") + ">" + esc(o.nombre) + "</option>";
        })
        .join("");
    };
    var cuerpo =
      '<form class="pnl-form" id="form-evento" novalidate>' +
      campo("Nombre del evento", '<input name="nombre" required maxlength="80" placeholder="Ej.: 15 de Martina" value="' + esc(ev.nombre) + '">') +
      '<div class="pnl-dos">' +
      campo("Tipo", '<select name="tipo">' + opciones(P.TIPOS_EVENTO, ev.tipo) + "</select>") +
      campo("Estado", '<select name="estado">' + opciones(P.ESTADOS, ev.estado) + "</select>") +
      "</div>" +
      '<div class="pnl-dos">' +
      campo("Fecha", '<input type="date" name="fecha" required value="' + esc(ev.fecha) + '">') +
      campo("Invitados", '<input name="invitados" inputmode="numeric" maxlength="5" value="' + esc(ev.invitados) + '">') +
      "</div>" +
      '<div class="pnl-dos">' +
      campo("Espacio", '<select name="espacio">' + opciones(C.espacios, ev.espacio) + "</select>") +
      campo("Horario", '<select name="turno" id="ev-turno">' + opciones(espacio(ev.espacio).turnos, ev.turno) + "</select>") +
      "</div>" +
      '<p class="pnl-ayuda" id="ev-aviso" aria-live="polite"></p>' +
      '<div class="pnl-dos">' +
      campo("Total del evento", '<span class="pnl-plata"><i>$</i><input name="total" inputmode="numeric" maxlength="13" value="' + (ev.total ? miles(ev.total) : "") + '" placeholder="0"></span>') +
      campo("Cobrado (seña y pagos)", '<span class="pnl-plata"><i>$</i><input name="sena" inputmode="numeric" maxlength="13" value="' + (ev.sena ? miles(ev.sena) : "") + '" placeholder="0"></span>') +
      "</div>" +
      '<button type="button" class="pnl-sugerido" id="ev-sugerido"></button>' +
      '<div class="pnl-dos">' +
      campo("Cliente", '<input name="cliente" maxlength="60" placeholder="Quién contrata" value="' + esc(ev.cliente) + '">') +
      campo("Teléfono", '<input name="telefono" type="tel" inputmode="tel" maxlength="25" placeholder="Opcional" value="' + esc(ev.telefono) + '">') +
      "</div>" +
      campo("Notas", '<textarea name="notas" rows="3" maxlength="500" placeholder="Menú especial, horarios, pedidos del cliente…">' + esc(ev.notas) + "</textarea>") +
      "</form>";
    var pie =
      (id ? '<button type="button" class="pnl-btn peligro" id="ev-borrar">' + ico("trash-2") + "Borrar</button>" : "") +
      '<button type="button" class="pnl-btn sec" data-cerrar>Cancelar</button>' +
      '<button type="submit" form="form-evento" class="pnl-btn pri">' + ico("check") + (id ? "Guardar" : "Agregar evento") + "</button>";
    abrirHoja(id ? "Editar evento" : "Nuevo evento", cuerpo, pie);

    var f = $("form-evento");
    function revisar() {
      var esp = espacio(f.espacio.value);
      if (!esp.turnos.some(function (t) { return t.id === f.turno.value; })) {
        f.turno.innerHTML = opciones(esp.turnos, esp.turnos[0].id);
      }
      var msj = [];
      var inv = numero(f.invitados.value);
      if (inv && (inv < esp.min || inv > esp.max)) msj.push(esp.nombre + " recibe de " + esp.min + " a " + esp.max + " invitados.");
      var otro = estado.eventos.filter(function (e) {
        return e.id !== ev.id && e.fecha === f.fecha.value && P.eventoBloquea(e);
      })[0];
      if (otro) msj.push("Ese día ya está tomado por «" + otro.nombre + "».");
      if (P.BLOQUEAN.indexOf(f.estado.value) !== -1 && f.fecha.value >= hoyIso() && !otro) msj.push("Esta fecha va a aparecer como reservada en tu web.");
      $("ev-aviso").textContent = msj.join(" ");
      $("ev-aviso").classList.toggle("alerta", !!(otro || (inv && (inv < esp.min || inv > esp.max))));
      // Precio base con el cotizador (alquiler del espacio, sin extras)
      var cfg = configActual();
      var r = Q.cotizar(cfg, { espacio: esp.id, fecha: f.fecha.value, turno: f.turno.value, personas: inv || esp.min, items: {} });
      var sug = $("ev-sugerido");
      sug.hidden = !r.total;
      sug.setAttribute("data-monto", r.total);
      if (!sug.firstChild) sug.innerHTML = ico("sparkles") + "<span>Alquiler según tu lista: <b></b> (sin extras)</span><em>Usar</em>";
      sug.querySelector("b").textContent = pesos(r.total);
    }
    f.addEventListener("input", function (e) {
      if (e.target.name === "total" || e.target.name === "sena") {
        var v = numero(e.target.value);
        e.target.value = v ? miles(v) : "";
      }
      revisar();
    });
    f.addEventListener("change", revisar);
    $("ev-sugerido").addEventListener("click", function () {
      f.total.value = miles(this.getAttribute("data-monto"));
    });
    revisar();

    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var nombre = recortar(f.nombre.value, 80);
      if (!nombre) return marcarError(f.nombre, "Poné un nombre para reconocerlo.");
      if (!Q.parseFecha(f.fecha.value)) return marcarError(f.fecha, "Elegí la fecha.");
      var inv = numero(f.invitados.value);
      if (inv < 1 || inv > 5000) return marcarError(f.invitados, "Poné cuántos invitados (1 a 5.000).");
      var total = numero(f.total.value);
      var sena = numero(f.sena.value);
      if (sena > total) return marcarError(f.sena, "Lo cobrado no puede ser más que el total.");
      var datos = {
        id: ev.id || P.idNuevo("ev"),
        nombre: nombre,
        tipo: f.tipo.value,
        estado: f.estado.value,
        fecha: f.fecha.value,
        invitados: inv,
        espacio: f.espacio.value,
        turno: f.turno.value,
        total: total,
        sena: sena,
        cliente: recortar(f.cliente.value, 60),
        telefono: recortar(f.telefono.value, 25),
        notas: String(f.notas.value || "").trim().slice(0, 500),
      };
      var ok = cambiar(function () {
        var i = estado.eventos.findIndex(function (x) { return x.id === datos.id; });
        if (i === -1) estado.eventos.push(datos);
        else estado.eventos[i] = datos;
      }, id ? "Evento guardado." : "Evento agregado" + (P.eventoBloquea(datos) && datos.fecha >= hoyIso() ? ": la fecha ya figura reservada en tu web." : "."));
      if (ok) cerrarHoja();
    });
    if (id) {
      $("ev-borrar").addEventListener("click", function () {
        cerrarHoja();
        cambiar(function () {
          estado.eventos = estado.eventos.filter(function (x) { return x.id !== id; });
        }, "Borraste «" + ev.nombre + "».");
      });
    }
  }

  function campo(etiqueta, control, clase) {
    return '<label class="pnl-campo' + (clase ? " " + clase : "") + '"><span class="pnl-etiqueta">' + esc(etiqueta) + "</span>" + control + "</label>";
  }
  function marcarError(input, texto) {
    var c = input.closest(".pnl-campo");
    var viejo = c && c.querySelector(".pnl-error");
    if (viejo) viejo.remove();
    if (c) c.insertAdjacentHTML("beforeend", '<small class="pnl-error">' + esc(texto) + "</small>");
    input.setAttribute("aria-invalid", "true");
    input.focus();
    input.addEventListener("input", function limpiar() {
      input.removeAttribute("aria-invalid");
      var e = c && c.querySelector(".pnl-error");
      if (e) e.remove();
      input.removeEventListener("input", limpiar);
    });
  }

  /* ══════════ MENÚ Y PRECIOS ══════════ */
  function textoPrecio(it) {
    var p = it.precio || {};
    if (p.tipo === "incluido") return { monto: "Incluido", unidad: "" };
    if (p.tipo === "consultar") return { monto: "A consultar", unidad: "" };
    if (p.tipo === "por_persona") return { monto: pesos(p.valor), unidad: "por invitado" };
    if (p.tipo === "por_persona_cantidad") return { monto: pesos(p.valor), unidad: "por persona" };
    if (p.tipo === "por_cantidad") return { monto: pesos(p.valor), unidad: "por " + (p.unidad || "unidad") };
    if (p.tipo === "por_turno") {
      var v = Object.keys(p.valores || {}).map(function (k) { return p.valores[k]; });
      return { monto: v.length ? "Desde " + pesos(Math.min.apply(null, v)) : "–", unidad: "según horario" };
    }
    return { monto: pesos(p.valor), unidad: "precio fijo" };
  }

  function vistaPrecios() {
    var html = '<p class="pnl-intro">' + ico("sparkles") + "Cambiá un precio y listo: el cotizador de tu web ya calcula con el nuevo valor.</p>";

    html += '<section class="pnl-bloque"><div class="pnl-bloque-cab">' + baldosa("landmark", "marca") + '<div><h2>Alquiler de espacios</h2><p>Precio por horario de cada espacio</p></div></div><div class="pnl-espacios">';
    C.espacios.forEach(function (esp, ei) {
      var g = estado.espacios[ei];
      var fijo = (esp.precio && esp.precio.modelo) === "fijo";
      html +=
        '<article class="pnl-tarjeta pnl-espacio"><header>' + baldosa(esp.icono, flor(ei), "chica") +
        "<div><h3>" + esc(esp.nombre) + "</h3><small>" + esp.min + " a " + esp.max + " invitados · " + (fijo ? "alquiler fijo" : "por invitado") + "</small></div></header>" +
        esp.turnos
          .map(function (t, ti) {
            var valor = g ? g.turnos[ti].valor : t.valor;
            return (
              '<label class="pnl-turno">' + '<span class="pnl-turno-ico">' + ico(t.icono || "clock") + "</span>" +
              '<span class="pnl-turno-txt"><b>' + esc(t.nombre) + "</b><small>" + esc(t.horario || "") + "</small></span>" +
              '<span class="pnl-plata chica"><i>$</i><input inputmode="numeric" maxlength="11" data-turno="' + ei + ":" + ti + '" value="' + miles(valor) + '" aria-label="Precio ' + esc(esp.nombre + " " + t.nombre) + '"></span></label>'
            );
          })
          .join("") +
        "</article>";
    });
    html += "</div></section>";

    estado.adicionales.forEach(function (cat, ci) {
      var visibles = cat.items.filter(function (it) { return !it.oculto; }).length;
      html +=
        '<section class="pnl-bloque"><div class="pnl-bloque-cab">' + baldosa(cat.icono || "sparkles", flor(ci + 1)) +
        "<div><h2>" + esc(cat.titulo) + "</h2><p>" + visibles + " de " + cat.items.length + " opciones visibles en la web</p></div>" +
        '<div class="pnl-bloque-acc"><button type="button" class="pnl-icono-btn" data-cat-editar="' + ci + '" aria-label="Editar categoría ' + esc(cat.titulo) + '">' + ico("pencil") + "</button></div></div>" +
        '<div class="pnl-opciones">' +
        cat.items
          .map(function (it, ii) {
            var tp = textoPrecio(it);
            return (
              '<article class="pnl-opcion' + (it.oculto ? " oculta" : "") + '">' +
              '<button type="button" class="pnl-opcion-cuerpo" data-item="' + ci + ":" + ii + '" aria-label="Editar ' + esc(it.nombre) + '">' +
              baldosa(it.icono || "sparkles", flor(ci + 1), "chica") +
              '<span class="pnl-opcion-txt"><b>' + esc(it.nombre) + "</b><small>" + esc(it.desc || "") + "</small></span>" +
              '<span class="pnl-opcion-precio"><b>' + esc(tp.monto) + "</b><small>" + esc(tp.unidad) + "</small></span></button>" +
              '<label class="pnl-switch" title="' + (it.oculto ? "Oculta en la web" : "Visible en la web") + '"><input type="checkbox" data-visible="' + ci + ":" + ii + '"' + (it.oculto ? "" : " checked") + ' aria-label="Mostrar ' + esc(it.nombre) + ' en la web"><i></i></label>' +
              "</article>"
            );
          })
          .join("") +
        '<button type="button" class="pnl-opcion-nueva" data-item-nuevo="' + ci + '">' + ico("plus") + "<span>Agregar opción</span></button>" +
        "</div></section>";
    });
    html += '<button type="button" class="pnl-cat-nueva" data-accion="nueva-categoria">' + baldosa("list-plus", "suave") + "<span><b>Nueva categoría</b><small>Ej.: Decoración, Ambientación, Menú infantil</small></span></button>";
    return html;
  }

  function turnosConocidos() {
    var vistos = {};
    var lista = [];
    C.espacios.forEach(function (e) {
      e.turnos.forEach(function (t) {
        if (!vistos[t.id]) {
          vistos[t.id] = 1;
          lista.push({ id: t.id, nombre: t.nombre });
        }
      });
    });
    return lista;
  }

  function abrirItem(ci, ii) {
    var cat = estado.adicionales[ci];
    if (!cat) return;
    var nuevo = ii == null;
    var it = nuevo ? { id: "", icono: "sparkles", nombre: "", desc: "", precio: { tipo: "por_persona", valor: 0 } } : P.copia(cat.items[ii]);
    var borrador = it;

    function camposPrecio() {
      var p = borrador.precio;
      var h = "";
      if (["por_persona", "fijo", "por_cantidad", "por_persona_cantidad"].indexOf(p.tipo) !== -1) {
        h += campo(p.tipo === "fijo" ? "Precio" : p.tipo === "por_cantidad" ? "Precio por unidad" : "Precio por persona", '<span class="pnl-plata"><i>$</i><input name="valor" inputmode="numeric" maxlength="11" value="' + (p.valor ? miles(p.valor) : "") + '" placeholder="0"></span>');
      }
      if (p.tipo === "por_cantidad") {
        h += '<div class="pnl-dos">' + campo("Unidad", '<input name="unidad" maxlength="20" placeholder="mozo, máquina…" value="' + esc(p.unidad || "") + '">') + campo("Máximo", '<input name="max" inputmode="numeric" maxlength="3" value="' + esc(p.max || 10) + '">') + "</div>";
      }
      if (p.tipo === "por_turno") {
        h += '<div class="pnl-dos">' + turnosConocidos()
          .map(function (t) {
            var v = (p.valores || {})[t.id];
            return campo(t.nombre, '<span class="pnl-plata"><i>$</i><input data-valor-turno="' + esc(t.id) + '" inputmode="numeric" maxlength="11" value="' + (v ? miles(v) : "") + '" placeholder="0"></span>');
          })
          .join("") + "</div>";
      }
      if (p.tipo === "incluido") h += '<p class="pnl-ayuda">Aparece en la web como incluido, sin sumar al total.</p>';
      if (p.tipo === "consultar") h += '<p class="pnl-ayuda">Figura en el presupuesto como «a consultar»: el precio se lo pasás por WhatsApp.</p>';
      return h;
    }

    var tipos = P.TIPOS_PRECIO.map(function (t) {
      return '<option value="' + t.id + '"' + (t.id === it.precio.tipo ? " selected" : "") + ">" + esc(t.nombre) + "</option>";
    }).join("");
    var iconos = ICONOS_OPCION.map(function (n) {
      return '<label class="pnl-ico-opc"><input type="radio" name="icono" value="' + n + '"' + (n === it.icono ? " checked" : "") + ' aria-label="' + n + '"><span>' + ico(n) + "</span></label>";
    }).join("");
    var espacios = C.espacios
      .map(function (e) {
        var marcado = !it.espacios || it.espacios.indexOf(e.id) !== -1;
        return '<label class="pnl-check"><input type="checkbox" name="espacios" value="' + esc(e.id) + '"' + (marcado ? " checked" : "") + "><span>" + esc(e.nombre) + "</span></label>";
      })
      .join("");

    var cuerpo =
      '<form class="pnl-form" id="form-item" novalidate>' +
      '<div class="pnl-vista-previa" id="item-previa"></div>' +
      campo("Nombre", '<input name="nombre" required maxlength="50" placeholder="Ej.: Mesa de quesos" value="' + esc(it.nombre) + '">') +
      campo("Descripción corta", '<input name="desc" maxlength="70" placeholder="Ej.: Para 50 personas, con panes" value="' + esc(it.desc) + '">') +
      campo("Cómo se cobra", '<select name="tipo">' + tipos + "</select>") +
      '<div id="item-precio">' + camposPrecio() + "</div>" +
      '<fieldset class="pnl-campo"><legend>Ícono</legend><div class="pnl-iconos">' + iconos + "</div></fieldset>" +
      '<fieldset class="pnl-campo"><legend>Se ofrece en</legend><div class="pnl-checks">' + espacios + "</div></fieldset>" +
      "</form>";
    var pie =
      (!nuevo ? '<button type="button" class="pnl-btn peligro" id="item-borrar">' + ico("trash-2") + "Borrar</button>" : "") +
      '<button type="button" class="pnl-btn sec" data-cerrar>Cancelar</button>' +
      '<button type="submit" form="form-item" class="pnl-btn pri">' + ico("check") + (nuevo ? "Agregar" : "Guardar") + "</button>";
    abrirHoja(nuevo ? "Nueva opción en " + cat.titulo : "Editar opción", cuerpo, pie);

    var f = $("form-item");
    function leerPrecio() {
      var p = { tipo: f.tipo.value };
      if (f.valor) p.valor = numero(f.valor.value);
      if (p.tipo === "por_cantidad") {
        p.unidad = recortar(f.unidad.value, 20) || "unidad";
        p.max = Math.min(99, Math.max(1, numero(f.max.value) || 10));
        if (borrador.precio.sugerido) p.sugerido = borrador.precio.sugerido;
      }
      if (p.tipo === "por_turno") {
        p.valores = {};
        f.querySelectorAll("[data-valor-turno]").forEach(function (i) {
          p.valores[i.getAttribute("data-valor-turno")] = numero(i.value);
        });
      }
      return p;
    }
    function previa() {
      var icono = (f.querySelector('input[name="icono"]:checked') || {}).value || "sparkles";
      var tmp = { precio: leerPrecio() };
      var tp = textoPrecio(tmp);
      $("item-previa").innerHTML =
        '<span class="pnl-previa-sobre">Así se ve en tu web</span><div class="pnl-previa-tarjeta">' + baldosa(icono, "acento") +
        "<b>" + esc(recortar(f.nombre.value, 50) || "Nombre de la opción") + "</b><small>" + esc(recortar(f.desc.value, 70) || "Descripción corta") + "</small>" +
        '<span class="pnl-previa-precio"><b>' + esc(tp.monto) + "</b> " + esc(tp.unidad) + "</span></div>";
    }
    f.addEventListener("change", function (e) {
      if (e.target.name === "tipo") {
        borrador.precio = Object.assign({}, leerPrecioSeguro(), { tipo: f.tipo.value });
        $("item-precio").innerHTML = camposPrecio();
      }
      previa();
    });
    function leerPrecioSeguro() {
      var p = {};
      if (f.valor) p.valor = numero(f.valor.value);
      return p;
    }
    f.addEventListener("input", function (e) {
      if (e.target.name === "valor" || e.target.hasAttribute("data-valor-turno")) {
        var v = numero(e.target.value);
        e.target.value = v ? miles(v) : "";
      }
      previa();
    });
    previa();

    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var nombre = recortar(f.nombre.value, 50);
      if (!nombre) return marcarError(f.nombre, "Poné el nombre de la opción.");
      var precio = leerPrecio();
      if (f.valor && !precio.valor) return marcarError(f.valor, "Poné el precio (o elegí «A consultar»).");
      var esp = [].slice.call(f.querySelectorAll('input[name="espacios"]:checked')).map(function (i) { return i.value; });
      if (!esp.length) return marcarError(f.querySelector('input[name="espacios"]'), "Elegí al menos un espacio.");
      var datos = Object.assign({}, nuevo ? {} : cat.items[ii], {
        id: it.id || P.idNuevo("op"),
        nombre: nombre,
        desc: recortar(f.desc.value, 70),
        icono: (f.querySelector('input[name="icono"]:checked') || {}).value || "sparkles",
        precio: precio,
      });
      if (esp.length === C.espacios.length) delete datos.espacios;
      else datos.espacios = esp;
      var ok = cambiar(function () {
        if (nuevo) estado.adicionales[ci].items.push(datos);
        else estado.adicionales[ci].items[ii] = datos;
      }, nuevo ? "Agregaste «" + nombre + "»: ya aparece en el cotizador." : "Guardado. El cotizador ya usa el precio nuevo.");
      if (ok) cerrarHoja();
    });
    if (!nuevo) {
      $("item-borrar").addEventListener("click", function () {
        cerrarHoja();
        cambiar(function () {
          estado.adicionales[ci].items.splice(ii, 1);
        }, "Borraste «" + it.nombre + "».");
      });
    }
  }

  function abrirCategoria(ci) {
    var nueva = ci == null;
    var cat = nueva ? { id: "", titulo: "", icono: "sparkles", nota: "", items: [] } : estado.adicionales[ci];
    var iconos = ICONOS_OPCION.map(function (n) {
      return '<label class="pnl-ico-opc"><input type="radio" name="icono" value="' + n + '"' + (n === cat.icono ? " checked" : "") + ' aria-label="' + n + '"><span>' + ico(n) + "</span></label>";
    }).join("");
    var cuerpo =
      '<form class="pnl-form" id="form-cat" novalidate>' +
      campo("Nombre de la categoría", '<input name="titulo" required maxlength="40" placeholder="Ej.: Decoración" value="' + esc(cat.titulo) + '">') +
      campo("Aclaración (opcional)", '<input name="nota" maxlength="120" placeholder="Se muestra arriba de las opciones" value="' + esc(cat.nota || "") + '">') +
      '<fieldset class="pnl-campo"><legend>Ícono</legend><div class="pnl-iconos">' + iconos + "</div></fieldset>" +
      (nueva ? '<p class="pnl-ayuda">Después le sumás las opciones con «Agregar opción». Si queda vacía, no se muestra en la web.</p>' : "") +
      "</form>";
    var pie =
      (!nueva ? '<button type="button" class="pnl-btn peligro" id="cat-borrar">' + ico("trash-2") + "Borrar</button>" : "") +
      '<button type="button" class="pnl-btn sec" data-cerrar>Cancelar</button>' +
      '<button type="submit" form="form-cat" class="pnl-btn pri">' + ico("check") + (nueva ? "Crear" : "Guardar") + "</button>";
    abrirHoja(nueva ? "Nueva categoría" : "Editar categoría", cuerpo, pie);
    var f = $("form-cat");
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var titulo = recortar(f.titulo.value, 40);
      if (!titulo) return marcarError(f.titulo, "Poné un nombre.");
      var icono = (f.querySelector('input[name="icono"]:checked') || {}).value || "sparkles";
      var nota = recortar(f.nota.value, 120);
      var ok = cambiar(function () {
        if (nueva) estado.adicionales.push({ id: P.idNuevo("cat"), titulo: titulo, icono: icono, nota: nota, items: [] });
        else Object.assign(estado.adicionales[ci], { titulo: titulo, icono: icono, nota: nota });
      }, nueva ? "Creaste «" + titulo + "». Sumale opciones." : "Categoría guardada.");
      if (ok) {
        cerrarHoja();
        if (nueva) {
          var ultimo = document.querySelectorAll(".pnl-bloque");
          if (ultimo.length) ultimo[ultimo.length - 1].scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
    });
    if (!nueva) {
      $("cat-borrar").addEventListener("click", function () {
        cerrarHoja();
        cambiar(function () {
          estado.adicionales.splice(ci, 1);
        }, "Borraste la categoría «" + cat.titulo + "».");
      });
    }
  }

  /* ══════════ FOTOS ══════════ */
  function vistaFotos() {
    var usado = bytesUsados();
    var limite = 5 * 1024 * 1024;
    var pct = Math.min(100, Math.round((usado / limite) * 100));
    var cats = (C.galeria && C.galeria.categorias) || [];
    var html =
      '<section class="pnl-bloque"><div class="pnl-bloque-cab">' + baldosa("image-plus", "marca") + '<div><h2>Foto de portada</h2><p>Es lo primero que ve el cliente al entrar</p></div></div>' +
      '<div class="pnl-portada">' +
      (estado.hero ? '<img src="' + esc(estado.hero) + '" alt="Portada actual">' : '<div class="pnl-portada-vacia">' + baldosa("image-plus", "suave", "grande") + "<p>Sin foto de portada</p></div>") +
      '<div class="pnl-portada-acc"><button type="button" class="pnl-btn claro" data-accion="subir-portada">' + ico("upload") + "Cambiar portada</button></div></div></section>";

    html +=
      '<section class="pnl-bloque"><div class="pnl-bloque-cab">' + baldosa("images", "acento") + "<div><h2>Galería</h2><p>" + estado.galeria.length + " fotos · la primera sale grande</p></div></div>" +
      '<div class="pnl-galeria">' +
      estado.galeria
        .map(function (f, i) {
          return (
            '<article class="pnl-foto">' +
            '<div class="pnl-foto-img"><img loading="lazy" src="' + esc(f.src) + '" alt="">' + (i === 0 ? '<span class="pnl-foto-tag">' + ico("star") + "Destacada</span>" : "") +
            '<div class="pnl-foto-acc">' +
            '<button type="button" class="pnl-mini-btn" data-foto-mover="' + i + ':-1" aria-label="Mover antes"' + (i === 0 ? " disabled" : "") + ">" + ico("arrow-left") + "</button>" +
            '<button type="button" class="pnl-mini-btn" data-foto-mover="' + i + ':1" aria-label="Mover después"' + (i === estado.galeria.length - 1 ? " disabled" : "") + ">" + ico("arrow-right") + "</button>" +
            '<button type="button" class="pnl-mini-btn rojo" data-foto-borrar="' + i + '" aria-label="Borrar foto">' + ico("trash-2") + "</button>" +
            "</div></div>" +
            '<div class="pnl-foto-datos"><input data-foto-alt="' + i + '" maxlength="70" value="' + esc(f.alt) + '" placeholder="Qué se ve en la foto" aria-label="Descripción de la foto">' +
            '<select data-foto-cat="' + i + '" aria-label="Categoría">' +
            cats.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === f.categoria ? " selected" : "") + ">" + esc(c.nombre) + "</option>"; }).join("") +
            "</select></div></article>"
          );
        })
        .join("") +
      '<button type="button" class="pnl-foto-nueva" data-accion="subir-galeria">' + baldosa("image-plus", "suave", "grande") + "<b>Subir fotos</b><small>Podés elegir varias</small></button>" +
      "</div></section>";

    html += '<section class="pnl-bloque"><div class="pnl-bloque-cab">' + baldosa("landmark", "marca") + "<div><h2>Fotos de cada espacio</h2><p>Se ven en el cotizador al elegir el espacio</p></div></div>";
    C.espacios.forEach(function (esp, ei) {
      var fotos = estado.espacios[ei] ? estado.espacios[ei].fotos : [];
      html +=
        '<article class="pnl-tarjeta pnl-esp-fotos"><header>' + baldosa(esp.icono, flor(ei), "chica") + "<div><h3>" + esc(esp.nombre) + "</h3><small>" + fotos.length + " fotos</small></div></header>" +
        '<div class="pnl-tira">' +
        fotos
          .map(function (src, fi) {
            return '<div class="pnl-tira-foto"><img loading="lazy" src="' + esc(src) + '" alt=""><button type="button" class="pnl-mini-btn rojo" data-esp-borrar="' + ei + ":" + fi + '" aria-label="Borrar foto de ' + esc(esp.nombre) + '">' + ico("trash-2") + "</button></div>";
          })
          .join("") +
        '<button type="button" class="pnl-tira-nueva" data-esp-subir="' + ei + '" aria-label="Agregar foto a ' + esc(esp.nombre) + '">' + ico("plus") + "</button></div></article>";
    });
    html += "</section>";

    html +=
      '<div class="pnl-espacio-usado"><div><b>Lugar usado en este navegador</b><small>' + (usado / 1048576).toFixed(1).replace(".", ",") + " MB de unos 5 MB · las fotos se achican solas</small></div>" +
      '<span class="pnl-medidor"><i style="width:' + Math.max(2, pct) + '%"></i></span></div>';
    return html;
  }

  /* Achica la foto antes de guardarla (para que entren varias) */
  function achicar(archivo, lado) {
    return new Promise(function (ok, mal) {
      if (!archivo || !/^image\//.test(archivo.type)) return mal(new Error("tipo"));
      if (archivo.size > 20 * 1024 * 1024) return mal(new Error("pesada"));
      var url = URL.createObjectURL(archivo);
      var img = new Image();
      img.onload = function () {
        var k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement("canvas");
        c.width = Math.round(img.naturalWidth * k);
        c.height = Math.round(img.naturalHeight * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var d = c.toDataURL("image/webp", 0.8);
        if (d.indexOf("data:image/webp") !== 0) d = c.toDataURL("image/jpeg", 0.82);
        ok(d);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        mal(new Error("rota"));
      };
      img.src = url;
    });
  }

  function elegirFotos(multiple, lado, alListo) {
    var inp = $("pnl-archivo");
    inp.multiple = !!multiple;
    inp.value = "";
    inp.onchange = function () {
      var archivos = [].slice.call(inp.files || []).slice(0, 12);
      if (!archivos.length) return;
      aviso("Preparando " + (archivos.length > 1 ? archivos.length + " fotos" : "la foto") + "…", { espera: true });
      Promise.all(
        archivos.map(function (a) {
          return achicar(a, lado).catch(function () {
            return null;
          });
        })
      ).then(function (datos) {
        var buenas = datos.filter(Boolean);
        if (!buenas.length) return aviso("No pudimos leer esa imagen. Probá con una foto JPG o PNG.", { tipo: "error" });
        alListo(buenas, archivos.length - buenas.length);
      });
    };
    inp.click();
  }

  /* ══════════ Hoja para editar (lateral en compu, desde abajo en celular) ══════════ */
  var focoPrevio = null;
  function abrirHoja(titulo, cuerpo, pie) {
    focoPrevio = document.activeElement;
    $("pnl-hoja-titulo").textContent = titulo;
    $("pnl-hoja-cuerpo").innerHTML = cuerpo;
    $("pnl-hoja-pie").innerHTML = pie;
    document.querySelector(".pnl-hoja-cabeza [data-cerrar]").innerHTML = ico("x");
    $("pnl-hoja").hidden = false;
    document.body.classList.add("con-hoja");
    requestAnimationFrame(function () {
      $("pnl-hoja").classList.add("abierta");
      var primero = $("pnl-hoja-cuerpo").querySelector("input:not([type=radio]):not([type=checkbox]), select, textarea");
      if (primero && window.matchMedia("(min-width: 1024px)").matches) primero.focus();
      else $("pnl-hoja-titulo").setAttribute("tabindex", "-1"), $("pnl-hoja-titulo").focus();
    });
  }
  function cerrarHoja() {
    var h = $("pnl-hoja");
    if (h.hidden) return;
    h.classList.remove("abierta");
    document.body.classList.remove("con-hoja");
    setTimeout(function () {
      h.hidden = true;
      $("pnl-hoja-cuerpo").innerHTML = "";
    }, 220);
    if (focoPrevio && document.contains(focoPrevio)) focoPrevio.focus();
  }

  /* ══════════ Aviso con "Deshacer" ══════════ */
  var timerAviso = null;
  function aviso(texto, op) {
    op = op || {};
    var a = $("pnl-aviso");
    a.className = "pnl-aviso" + (op.tipo === "error" ? " error" : "");
    a.innerHTML =
      '<span class="pnl-aviso-ico">' + ico(op.tipo === "error" ? "x" : op.espera ? "clock" : "check") + "</span><span>" + esc(texto) + "</span>" +
      (op.deshacer ? '<button type="button" id="pnl-deshacer">Deshacer</button>' : "");
    a.hidden = false;
    requestAnimationFrame(function () {
      a.classList.add("visible");
    });
    if (op.deshacer) {
      $("pnl-deshacer").onclick = function () {
        estado = JSON.parse(op.deshacer);
        guardar();
        render();
        aviso("Listo, quedó como antes.");
      };
    }
    clearTimeout(timerAviso);
    if (!op.espera) {
      timerAviso = setTimeout(function () {
        a.classList.remove("visible");
        setTimeout(function () {
          a.hidden = true;
        }, 250);
      }, op.deshacer ? 6000 : 3500);
    }
  }

  /* ══════════ Eventos de la página ══════════ */
  function enlazar() {
    var cont = $("pnl-contenido");
    document.addEventListener("click", function (e) {
      var t = e.target;
      var b;
      if (t.closest("[data-cerrar]")) return cerrarHoja();
      if ((b = t.closest("[data-accion]"))) {
        var acc = b.getAttribute("data-accion");
        if (acc === "nuevo-evento") return abrirEvento(null);
        if (acc === "nueva-categoria") return abrirCategoria(null);
        if (acc === "subir-portada")
          return elegirFotos(false, 2000, function (d) {
            cambiar(function () {
              estado.hero = d[0];
            }, "Portada nueva. Ya se ve en tu web.");
          });
        if (acc === "subir-galeria") {
          if (vista !== "fotos") irA("fotos");
          return elegirFotos(true, 1400, function (d, fallidas) {
            var cat = ((C.galeria && C.galeria.categorias) || [{ id: "" }])[0].id;
            cambiar(function () {
              d.forEach(function (src) {
                estado.galeria.push({ src: src, categoria: cat, alt: "" });
              });
            }, (d.length > 1 ? "Subiste " + d.length + " fotos" : "Subiste la foto") + (fallidas ? " (" + fallidas + " no se pudieron leer)" : "") + ". Poneles una descripción.");
          });
        }
      }
      if ((b = t.closest("[data-evento]"))) return abrirEvento(b.getAttribute("data-evento"));
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") cerrarHoja();
      if ((e.key === "Enter" || e.key === " ") && e.target.matches("article[data-evento]")) {
        e.preventDefault();
        abrirEvento(e.target.getAttribute("data-evento"));
      }
    });

    cont.addEventListener("click", function (e) {
      var t = e.target;
      var b;
      if ((b = t.closest("[data-filtro]"))) {
        filtroEventos = b.getAttribute("data-filtro");
        return render();
      }
      if ((b = t.closest("[data-item]"))) {
        var p = b.getAttribute("data-item").split(":").map(Number);
        return abrirItem(p[0], p[1]);
      }
      if ((b = t.closest("[data-item-nuevo]"))) return abrirItem(Number(b.getAttribute("data-item-nuevo")), null);
      if ((b = t.closest("[data-cat-editar]"))) return abrirCategoria(Number(b.getAttribute("data-cat-editar")));
      if ((b = t.closest("[data-foto-mover]"))) {
        var m = b.getAttribute("data-foto-mover").split(":").map(Number);
        return cambiar(function () {
          var g = estado.galeria;
          var j = m[0] + m[1];
          if (j < 0 || j >= g.length) return;
          var x = g[m[0]];
          g[m[0]] = g[j];
          g[j] = x;
        }, "Orden cambiado.");
      }
      if ((b = t.closest("[data-foto-borrar]"))) {
        var i = Number(b.getAttribute("data-foto-borrar"));
        return cambiar(function () {
          estado.galeria.splice(i, 1);
        }, "Foto borrada de la galería.");
      }
      if ((b = t.closest("[data-esp-borrar]"))) {
        var q = b.getAttribute("data-esp-borrar").split(":").map(Number);
        return cambiar(function () {
          estado.espacios[q[0]].fotos.splice(q[1], 1);
        }, "Foto borrada.");
      }
      if ((b = t.closest("[data-esp-subir]"))) {
        var ei = Number(b.getAttribute("data-esp-subir"));
        return elegirFotos(true, 1400, function (d) {
          cambiar(function () {
            estado.espacios[ei].fotos = estado.espacios[ei].fotos.concat(d);
          }, "Fotos agregadas a " + C.espacios[ei].nombre + ".");
        });
      }
    });

    cont.addEventListener("input", function (e) {
      var t = e.target;
      if (t.id === "pnl-buscar") {
        busqueda = recortar(t.value, 60);
        return render();
      }
      if (t.hasAttribute("data-turno")) {
        var v = numero(t.value);
        t.value = v ? miles(v) : "";
      }
    });

    cont.addEventListener("change", function (e) {
      var t = e.target;
      if (t.hasAttribute("data-turno")) {
        var p = t.getAttribute("data-turno").split(":").map(Number);
        var v = numero(t.value);
        if (!v) {
          t.value = miles(estado.espacios[p[0]].turnos[p[1]].valor);
          return aviso("El precio no puede quedar vacío.", { tipo: "error" });
        }
        return cambiar(function () {
          estado.espacios[p[0]].turnos[p[1]].valor = v;
        }, C.espacios[p[0]].nombre + " · " + C.espacios[p[0]].turnos[p[1]].nombre + ": ahora " + pesos(v) + ".");
      }
      if (t.hasAttribute("data-visible")) {
        var q = t.getAttribute("data-visible").split(":").map(Number);
        var it = estado.adicionales[q[0]].items[q[1]];
        return cambiar(function () {
          if (t.checked) delete it.oculto;
          else it.oculto = true;
        }, "«" + it.nombre + "» " + (t.checked ? "vuelve a verse en la web." : "ya no se muestra en la web."));
      }
      if (t.hasAttribute("data-foto-alt")) {
        var i = Number(t.getAttribute("data-foto-alt"));
        return cambiar(function () {
          estado.galeria[i].alt = recortar(t.value, 70);
        }, "Descripción guardada.");
      }
      if (t.hasAttribute("data-foto-cat")) {
        var j = Number(t.getAttribute("data-foto-cat"));
        return cambiar(function () {
          estado.galeria[j].categoria = t.value;
        }, "Categoría cambiada.");
      }
    });
  }

  iniciarMarco();
  enlazar();
  render();
})();
