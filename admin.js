/* ══════════════════════════════════════════════════════════════
   PANEL DEL SALÓN — fotos de la web, historial de eventos, precios y "Mi salón".
   Demo (/admin.html): todo se guarda en este navegador (localStorage).
   Salón real (/<salon>/admin): el servidor manda PANEL_NUBE y cada cambio
   se guarda en la base (Supabase) a través del Worker.
   Avisos con "Deshacer": nunca confirm() ni alert().
   ══════════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  /* global SALON_CONFIG */
  var BASE = SALON_CONFIG;
  var C = BASE;
  var NUBE = window.PANEL_NUBE || null;
  var cuenta = NUBE ? NUBE.cuenta : null;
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
    { id: "stock", nombre: "Juegos y lugares", corto: "Juegos", icono: "castle", sobre: "Lo tuyo y lo que se habilita" },
    { id: "precios", nombre: "Menú y precios", corto: "Precios", icono: "tag", sobre: "Lo que ve el cliente en el cotizador" },
    { id: "fotos", nombre: "Fotos de la web", corto: "Fotos", icono: "images", sobre: "Portada, galería y espacios" },
    { id: "salon", nombre: "Mi salón", corto: "Salón", icono: "store", sobre: "Datos, estilo, espacios y cobros" },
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
  C = P.conSalon(BASE, estado.salon);
  var vista = "inicio";
  var filtroEventos = "proximos";
  var busqueda = "";

  function cargar() {
    if (NUBE) return P.normalizar(BASE, NUBE.datos);
    try {
      var g = localStorage.getItem(P.CLAVE);
      if (g) return P.normalizar(C, JSON.parse(g));
    } catch (e) {}
    return P.estadoInicial(C);
  }
  function guardar() {
    if (NUBE) {
      programarGuardado();
      return true;
    }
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

  /* ══════════ Guardado en la nube (salón real) ══════════ */
  var version = NUBE ? NUBE.version : 0;
  var tGuardar = null;
  var enVuelo = false;
  var pendiente = false;
  var reintentos = 0;

  function api(metodo, ruta, cuerpo, tipo) {
    return fetch(ruta, {
      method: metodo,
      credentials: "same-origin",
      headers: { "Content-Type": tipo || "application/json", "X-Salon": "1" },
      body: cuerpo,
    }).then(function (r) {
      return r
        .json()
        .catch(function () {
          return {};
        })
        .then(function (d) {
          if (r.status === 401 && d.codigo === "sesion") location.href = "/ingresar?salon=" + encodeURIComponent(NUBE.slug);
          return { ok: r.ok, status: r.status, datos: d };
        });
    });
  }
  function marcarGuardado(cual) {
    document.body.setAttribute("data-guardado", cual);
    var m = $("pnl-nube");
    if (!m) return;
    var t = { guardando: ["clock", "Guardando…"], ok: ["circle-check", "Guardado en la nube"], error: ["circle-alert", "Sin guardar: reintentando"] }[cual];
    m.innerHTML = ico(t[0]) + "<span>" + t[1] + "</span>";
  }
  function programarGuardado() {
    pendiente = true;
    marcarGuardado("guardando");
    clearTimeout(tGuardar);
    tGuardar = setTimeout(subir, 600);
  }
  function subir() {
    if (enVuelo) return;
    enVuelo = true;
    pendiente = false;
    api("PUT", "api/panel", JSON.stringify({ datos: estado, version: version }))
      .then(function (r) {
        if (r.ok) {
          version = r.datos.version;
          reintentos = 0;
          if (!pendiente) marcarGuardado("ok");
          return;
        }
        if (r.status === 409 && r.datos.datos) {
          estado = P.normalizar(BASE, r.datos.datos);
          version = r.datos.version;
          pendiente = false;
          marcarGuardado("ok");
          render();
          aviso(r.datos.error, { tipo: "error" });
          return;
        }
        if (r.status === 401) return;
        pendiente = true;
        aviso(r.datos.error || "No pudimos guardar. Revisá la conexión: reintentamos solos.", { tipo: "error" });
        marcarGuardado("error");
      })
      .catch(function () {
        pendiente = true;
        marcarGuardado("error");
      })
      .then(function () {
        enVuelo = false;
        if (pendiente) {
          reintentos++;
          clearTimeout(tGuardar);
          tGuardar = setTimeout(subir, reintentos > 1 ? Math.min(30000, 4000 * reintentos) : 600);
        }
      });
  }
  if (NUBE) {
    window.addEventListener("beforeunload", function (e) {
      if (pendiente || enVuelo) {
        e.preventDefault();
        e.returnValue = "";
      }
    });
  }

  /* Sube las fotos achicadas a la nube y devuelve sus direcciones */
  function subirFotos(datosUrl) {
    return Promise.all(
      datosUrl.map(function (d) {
        return fetch(d)
          .then(function (r) {
            return r.blob();
          })
          .then(function (blob) {
            return api("POST", "api/foto", blob, blob.type);
          })
          .then(function (r) {
            return r.ok ? r.datos.src : null;
          })
          .catch(function () {
            return null;
          });
      })
    );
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
  function pintarMarca() {
    var m = C.marca;
    document.title = "Panel · " + m.nombre;
    var colores = m.colores || {};
    var raiz = document.documentElement.style;
    if (colores.primario) raiz.setProperty("--p-marca", colores.primario);
    else raiz.removeProperty("--p-marca");
    if (colores.acento) raiz.setProperty("--p-acento", colores.acento);
    else raiz.removeProperty("--p-acento");
    var logo = m.logo ? '<img src="' + esc(m.logo) + '" alt="">' : ico(m.logoEmoji || "sparkles");
    $("pnl-marca").innerHTML =
      '<span class="pnl-logo">' + logo + '</span><span class="pnl-marca-txt"><strong>' + esc(m.nombre) + "</strong><small>Panel del salón</small></span>";
    $("pnl-barra-marca").innerHTML = '<span class="pnl-logo chico">' + logo + "</span>";
  }

  function iniciarMarco() {
    pintarMarca();
    $("pnl-ver-web-lat").innerHTML = ico("external-link") + "<span>Ver mi web</span>";
    if (NUBE) {
      $("pnl-ver-web-lat").insertAdjacentHTML("afterend", '<span class="pnl-nube" id="pnl-nube" role="status"></span>');
      marcarGuardado("ok");
      pintarFranjaPlan();
    }

    var d = C.demo || {};
    if (d.activa) {
      var f = $("pnl-demo");
      f.hidden = false;
      f.innerHTML =
        '<span class="pnl-demo-txt"><b>Demo</b> Lo que cambies se guarda en este navegador y se ve en la web.</span>' +
        '<button type="button" id="pnl-reiniciar">' + ico("rotate-ccw") + "Volver a la demo</button>" +
        '<a class="pnl-demo-cta" href="/registro">Crear el de mi salón gratis</a>';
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
    C = P.conSalon(BASE, estado.salon);
    pintarMarca();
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
    if (vista === "stock") accion = '<button type="button" class="pnl-btn pri" data-accion="nuevo-stock">' + ico("plus") + '<span>Agregar <span class="solo-escritorio-i">juego</span></span></button>';
    if (vista === "precios") accion = '<button type="button" class="pnl-btn pri" data-accion="nueva-categoria">' + ico("plus") + '<span>Nueva <span class="solo-escritorio-i">categoría</span></span></button>';
    if (vista === "fotos") accion = '<button type="button" class="pnl-btn pri" data-accion="subir-galeria">' + ico("upload") + '<span>Subir <span class="solo-escritorio-i">fotos</span></span></button>';
    $("pnl-acciones").innerHTML = verWeb + verWebMovil + accion;

    var html = "";
    if (vista === "inicio") html = vistaInicio();
    if (vista === "eventos") html = vistaEventos();
    if (vista === "precios") html = vistaPrecios();
    if (vista === "fotos") html = vistaFotos();
    if (vista === "stock") html = vistaStock();
    if (vista === "salon") html = vistaSalon();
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
    html += primerosPasos();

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
        "</div>" +
        '<button type="button" class="pnl-proximo-org" data-evento-org="' + esc(p.id) + '">' + ico("clipboard-list") + "<span>" + (textoOrg(p) ? esc(textoOrg(p)) : "Organizar personal, música y juegos") + "</span>" + ico("arrow-right") + "</button>" +
        "</article>";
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
        '<small><span class="pnl-tipo-chip">' + ico(tipo.icono) + esc(tipo.nombre) + "</span>" + esc(espacio(ev.espacio).nombre) + " · " + esc(turnoNombre(ev.espacio, ev.turno)) + "</small>" +
        (textoOrg(ev) ? '<small class="pnl-evento-org">' + ico("clipboard-list") + "<span>" + esc(textoOrg(ev)) + "</span></small>" : "") + "</span>" +
        '<span class="pnl-evento-inv">' + ico("users") + "<b>" + miles(ev.invitados) + "</b></span>" +
        '<span class="pnl-evento-plata"><b>' + pesos(ev.total) + "</b><small>" + (ev.estado === "consulta" ? "Presupuestado" : saldo ? "Falta " + pesos(saldo) : "Pagado") + "</small></span>" +
        pildoraEstado(ev) +
        "</button>";
    });
    html += "</div></div>";
    return html;
  }

  function abrirEvento(id, pestana) {
    var ev = id
      ? P.copia(estado.eventos.filter(function (e) { return e.id === id; })[0])
      : { id: "", fecha: "", nombre: "", tipo: "cumple", cliente: "", telefono: "", espacio: C.espacios[0].id, turno: C.espacios[0].turnos[0].id, invitados: C.espacios[0].min, total: 0, sena: 0, estado: "senado", notas: "", org: P.orgVacia() };
    if (!ev) return;
    var org = P.normalizarOrg(ev.org);
    var opciones = function (lista, actual) {
      return lista
        .map(function (o) {
          return '<option value="' + esc(o.id) + '"' + (o.id === actual ? " selected" : "") + ">" + esc(o.nombre) + "</option>";
        })
        .join("");
    };
    var cuentaOrg = org.personal.length + org.shows.length + org.juegos.length;
    var cuerpo =
      '<div class="pnl-pestanas" role="tablist">' +
      '<button type="button" role="tab" data-pestana="datos" aria-selected="true">' + ico("calendar-heart") + "Datos</button>" +
      '<button type="button" role="tab" data-pestana="org" aria-selected="false">' + ico("clipboard-list") + "Organización" + (cuentaOrg ? "<em>" + cuentaOrg + "</em>" : "") + "</button></div>" +
      '<form class="pnl-form" id="form-evento" novalidate>' +
      '<div class="pnl-pestana-panel" data-panel="datos">' +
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
      "</div>" +
      '<div class="pnl-pestana-panel pnl-org" data-panel="org" id="ev-org" hidden></div>' +
      "</form>";
    var pie =
      (id ? '<button type="button" class="pnl-btn peligro" id="ev-borrar">' + ico("trash-2") + "Borrar</button>" : "") +
      '<button type="button" class="pnl-btn sec" data-cerrar>Cancelar</button>' +
      '<button type="submit" form="form-evento" class="pnl-btn pri">' + ico("check") + (id ? "Guardar" : "Agregar evento") + "</button>";
    abrirHoja(id ? "Editar evento" : "Nuevo evento", cuerpo, pie);

    var f = $("form-evento");
    var datosEvento = function () {
      return { id: ev.id, fecha: f.fecha.value, invitados: numero(f.invitados.value), total: numero(f.total.value) };
    };
    var pintarOrg = enlazarOrg($("ev-org"), ev, org, datosEvento);
    function mostrar(cual) {
      document.querySelectorAll("[data-pestana]").forEach(function (b) {
        b.setAttribute("aria-selected", String(b.getAttribute("data-pestana") === cual));
      });
      f.querySelectorAll("[data-panel]").forEach(function (x) {
        x.hidden = x.getAttribute("data-panel") !== cual;
      });
      document.querySelector(".pnl-hoja-panel").classList.toggle("ancha", cual === "org");
      if (cual === "org") pintarOrg();
      $("pnl-hoja-cuerpo").scrollTop = 0;
    }
    document.querySelectorAll("[data-pestana]").forEach(function (b) {
      b.addEventListener("click", function () {
        mostrar(b.getAttribute("data-pestana"));
      });
    });
    var errorDatos = function (input, texto) {
      mostrar("datos");
      return marcarError(input, texto);
    };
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
      if (e.target.closest("#ev-org")) return;
      if (e.target.name === "total" || e.target.name === "sena") {
        var v = numero(e.target.value);
        e.target.value = v ? miles(v) : "";
      }
      revisar();
    });
    f.addEventListener("change", function (e) {
      if (!e.target.closest("#ev-org")) revisar();
    });
    $("ev-sugerido").addEventListener("click", function () {
      f.total.value = miles(this.getAttribute("data-monto"));
    });
    revisar();

    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var nombre = recortar(f.nombre.value, 80);
      if (!nombre) return errorDatos(f.nombre, "Poné un nombre para reconocerlo.");
      if (!Q.parseFecha(f.fecha.value)) return errorDatos(f.fecha, "Elegí la fecha.");
      var inv = numero(f.invitados.value);
      if (inv < 1 || inv > 5000) return errorDatos(f.invitados, "Poné cuántos invitados (1 a 5.000).");
      var total = numero(f.total.value);
      var sena = numero(f.sena.value);
      if (sena > total) return errorDatos(f.sena, "Lo cobrado no puede ser más que el total.");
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
        org: limpiarOrg(org),
      };
      var ok = cambiar(function () {
        var i = estado.eventos.findIndex(function (x) { return x.id === datos.id; });
        if (i === -1) estado.eventos.push(datos);
        else estado.eventos[i] = datos;
      }, id ? "Evento guardado." : "Evento agregado" + (P.eventoBloquea(datos) && datos.fecha >= hoyIso() ? ": la fecha ya figura reservada en tu web." : "."));
      if (ok) cerrarHoja();
    });
    if (pestana === "org") mostrar("org");
    if (id) {
      $("ev-borrar").addEventListener("click", function () {
        cerrarHoja();
        cambiar(function () {
          estado.eventos = estado.eventos.filter(function (x) { return x.id !== id; });
        }, "Borraste «" + ev.nombre + "».");
      });
    }
  }

  /* ══════════ ORGANIZACIÓN DE UN EVENTO (personal, shows, juegos, lugares) ══════════ */
  function buscar(lista, id) {
    return lista.filter(function (x) { return x.id === id; })[0];
  }
  function rol(id) {
    return buscar(P.ROLES, id) || P.ROLES[P.ROLES.length - 1];
  }
  function tipoShow(id) {
    return buscar(P.TIPOS_SHOW, id) || P.TIPOS_SHOW[P.TIPOS_SHOW.length - 1];
  }
  function itemStock(id) {
    return buscar(estado.stock, id);
  }
  function opcionesDe(lista, actual) {
    return lista
      .map(function (o) {
        return '<option value="' + esc(o.id) + '"' + (o.id === actual ? " selected" : "") + ">" + esc(o.nombre) + "</option>";
      })
      .join("");
  }
  function plata(path, valor, etiqueta) {
    return '<span class="pnl-plata"><i>$</i><input data-o="' + path + '" data-plata inputmode="numeric" maxlength="11" value="' + (valor ? miles(valor) : "") + '" placeholder="0" aria-label="' + esc(etiqueta) + '"></span>';
  }
  function horasInput(path, valor) {
    return '<span class="pnl-horas"><input data-o="' + path + '" data-num inputmode="numeric" maxlength="2" value="' + (valor || "") + '" placeholder="0" aria-label="Horas"><i>h</i></span>';
  }
  function quitar(path, nombre) {
    return '<button type="button" class="pnl-icono-btn chico" data-o-quitar="' + path + '" aria-label="Quitar ' + esc(nombre || "") + '">' + ico("trash-2") + "</button>";
  }

  /* Resumen corto para las listas: "8 de personal · DJ · Pileta" */
  function textoOrg(ev) {
    var o = P.normalizarOrg(ev.org);
    var partes = [];
    if (o.personal.length) partes.push(o.personal.length + " de personal");
    o.shows.forEach(function (s) { partes.push(tipoShow(s.tipo).nombre); });
    var alq = o.juegos.filter(function (j) { return j.origen === "alquilado"; }).length;
    if (alq) partes.push(alq + " alquiler" + (alq > 1 ? "es" : ""));
    o.lugares.forEach(function (l) {
      var x = buscar(estado.lugares, l);
      if (x) partes.push(x.nombre);
    });
    return partes.join(" · ");
  }

  function vistaOrg(ev, o) {
    var c = P.costos({ total: ev.total, org: o });
    var inv = ev.invitados || 0;
    var sug = P.mozosSugeridos(inv);
    var h = "";

    // Cuentas del evento
    h +=
      '<section class="pnl-org-cuentas" id="org-cuentas">' + cuentasOrg(c) + "</section>";

    // Personal
    h += '<section class="pnl-org-bloque t-rosa"><header class="pnl-org-cab">' + baldosa("concierge-bell", "rosa", "chica") +
      "<div><h3>Personal</h3><p>" + (o.personal.length ? o.personal.length + " persona" + (o.personal.length > 1 ? "s" : "") + " · " + pesos(c.personal) : "Mozos, barra, cocina, seguridad…") + "</p></div></header>";
    if (inv) {
      var falta = sug - c.mozos;
      h += '<p class="pnl-org-tip">' + ico("sparkles") + "<span>Para " + miles(inv) + " invitados conviene tener <b>" + sug + " mozo" + (sug > 1 ? "s" : "") + "</b> (1 cada " + P.INVITADOS_POR_MOZO + "). " +
        (falta > 0 ? "Tenés " + c.mozos + "." : "Ya está cubierto.") + "</span>" +
        (falta > 0 ? '<button type="button" data-o-sumar="personal:mozo:' + falta + '">Sumar ' + falta + "</button>" : "") + "</p>";
    }
    h += o.personal
      .map(function (p, i) {
        var r = rol(p.rol);
        return '<div class="pnl-org-fila">' +
          '<div class="pnl-org-linea">' + baldosa(r.icono, "rosa", "mini") +
          '<select data-o="personal.' + i + '.rol" aria-label="Puesto">' + opcionesDe(P.ROLES, p.rol) + "</select>" +
          '<input data-o="personal.' + i + '.nombre" maxlength="50" placeholder="Nombre" value="' + esc(p.nombre) + '" aria-label="Nombre">' +
          quitar("personal." + i, p.nombre) + "</div>" +
          '<div class="pnl-org-linea">' +
          '<input class="ancho" data-o="personal.' + i + '.servicio" maxlength="70" placeholder="Qué hace: mesas, barra, recepción…" value="' + esc(p.servicio) + '" aria-label="Servicio">' +
          horasInput("personal." + i + ".horas", p.horas) + plata("personal." + i + ".pago", p.pago, "Pago") + "</div></div>";
      })
      .join("");
    h += '<div class="pnl-org-sumar">' + P.ROLES.map(function (r) {
      return '<button type="button" data-o-sumar="personal:' + r.id + '">' + ico("plus") + esc(r.nombre) + "</button>";
    }).join("") + "</div></section>";

    // Música y shows
    h += '<section class="pnl-org-bloque t-cielo"><header class="pnl-org-cab">' + baldosa("headphones", "cielo", "chica") +
      "<div><h3>Música y shows</h3><p>" + (o.shows.length ? o.shows.length + " contratado" + (o.shows.length > 1 ? "s" : "") + " · " + pesos(c.shows) : "DJ, animación, banda, foto y video") + "</p></div></header>";
    h += o.shows
      .map(function (s, i) {
        return '<div class="pnl-org-fila">' +
          '<div class="pnl-org-linea">' + baldosa(tipoShow(s.tipo).icono, "cielo", "mini") +
          '<select data-o="shows.' + i + '.tipo" aria-label="Qué es">' + opcionesDe(P.TIPOS_SHOW, s.tipo) + "</select>" +
          '<input data-o="shows.' + i + '.nombre" maxlength="50" placeholder="Quién (nombre o empresa)" value="' + esc(s.nombre) + '" aria-label="Quién">' +
          quitar("shows." + i, s.nombre) + "</div>" +
          '<div class="pnl-org-linea">' +
          '<input class="ancho" data-o="shows.' + i + '.nota" maxlength="80" placeholder="Detalle: horario, qué incluye…" value="' + esc(s.nota) + '" aria-label="Detalle">' +
          horasInput("shows." + i + ".horas", s.horas) + plata("shows." + i + ".pago", s.pago, "Pago") + "</div></div>";
      })
      .join("");
    h += '<div class="pnl-org-sumar">' + P.TIPOS_SHOW.map(function (t) {
      return '<button type="button" data-o-sumar="shows:' + t.id + '">' + ico("plus") + esc(t.nombre) + "</button>";
    }).join("") + "</div></section>";

    // Juegos y equipos
    h += '<section class="pnl-org-bloque t-mostaza"><header class="pnl-org-cab">' + baldosa("castle", "mostaza", "chica") +
      "<div><h3>Juegos y equipos</h3><p>" + (o.juegos.length ? o.juegos.length + " en total" + (c.juegos ? " · alquileres " + pesos(c.juegos) : "") : "Los tuyos o alquilados para esta fecha") + "</p></div></header>";
    h += o.juegos
      .map(function (j, i) {
        if (j.origen === "propio") {
          var st = itemStock(j.stock);
          var tengo = st ? st.cantidad : 0;
          var usados = P.enUso(estado, ev.fecha, j.stock, ev.id);
          var libres = Math.max(0, tengo - usados);
          var mal = j.cantidad > libres;
          return '<div class="pnl-org-fila propio' + (mal ? " alerta" : "") + '">' +
            '<div class="pnl-org-linea">' + baldosa(st ? st.icono : "package", "mostaza", "mini") +
            '<span class="pnl-org-nombre"><b>' + esc(st ? st.nombre : j.nombre) + '</b><small>Propio · ' +
            (mal ? "solo te quedan " + libres + " libre" + (libres === 1 ? "" : "s") + " ese día" : "tenés " + tengo + (usados ? ", " + usados + " ya en otro evento ese día" : "")) + "</small></span>" +
            '<span class="pnl-org-cant"><button type="button" data-o-cant="' + i + ':-1" aria-label="Uno menos">' + ico("minus") + "</button><b>" + j.cantidad + '</b><button type="button" data-o-cant="' + i + ':1" aria-label="Uno más">' + ico("plus") + "</button></span>" +
            quitar("juegos." + i, j.nombre) + "</div></div>";
        }
        return '<div class="pnl-org-fila">' +
          '<div class="pnl-org-linea">' + baldosa("tag", "mostaza", "mini") +
          '<input class="ancho" data-o="juegos.' + i + '.nombre" maxlength="50" placeholder="Qué alquilás: pelotero grande, metegol…" value="' + esc(j.nombre) + '" aria-label="Qué alquilás">' +
          '<span class="pnl-org-cant"><button type="button" data-o-cant="' + i + ':-1" aria-label="Uno menos">' + ico("minus") + "</button><b>" + j.cantidad + '</b><button type="button" data-o-cant="' + i + ':1" aria-label="Uno más">' + ico("plus") + "</button></span>" +
          quitar("juegos." + i, j.nombre) + "</div>" +
          '<div class="pnl-org-linea">' +
          '<input class="ancho" data-o="juegos.' + i + '.proveedor" maxlength="50" placeholder="A quién se lo alquilás" value="' + esc(j.proveedor) + '" aria-label="Proveedor">' +
          plata("juegos." + i + ".costo", j.costo, "Costo del alquiler") + "</div></div>";
      })
      .join("");
    var delStock = estado.stock
      .map(function (s) {
        var libres = Math.max(0, s.cantidad - P.enUso(estado, ev.fecha, s.id, ev.id) - o.juegos.filter(function (j) { return j.origen === "propio" && j.stock === s.id; }).reduce(function (t, j) { return t + j.cantidad; }, 0));
        return '<option value="' + esc(s.id) + '"' + (libres ? "" : " disabled") + ">" + esc(s.nombre) + " (" + (libres ? libres + " libre" + (libres > 1 ? "s" : "") : "no te queda") + ")</option>";
      })
      .join("");
    h += '<div class="pnl-org-sumar">' +
      (estado.stock.length ? '<label class="pnl-org-stock">' + ico("package") + '<select data-o-stock aria-label="Sumar un juego propio"><option value="">Sumar de tu stock…</option>' + delStock + "</select></label>" : "") +
      '<button type="button" data-o-sumar="juegos:alquilado">' + ico("plus") + "Algo alquilado</button></div></section>";

    // Lugares habilitados
    h += '<section class="pnl-org-bloque t-salvia"><header class="pnl-org-cab">' + baldosa("waves", "salvia", "chica") +
      "<div><h3>Lugares habilitados</h3><p>Qué se abre en este evento</p></div></header>";
    h += estado.lugares.length
      ? '<div class="pnl-checks">' + estado.lugares.map(function (l) {
          return '<label class="pnl-check lugar"><input type="checkbox" data-o-lugar="' + esc(l.id) + '"' + (o.lugares.indexOf(l.id) !== -1 ? " checked" : "") + "><span>" + ico(l.icono) + esc(l.nombre) + "</span></label>";
        }).join("") + "</div>"
      : '<p class="pnl-ayuda">Cargá tus lugares (pileta, quincho, parque…) en <button type="button" class="pnl-link" data-vista="stock">Juegos y lugares</button>.</p>';
    h += "</section>";
    return h;
  }

  function cuentasOrg(c) {
    var partes = [
      { n: "Personal", v: c.personal, t: "rosa" },
      { n: "Shows", v: c.shows, t: "cielo" },
      { n: "Alquileres", v: c.juegos, t: "mostaza" },
    ];
    var barra = c.total
      ? '<div class="pnl-org-barra" aria-hidden="true">' + partes.map(function (p) {
          return p.v ? '<i class="t-' + p.t + '" style="flex:' + p.v + '"></i>' : "";
        }).join("") + "</div>"
      : "";
    return '<div class="pnl-org-numeros">' +
      "<div><small>Cobrás</small><strong>" + pesos(c.cobra) + "</strong></div>" +
      "<div><small>Organización</small><strong>" + (c.total ? "− " + pesos(c.total) : pesos(0)) + "</strong></div>" +
      '<div class="queda' + (c.queda < 0 ? " negativo" : "") + '"><small>Te queda</small><strong>' + pesos(c.queda) + "</strong></div></div>" +
      barra +
      '<p class="pnl-org-leyenda">' + partes.map(function (p) {
        return '<span><i class="t-' + p.t + '"></i>' + p.n + " " + pesos(p.v) + "</span>";
      }).join("") + "</p>";
  }

  /* Conecta la pestaña: el borrador se guarda recién con "Guardar" */
  function enlazarOrg(cont, ev, o, datosEvento) {
    function pintar(foco) {
      var d = datosEvento();
      cont.innerHTML = vistaOrg(d, o);
      if (foco) {
        var x = cont.querySelector('[data-o="' + foco + '"]');
        if (x) x.focus();
      }
    }
    function cuentas() {
      var box = $("org-cuentas");
      if (box) box.innerHTML = cuentasOrg(P.costos({ total: datosEvento().total, org: o }));
    }
    cont.addEventListener("input", function (e) {
      var t = e.target;
      var path = t.getAttribute("data-o");
      if (!path || t.tagName === "SELECT") return;
      var p = path.split(".");
      var v = t.value;
      if (t.hasAttribute("data-plata")) {
        var n = numero(v);
        t.value = n ? miles(n) : "";
        v = n;
      } else if (t.hasAttribute("data-num")) {
        v = Math.min(48, numero(v));
        t.value = v || "";
      }
      o[p[0]][Number(p[1])][p[2]] = v;
      cuentas();
    });
    cont.addEventListener("change", function (e) {
      var t = e.target;
      if (t.tagName === "SELECT" && t.hasAttribute("data-o")) {
        var p = t.getAttribute("data-o").split(".");
        o[p[0]][Number(p[1])][p[2]] = t.value;
        return pintar();
      }
      if (t.hasAttribute("data-o-stock") && t.value) {
        var ya = o.juegos.filter(function (j) { return j.origen === "propio" && j.stock === t.value; })[0];
        var st = itemStock(t.value);
        if (ya) ya.cantidad++;
        else o.juegos.push({ id: P.idNuevo("ju"), origen: "propio", nombre: st ? st.nombre : "", cantidad: 1, stock: t.value, costo: 0, proveedor: "" });
        return pintar();
      }
      if (t.hasAttribute("data-o-lugar")) {
        var id = t.getAttribute("data-o-lugar");
        o.lugares = o.lugares.filter(function (x) { return x !== id; });
        if (t.checked) o.lugares.push(id);
      }
    });
    cont.addEventListener("click", function (e) {
      var b;
      if ((b = e.target.closest("[data-o-sumar]"))) {
        var q = b.getAttribute("data-o-sumar").split(":");
        var lista = o[q[0]];
        var veces = Number(q[2]) || 1;
        var nuevo;
        for (var k = 0; k < veces; k++) {
          if (q[0] === "personal") {
            var igual = lista.filter(function (x) { return x.rol === q[1]; }).pop();
            nuevo = { id: P.idNuevo("pe"), rol: q[1], nombre: "", servicio: "", horas: igual ? igual.horas : 6, pago: igual ? igual.pago : 0 };
          } else if (q[0] === "shows") {
            nuevo = { id: P.idNuevo("sh"), tipo: q[1], nombre: "", horas: q[1] === "animacion" ? 3 : 5, pago: 0, nota: "" };
          } else {
            nuevo = { id: P.idNuevo("ju"), origen: "alquilado", nombre: "", cantidad: 1, stock: "", costo: 0, proveedor: "" };
          }
          lista.push(nuevo);
        }
        return pintar(q[0] + "." + (lista.length - veces) + "." + "nombre");
      }
      if ((b = e.target.closest("[data-o-quitar]"))) {
        var r = b.getAttribute("data-o-quitar").split(".");
        o[r[0]].splice(Number(r[1]), 1);
        return pintar();
      }
      if ((b = e.target.closest("[data-o-cant]"))) {
        var c = b.getAttribute("data-o-cant").split(":").map(Number);
        var j = o.juegos[c[0]];
        j.cantidad = Math.max(1, Math.min(99, j.cantidad + c[1]));
        return pintar();
      }
    });
    pintar();
    return pintar;
  }

  /* Al guardar: saca filas vacías y recorta textos */
  function limpiarOrg(o) {
    var x = P.normalizarOrg(o);
    x.personal = x.personal
      .map(function (p) { return Object.assign(p, { nombre: recortar(p.nombre, 50), servicio: recortar(p.servicio, 70) }); })
      .filter(function (p) { return p.nombre || p.pago || p.servicio; });
    x.shows = x.shows
      .map(function (s) { return Object.assign(s, { nombre: recortar(s.nombre, 50), nota: recortar(s.nota, 80) }); })
      .filter(function (s) { return s.nombre || s.pago || s.nota; });
    x.juegos = x.juegos
      .map(function (j) {
        var st = j.origen === "propio" ? itemStock(j.stock) : null;
        return Object.assign(j, { nombre: st ? st.nombre : recortar(j.nombre, 50), proveedor: recortar(j.proveedor, 50) });
      })
      .filter(function (j) { return j.origen === "propio" ? !!itemStock(j.stock) : j.nombre || j.costo; });
    x.lugares = x.lugares.filter(function (l) { return !!buscar(estado.lugares, l); });
    return x;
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

  /* ══════════ JUEGOS Y LUGARES (stock propio) ══════════ */
  var ICONOS_STOCK = ["castle", "gamepad-2", "party-popper", "music", "headphones", "mic", "sparkles", "lamp", "armchair", "tent", "camera", "gift", "flame", "baby", "package"];
  var ICONOS_LUGAR = ["waves", "trees", "flame", "music", "castle", "sun", "tent", "armchair", "landmark", "utensils", "car", "flower-2"];

  /* Próximos eventos que usan algo propio */
  function usosProximos(stockId) {
    var h = hoyIso();
    return eventosOrdenados().filter(function (ev) {
      return ev.fecha >= h && ev.estado !== "cancelado" && P.normalizarOrg(ev.org).juegos.some(function (j) { return j.origen === "propio" && j.stock === stockId; });
    });
  }
  function fechaCorta(iso) {
    var d = Q.parseFecha(iso);
    return d ? d.getDate() + " " + MESES_CORTOS[d.getMonth()] : "";
  }

  function vistaStock() {
    var h = hoyIso();
    var html = '<div class="pnl-stock">';

    // Juegos y equipos propios
    html += '<section class="pnl-tarjeta pnl-stock-lista"><div class="pnl-tarjeta-cab"><div><h3>Juegos y equipos propios</h3><p>Lo que es tuyo. En cada evento elegís cuántos usás.</p></div></div>';
    if (estado.stock.length) {
      html += '<ul class="pnl-stock-items">' + estado.stock.map(function (s, i) {
        var usos = usosProximos(s.id);
        return '<li class="pnl-stock-item">' +
          '<button type="button" class="pnl-stock-abrir" data-stock="' + i + '">' + baldosa(s.icono, flor(i)) +
          '<span class="pnl-stock-txt"><strong>' + esc(s.nombre) + "</strong><small>" +
          (usos.length ? "Lo usan: " + usos.slice(0, 3).map(function (ev) { return fechaCorta(ev.fecha) + " · " + esc(ev.nombre); }).join(", ") + (usos.length > 3 ? " y " + (usos.length - 3) + " más" : "") : "Libre en los próximos eventos") +
          "</small></span></button>" +
          '<span class="pnl-org-cant grande"><button type="button" data-stock-cant="' + i + ':-1" aria-label="Uno menos de ' + esc(s.nombre) + '">' + ico("minus") + "</button><b>" + s.cantidad + '</b><button type="button" data-stock-cant="' + i + ':1" aria-label="Uno más de ' + esc(s.nombre) + '">' + ico("plus") + "</button></span></li>";
      }).join("") + "</ul>";
    } else {
      html += '<div class="pnl-vacio">' + baldosa("castle", "suave") + "<p>Cargá lo que tenés propio: pelotero, metegol, inflables, sonido…</p></div>";
    }
    html += '<button type="button" class="pnl-opcion-nueva" data-accion="nuevo-stock">' + ico("plus") + "Agregar juego o equipo</button></section>";

    // Lugares que se habilitan
    html += '<section class="pnl-tarjeta pnl-lugares"><div class="pnl-tarjeta-cab"><div><h3>Lugares del salón</h3><p>Los que se abren solo en algunos eventos: pileta, quincho…</p></div></div>';
    if (estado.lugares.length) {
      html += '<ul class="pnl-lugares-lista">' + estado.lugares.map(function (l, i) {
        var n = estado.eventos.filter(function (ev) {
          return ev.fecha >= h && ev.estado !== "cancelado" && P.normalizarOrg(ev.org).lugares.indexOf(l.id) !== -1;
        }).length;
        return '<li><button type="button" data-lugar="' + i + '">' + baldosa(l.icono, flor(i + 1), "chica") +
          '<span><strong>' + esc(l.nombre) + "</strong><small>" + (n ? "Habilitado en " + n + " evento" + (n > 1 ? "s" : "") + " que viene" + (n > 1 ? "n" : "") : "Sin habilitar por ahora") + "</small></span>" + ico("pencil") + "</button></li>";
      }).join("") + "</ul>";
    } else {
      html += '<div class="pnl-vacio">' + baldosa("waves", "suave") + "<p>Todavía no cargaste lugares.</p></div>";
    }
    html += '<button type="button" class="pnl-opcion-nueva" data-accion="nuevo-lugar">' + ico("plus") + "Agregar lugar</button></section>";

    // Alquileres que vienen (a quién llamar)
    var alq = [];
    eventosOrdenados().forEach(function (ev) {
      if (ev.fecha < h || ev.estado === "cancelado") return;
      P.normalizarOrg(ev.org).juegos.forEach(function (j) {
        if (j.origen === "alquilado") alq.push({ ev: ev, j: j });
      });
    });
    html += '<section class="pnl-tarjeta pnl-alquileres"><div class="pnl-tarjeta-cab"><div><h3>Alquileres que vienen</h3><p>Lo que tenés que pedir para cada fecha</p></div></div>';
    html += alq.length
      ? '<ul class="pnl-mini-lista">' + alq.map(function (a) {
          var d = Q.parseFecha(a.ev.fecha);
          return '<li><button type="button" class="pnl-mini" data-evento-org="' + esc(a.ev.id) + '">' +
            '<span class="pnl-dia"><b>' + (d ? d.getDate() : "") + "</b><small>" + (d ? MESES_CORTOS[d.getMonth()] : "") + "</small></span>" +
            '<span class="pnl-mini-txt"><strong>' + (a.j.cantidad > 1 ? a.j.cantidad + " × " : "") + esc(a.j.nombre) + "</strong><small>" + esc(a.ev.nombre) + (a.j.proveedor ? " · " + esc(a.j.proveedor) : "") + "</small></span>" +
            '<span class="pnl-mini-monto">' + pesos(a.j.costo) + "</span></button></li>";
        }).join("") + "</ul>"
      : '<div class="pnl-vacio">' + baldosa("tag", "suave") + "<p>No hay alquileres en los próximos eventos.</p></div>";
    html += "</section></div>";
    return html;
  }

  function abrirStock(i, esLugar) {
    var lista = esLugar ? estado.lugares : estado.stock;
    var x = i === null ? { id: "", nombre: "", icono: esLugar ? "waves" : "castle", cantidad: 1 } : P.copia(lista[i]);
    var iconos = (esLugar ? ICONOS_LUGAR : ICONOS_STOCK).map(function (n) {
      return '<label class="pnl-ico-opc"><input type="radio" name="icono" value="' + n + '"' + (n === x.icono ? " checked" : "") + ' aria-label="' + n + '"><span>' + ico(n) + "</span></label>";
    }).join("");
    var cuerpo =
      '<form class="pnl-form" id="form-stock" novalidate>' +
      campo(esLugar ? "Nombre del lugar" : "Qué es", '<input name="nombre" required maxlength="50" placeholder="' + (esLugar ? "Ej.: Pileta, Quincho" : "Ej.: Pelotero chico, Metegol") + '" value="' + esc(x.nombre) + '">') +
      (esLugar ? "" : campo("Cuántos tenés", '<input name="cantidad" inputmode="numeric" maxlength="3" value="' + esc(x.cantidad) + '">')) +
      '<fieldset class="pnl-campo"><legend>Ícono</legend><div class="pnl-iconos">' + iconos + "</div></fieldset>" +
      "</form>";
    var pie =
      (i !== null ? '<button type="button" class="pnl-btn peligro" id="st-borrar">' + ico("trash-2") + "Borrar</button>" : "") +
      '<button type="button" class="pnl-btn sec" data-cerrar>Cancelar</button>' +
      '<button type="submit" form="form-stock" class="pnl-btn pri">' + ico("check") + (i !== null ? "Guardar" : "Agregar") + "</button>";
    abrirHoja(i !== null ? (esLugar ? "Editar lugar" : "Editar juego o equipo") : esLugar ? "Nuevo lugar" : "Nuevo juego o equipo", cuerpo, pie);
    var f = $("form-stock");
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var nombre = recortar(f.nombre.value, 50);
      if (!nombre) return marcarError(f.nombre, "Poné un nombre.");
      var cant = esLugar ? 0 : numero(f.cantidad.value);
      if (!esLugar && (cant < 1 || cant > 999)) return marcarError(f.cantidad, "Poné cuántos tenés (1 a 999).");
      var icono = (f.querySelector("[name=icono]:checked") || {}).value || x.icono;
      var nuevo = { id: x.id || P.idNuevo(esLugar ? "lu" : "st"), nombre: nombre, icono: icono };
      if (!esLugar) nuevo.cantidad = cant;
      if (cambiar(function () {
        if (i === null) lista.push(nuevo);
        else lista[i] = nuevo;
      }, i === null ? "«" + nombre + "» agregado." : "Guardado.")) cerrarHoja();
    });
    if (i !== null) {
      $("st-borrar").addEventListener("click", function () {
        cerrarHoja();
        cambiar(function () {
          lista.splice(i, 1);
        }, "Borraste «" + x.nombre + "». Ya no aparece para elegir en los eventos.");
      });
    }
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

    if (!NUBE) html +=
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
        if (!NUBE) return alListo(buenas, archivos.length - buenas.length);
        aviso("Subiendo " + (buenas.length > 1 ? buenas.length + " fotos" : "la foto") + "…", { espera: true });
        subirFotos(buenas).then(function (urls) {
          var ok = urls.filter(Boolean);
          if (!ok.length) return aviso("No pudimos subir la foto. Revisá la conexión y probá de nuevo.", { tipo: "error" });
          alListo(ok, archivos.length - ok.length);
        });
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
    document.querySelector(".pnl-hoja-panel").classList.remove("ancha");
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

  /* ══════════ MI SALÓN: datos, portada, estilo, espacios, reglas, cobros y plan ══════════ */
  var DIAS_SEMANA = [
    { d: 1, n: "Lun" }, { d: 2, n: "Mar" }, { d: 3, n: "Mié" }, { d: 4, n: "Jue" }, { d: 5, n: "Vie" }, { d: 6, n: "Sáb" }, { d: 0, n: "Dom" },
  ];
  var TEMAS = [
    { id: "claro", nombre: "Quinta", txt: "Papel cálido, vino y terracota", colores: ["#FBF4EA", "#7A2E45", "#CF6A3F", "#84A074"] },
    { id: "oscuro", nombre: "Party hall", txt: "Noche, lila y dorado", colores: ["#0B0A10", "#C9B6FF", "#E8C27A", "#E59A94"] },
    { id: "elegante", nombre: "Elegante", txt: "Sobrio, para casamientos", colores: ["#FAF7F2", "#24201C", "#A88452", "#C99A8E"] },
  ];
  var NOMBRE_ICONO = { trees: "Ícono: parque", waves: "Ícono: pileta", music: "Ícono: música", utensils: "Ícono: comida", "heart-handshake": "Ícono: atención", sparkles: "Ícono: brillos", car: "Ícono: estacionamiento", "shield-check": "Ícono: seguridad", star: "Ícono: estrella", castle: "Ícono: juegos", flame: "Ícono: parrilla", camera: "Ícono: fotos", armchair: "Ícono: living", gem: "Ícono: elegancia" };
  var ICONOS_PORQUE = ["trees", "waves", "music", "utensils", "heart-handshake", "sparkles", "car", "shield-check", "star", "castle", "flame", "camera", "armchair", "gem"];

  function salon() {
    estado.salon = estado.salon || {};
    return estado.salon;
  }
  function marcaSalon() {
    var s = salon();
    s.marca = s.marca || {};
    return s.marca;
  }
  function linkWeb() {
    return NUBE ? cuenta.web : new URL("index.html", location.href).href;
  }

  function filaDato(icono, etiqueta, valor, vacio) {
    return (
      '<li class="pnl-dato">' + baldosa(icono, null, "chica") +
      '<span><small>' + esc(etiqueta) + "</small><b" + (valor ? "" : ' class="falta"') + ">" + esc(valor || vacio || "Sin cargar") + "</b></span></li>"
    );
  }

  function telLindo(n) {
    var d = String(n || "").replace(/\D/g, "");
    if (/^549\d{10}$/.test(d)) return "+54 9 " + d.slice(3, 6) + " " + d.slice(6, 9) + "-" + d.slice(9);
    return d ? "+" + d : "";
  }

  function vistaSalon() {
    var m = C.marca;
    var h = "";

    // Tu web (dirección para compartir)
    h +=
      '<section class="pnl-web">' +
      '<div class="pnl-web-txt"><span class="pnl-sobre-claro">' + ico("link") + (NUBE ? "Tu web" : "Así queda la web") + "</span>" +
      "<h2>" + esc(m.nombre) + "</h2>" +
      '<a class="pnl-web-url" href="' + esc(linkWeb()) + '" target="_blank" rel="noopener">' + esc(linkWeb().replace(/^https?:\/\//, "")) + "</a></div>" +
      '<div class="pnl-web-acc">' +
      '<button type="button" class="pnl-btn claro" data-salon="copiar">' + ico("copy") + "Copiar</button>" +
      '<a class="pnl-btn claro" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent("Mirá nuestro salón y armá tu presupuesto online: " + linkWeb()) + '">' + ico("message-circle") + "Compartir</a>" +
      '<a class="pnl-btn claro" href="' + esc(linkWeb()) + '" target="_blank" rel="noopener">' + ico("external-link") + "Ver</a>" +
      "</div></section>";

    // Plan (salón real)
    if (NUBE) h += bloquePlan();

    // Datos
    h +=
      '<section class="pnl-bloque"><div class="pnl-bloque-cab">' + baldosa("store", "marca") + "<div><h2>Datos del salón</h2><p>Nombre, WhatsApp y dónde queda</p></div>" +
      '<div class="pnl-bloque-acc"><button type="button" class="pnl-btn sec" data-salon="datos">' + ico("pencil") + "Editar</button></div></div>" +
      '<ul class="pnl-datos">' +
      filaDato("store", "Nombre", m.nombre) +
      filaDato("message-circle", "WhatsApp (ahí te llegan los presupuestos)", telLindo(m.whatsapp)) +
      filaDato("map-pin", "Dirección", m.direccion, "Sin dirección (no se muestra)") +
      filaDato("instagram", "Instagram", m.instagram ? m.instagram.replace(/^https?:\/\/(www\.)?/, "") : "", "Sin Instagram") +
      "</ul></section>";

    // Portada y textos
    var hero = m.hero || {};
    h +=
      '<section class="pnl-bloque"><div class="pnl-bloque-cab">' + baldosa("sparkles", "acento") + "<div><h2>Portada y textos</h2><p>Lo primero que lee el cliente</p></div>" +
      '<div class="pnl-bloque-acc"><button type="button" class="pnl-btn sec" data-salon="portada">' + ico("pencil") + "Editar</button></div></div>" +
      '<article class="pnl-previa-portada" style="--foto:url(\'' + cssUrl(estado.hero) + '\')">' +
      "<small>" + esc(hero.etiqueta || "") + "</small><h3>" + esc(hero.titulo || "") + " <em>" + esc(hero.tituloDestacado || "") + "</em></h3><p>" + esc(hero.texto || "") + "</p></article>" +
      '<ul class="pnl-porque">' + (m.porQue || []).map(function (q, i) {
        return "<li>" + baldosa(q.icono, flor(i), "chica") + "<span><b>" + esc(q.titulo) + "</b><small>" + esc(q.texto) + "</small></span></li>";
      }).join("") + "</ul></section>";

    // Estilo
    var tema = C.tema || "claro";
    var col = m.colores || {};
    h +=
      '<section class="pnl-bloque"><div class="pnl-bloque-cab">' + baldosa("palette", "rosa") + "<div><h2>Estilo de la web</h2><p>Elegí el que va con tu salón</p></div></div>" +
      '<div class="pnl-temas" role="radiogroup" aria-label="Estilo">' +
      TEMAS.map(function (t) {
        return (
          '<label class="pnl-tema' + (t.id === tema ? " activo" : "") + '"><input type="radio" name="tema" value="' + t.id + '"' + (t.id === tema ? " checked" : "") + ">" +
          '<span class="pnl-tema-muestra tema-' + t.id + '" aria-hidden="true">' + t.colores.map(function (c) { return '<i style="background:' + c + '"></i>'; }).join("") + "</span>" +
          "<b>" + esc(t.nombre) + "</b><small>" + esc(t.txt) + "</small>" + (t.id === tema ? '<span class="pnl-tema-ok">' + ico("check") + "</span>" : "") + "</label>"
        );
      }).join("") +
      "</div>" +
      '<div class="pnl-colores">' +
      '<label class="pnl-color"><input type="color" data-color="primario" value="' + esc(col.primario || "#7A2E45") + '"><span><b>Color principal</b><small>' + (col.primario ? esc(col.primario.toUpperCase()) : "El del estilo") + "</small></span></label>" +
      '<label class="pnl-color"><input type="color" data-color="acento" value="' + esc(col.acento || "#CF6A3F") + '"><span><b>Color de los botones</b><small>' + (col.acento ? esc(col.acento.toUpperCase()) : "El del estilo") + "</small></span></label>" +
      (col.primario || col.acento ? '<button type="button" class="pnl-link" data-salon="colores-base">' + ico("rotate-ccw") + "Volver a los colores del estilo</button>" : "") +
      "</div>" +
      '<div class="pnl-logo-fila"><span class="pnl-logo grande">' + (m.logo ? '<img src="' + esc(m.logo) + '" alt="">' : ico(m.logoEmoji || "sparkles")) + "</span>" +
      "<span><b>Logo</b><small>" + (m.logo ? "Se ve arriba en la web y en el panel" : "Sin logo: se usa un ícono") + "</small></span>" +
      '<button type="button" class="pnl-btn sec" data-salon="logo">' + ico("upload") + (m.logo ? "Cambiar" : "Subir logo") + "</button>" +
      (m.logo ? '<button type="button" class="pnl-icono-btn" data-salon="logo-quitar" aria-label="Quitar logo">' + ico("trash-2") + "</button>" : "") +
      "</div></section>";

    // Espacios
    h +=
      '<section class="pnl-bloque"><div class="pnl-bloque-cab">' + baldosa("landmark", "salvia") + "<div><h2>Espacios y horarios</h2><p>Cada lugar que alquilás, con su capacidad y sus turnos</p></div></div>" +
      '<div class="pnl-espacios">' +
      C.espacios.map(function (esp, ei) {
        var fijo = (esp.precio && esp.precio.modelo) === "fijo";
        return (
          '<button type="button" class="pnl-tarjeta pnl-espacio-def" data-espacio="' + ei + '">' +
          "<header>" + baldosa(esp.icono, flor(ei), "chica") + "<div><h3>" + esc(esp.nombre) + "</h3><small>" + esp.min + " a " + esp.max + " invitados · " + (fijo ? "alquiler fijo" : "precio por invitado") + "</small></div>" + ico("pencil") + "</header>" +
          '<span class="pnl-chips">' + esp.turnos.map(function (t) { return '<span class="pnl-chip">' + ico(t.icono || "clock") + esc(t.nombre) + (t.horario ? " · " + esc(t.horario) : "") + "</span>"; }).join("") + "</span></button>"
        );
      }).join("") +
      '<button type="button" class="pnl-opcion-nueva" data-espacio-nuevo>' + ico("plus") + "<span>Agregar espacio</span></button>" +
      "</div></section>";

    // Reglas y seña
    var r = C.reglas || {};
    var sena = (C.pagos && C.pagos.sena) || {};
    var finde = (r.diasFinde || []).map(function (d) { return DIAS_SEMANA.filter(function (x) { return x.d === d; })[0].n; }).join(", ");
    h +=
      '<section class="pnl-bloque"><div class="pnl-bloque-cab">' + baldosa("sliders-horizontal", "mostaza") + "<div><h2>Reglas y seña</h2><p>Cómo calcula el cotizador</p></div>" +
      '<div class="pnl-bloque-acc"><button type="button" class="pnl-btn sec" data-salon="reglas">' + ico("pencil") + "Editar</button></div></div>" +
      '<ul class="pnl-datos">' +
      filaDato("calendar-days", "Recargo de fin de semana", (r.recargoFindePct || 0) + "%" + (finde ? " · " + finde : "")) +
      filaDato("clock", "Anticipación mínima", (r.diasAnticipacionMin || 0) + " días") +
      filaDato("banknote", "Mínimo a cobrar", r.minimoCobro ? pesos(r.minimoCobro) : "Sin mínimo") +
      filaDato("hand-coins", "Seña online", sena.activa ? sena.porcentaje + "% del total" + (C.pagos.cuotas ? " · resto en " + C.pagos.cuotas + " cuotas" : "") : "Apagada") +
      "</ul></section>";

    // Cobros con Mercado Pago, cuenta (salón real) o invitación (demo)
    if (NUBE) {
      h +=
        '<section class="pnl-bloque"><div class="pnl-bloque-cab">' + baldosa("credit-card", "cielo") + "<div><h2>Cobrar señas con Mercado Pago</h2><p>La plata de las señas va directo a tu cuenta</p></div></div>" +
        '<div class="pnl-mp ' + (cuenta.tiene_mp ? "ok" : "falta") + '">' +
        (cuenta.tiene_mp
          ? '<span class="pnl-estado ok">' + ico("circle-check") + "Conectado</span><p>Tus clientes pueden señar desde la web. Cuando pagan, el evento aparece solo en tu historial como «Señado» y la fecha se bloquea.</p>"
          : '<span class="pnl-estado aviso">' + ico("circle-alert") + "Sin conectar</span><p>Mientras tanto, tus clientes te mandan el presupuesto por WhatsApp. Conectalo en 2 minutos y van a poder señar online.</p>") +
        '<button type="button" class="pnl-btn ' + (cuenta.tiene_mp ? "sec" : "pri") + '" data-salon="mp">' + ico("credit-card") + (cuenta.tiene_mp ? "Cambiar cuenta" : "Conectar Mercado Pago") + "</button></div></section>";
      h +=
        '<section class="pnl-bloque"><div class="pnl-bloque-cab">' + baldosa("lock", "suave") + "<div><h2>Tu cuenta</h2><p>" + esc(cuenta.email) + "</p></div></div>" +
        '<div class="pnl-cuenta-acc">' +
        '<button type="button" class="pnl-btn sec" data-salon="password">' + ico("key-round") + "Cambiar contraseña</button>" +
        '<button type="button" class="pnl-btn sec" data-salon="salir">' + ico("log-out") + "Cerrar sesión</button>" +
        (cuenta.soporte ? '<a class="pnl-btn sec" target="_blank" rel="noopener" href="https://wa.me/' + esc(cuenta.soporte) + "?text=" + encodeURIComponent("Hola! Tengo una consulta sobre el panel de " + m.nombre) + '">' + ico("message-circle") + "Ayuda por WhatsApp</a>" : "") +
        "</div></section>";
    } else {
      h +=
        '<section class="pnl-invita">' + baldosa("party-popper", "marca", "grande") +
        "<div><h2>¿Te gusta? Armá la de tu salón</h2><p>En tu salón, acá además conectás tu Mercado Pago para cobrar señas online y manejás tu plan. 14 días gratis, sin tarjeta.</p></div>" +
        '<a class="pnl-btn pri" href="/registro">' + ico("sparkles") + "Crear el mío gratis</a></section>";
    }
    return h;
  }

  function bloquePlan() {
    var c = cuenta;
    var precio = pesos(c.precio);
    var cab, txt, boton = "";
    if (c.estado === "activa") {
      cab = '<span class="pnl-estado ok">' + ico("badge-check") + "Plan activo</span>";
      txt = "Tu web está online. El abono de " + precio + " por mes se debita solo con Mercado Pago.";
    } else if (c.activa) {
      cab = '<span class="pnl-estado info">' + ico("hourglass") + "Prueba gratis · " + (c.dias_prueba === 1 ? "queda 1 día" : "quedan " + c.dias_prueba + " días") + "</span>";
      txt = "Usá todo sin límites. Para que tu web siga online después, activá el plan: " + precio + " por mes, sin permanencia.";
      boton = '<button type="button" class="pnl-btn pri" data-salon="suscribir">' + ico("credit-card") + "Activar plan</button>";
    } else {
      cab = '<span class="pnl-estado error">' + ico("circle-alert") + "Web en pausa</span>";
      txt = "Terminó la prueba o el pago no se pudo cobrar. Tus datos siguen guardados: activá el plan (" + precio + " por mes) y tu web vuelve al instante.";
      boton = '<button type="button" class="pnl-btn pri" data-salon="suscribir">' + ico("credit-card") + "Activar plan</button>";
    }
    return '<section class="pnl-plan">' + baldosa("receipt", "mostaza") + "<div>" + cab + "<p>" + esc(txt) + "</p></div>" + boton + "</section>";
  }

  function pintarFranjaPlan() {
    var f = $("pnl-demo");
    if (!NUBE || cuenta.estado === "activa") {
      f.hidden = true;
      return;
    }
    f.hidden = false;
    f.classList.add("plan");
    f.innerHTML = cuenta.activa
      ? '<span class="pnl-demo-txt"><b>Prueba gratis</b> ' + (cuenta.dias_prueba === 1 ? "Te queda 1 día." : "Te quedan " + cuenta.dias_prueba + " días.") + " Después, " + esc(pesos(cuenta.precio)) + " por mes.</span>" +
        '<button type="button" data-vista="salon">' + ico("credit-card") + "Activar plan</button>"
      : '<span class="pnl-demo-txt"><b>Tu web está en pausa</b> Activá el plan y vuelve al instante.</span><button type="button" data-vista="salon">' + ico("credit-card") + "Activar plan</button>";
  }

  /* Primeros pasos (salón recién creado): se ven en el inicio hasta completarlos */
  function primerosPasos() {
    if (!NUBE) return "";
    var m = C.marca;
    var compartido = false;
    try { compartido = localStorage.getItem("salon-compartido-" + NUBE.slug) === "1"; } catch (e) {}
    var pasos = [
      { ok: !!m.direccion, t: "Completá dirección e Instagram", v: "salon", a: "datos" },
      { ok: !/^img\/demo\//.test(estado.hero || ""), t: "Subí tus fotos (portada y galería)", v: "fotos" },
      { ok: !!(estado.salon && estado.salon.espacios), t: "Revisá tus espacios, horarios y precios", v: "salon", a: "espacio-0" },
      { ok: cuenta.tiene_mp, t: "Conectá Mercado Pago para cobrar señas", v: "salon", a: "mp" },
      { ok: compartido, t: "Compartí tu web con tus clientes", v: "salon", a: "copiar" },
    ];
    var hechos = pasos.filter(function (p) { return p.ok; }).length;
    if (hechos === pasos.length) return "";
    return (
      '<section class="pnl-pasos"><div class="pnl-pasos-cab"><span class="pnl-sobre-claro">' + ico("sparkles") + "Primeros pasos</span>" +
      "<h2>Dejá tu web lista <em>en 10 minutos</em></h2><span class=\"pnl-medidor\"><i style=\"width:" + Math.round((hechos / pasos.length) * 100) + '%"></i></span><small>' + hechos + " de " + pasos.length + " listos</small></div><ol>" +
      pasos.map(function (p, i) {
        return '<li class="' + (p.ok ? "hecho" : "") + '"><button type="button" data-paso="' + p.v + ":" + (p.a || "") + '"><span class="pnl-paso-num">' + (p.ok ? ico("check") : i + 1) + "</span><span>" + esc(p.t) + "</span>" + (p.ok ? "" : ico("arrow-right")) + "</button></li>";
      }).join("") +
      "</ol></section>"
    );
  }

  /* ── Hojas de "Mi salón" ── */
  function abrirDatos() {
    var m = C.marca;
    var cuerpo =
      '<form class="pnl-form" id="form-datos" novalidate>' +
      campo("Nombre del salón", '<input name="nombre" required maxlength="50" value="' + esc(m.nombre) + '">') +
      campo("Frase corta (opcional)", '<input name="eslogan" maxlength="70" placeholder="Ej.: Eventos que se recuerdan" value="' + esc(m.eslogan || "") + '">') +
      campo("WhatsApp donde te llegan los presupuestos", '<input name="whatsapp" inputmode="tel" maxlength="20" placeholder="5493511234567" value="' + esc(m.whatsapp || "") + '">') +
      '<p class="pnl-ayuda">Con 549 + característica + número, sin 0 ni 15. Ej.: 5493511234567</p>' +
      '<div class="pnl-dos">' + campo("Ciudad", '<input name="ciudad" maxlength="50" value="' + esc(m.ciudad || "") + '">') + campo("Alias para transferir (opcional)", '<input name="alias" maxlength="40" value="' + esc(m.aliasTransferencia || "") + '">') + "</div>" +
      campo("Dirección", '<input name="direccion" maxlength="100" placeholder="Calle y número, localidad" value="' + esc(m.direccion || "") + '">') +
      campo("Cómo te encuentran en Google Maps", '<input name="mapa" maxlength="120" placeholder="Ej.: Salón Aurora, Córdoba" value="' + esc(m.mapaQuery || "") + '">') +
      campo("Instagram (opcional)", '<input name="instagram" maxlength="120" placeholder="@tusalon" value="' + esc(m.instagram ? "@" + m.instagram.replace(/^.*instagram\.com\//, "") : "") + '">') +
      "</form>";
    abrirHoja("Datos del salón", cuerpo, '<button type="button" class="pnl-btn sec" data-cerrar>Cancelar</button><button type="submit" form="form-datos" class="pnl-btn pri">' + ico("check") + "Guardar</button>");
    var f = $("form-datos");
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var nombre = recortar(f.nombre.value, 50);
      if (nombre.length < 2) return marcarError(f.nombre, "Poné el nombre del salón.");
      var wa = String(f.whatsapp.value).replace(/\D/g, "");
      if (wa.length < 10 || wa.length > 15) return marcarError(f.whatsapp, "Revisá el número: con 549 y la característica.");
      if (cambiar(function () {
        Object.assign(marcaSalon(), {
          nombre: nombre,
          eslogan: recortar(f.eslogan.value, 70),
          whatsapp: wa,
          ciudad: recortar(f.ciudad.value, 50),
          aliasTransferencia: recortar(f.alias.value, 40),
          direccion: recortar(f.direccion.value, 100),
          mapaQuery: recortar(f.mapa.value, 120),
          instagram: recortar(f.instagram.value, 120),
        });
        estado.salon = P.limpiarSalon(estado.salon);
      }, "Datos guardados. Ya se ven en tu web.")) cerrarHoja();
    });
  }

  function abrirPortada() {
    var m = C.marca;
    var hero = m.hero || {};
    var porQue = (m.porQue || []).slice(0, 4);
    while (porQue.length < 4) porQue.push({ icono: "sparkles", titulo: "", texto: "" });
    var cuerpo =
      '<form class="pnl-form" id="form-portada" novalidate>' +
      campo("Texto chiquito de arriba", '<input name="etiqueta" maxlength="40" placeholder="Ej.: Córdoba · Salón y quinta" value="' + esc(hero.etiqueta || "") + '">') +
      '<div class="pnl-dos">' + campo("Título", '<input name="titulo" maxlength="40" placeholder="Tu fiesta," value="' + esc(hero.titulo || "") + '">') + campo("Palabras destacadas", '<input name="destacado" maxlength="40" placeholder="a tu medida" value="' + esc(hero.tituloDestacado || "") + '">') + "</div>" +
      campo("Texto de la portada", '<textarea name="texto" rows="3" maxlength="260">' + esc(hero.texto || "") + "</textarea>") +
      '<fieldset class="pnl-campo"><legend>Por qué elegirte (4 cartelitos)</legend>' +
      porQue.map(function (q, i) {
        return (
          '<div class="pnl-porque-edit">' +
          '<select name="pq-ico-' + i + '" aria-label="Ícono ' + (i + 1) + '">' + ICONOS_PORQUE.map(function (n) { return '<option value="' + n + '"' + (n === q.icono ? " selected" : "") + ">" + (NOMBRE_ICONO[n] || n) + "</option>"; }).join("") + "</select>" +
          '<input name="pq-tit-' + i + '" maxlength="30" placeholder="Ej.: Parque y pileta" value="' + esc(q.titulo) + '" aria-label="Título ' + (i + 1) + '">' +
          '<input name="pq-txt-' + i + '" maxlength="50" placeholder="Ej.: Espacio verde para el día" value="' + esc(q.texto) + '" aria-label="Texto ' + (i + 1) + '">' +
          "</div>"
        );
      }).join("") +
      "</fieldset></form>";
    abrirHoja("Portada y textos", cuerpo, '<button type="button" class="pnl-btn sec" data-cerrar>Cancelar</button><button type="submit" form="form-portada" class="pnl-btn pri">' + ico("check") + "Guardar</button>");
    var f = $("form-portada");
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var lista = [0, 1, 2, 3].map(function (i) {
        return { icono: f["pq-ico-" + i].value, titulo: recortar(f["pq-tit-" + i].value, 30), texto: recortar(f["pq-txt-" + i].value, 50) };
      }).filter(function (q) { return q.titulo; });
      if (cambiar(function () {
        var mm = marcaSalon();
        mm.hero = { etiqueta: recortar(f.etiqueta.value, 40), titulo: recortar(f.titulo.value, 40), tituloDestacado: recortar(f.destacado.value, 40), texto: recortar(f.texto.value, 260) };
        mm.porQue = lista;
        estado.salon = P.limpiarSalon(estado.salon);
      }, "Portada guardada.")) cerrarHoja();
    });
  }

  function abrirEspacio(ei) {
    var nuevo = ei == null;
    var esp = nuevo
      ? { id: "", icono: "landmark", nombre: "", descripcion: "", min: 20, max: 80, precio: { modelo: "por_persona" }, turnos: [{ id: "", icono: "sun", nombre: "De día", horario: "12:00 a 18:00 hs", valor: 0 }, { id: "", icono: "moon", nombre: "De noche", horario: "21:00 a 04:00 hs", valor: 0 }] }
      : P.copia(C.espacios[ei]);
    if (!nuevo) {
      var g = estado.espacios[ei];
      esp.turnos.forEach(function (t, ti) {
        if (g && g.turnos[ti]) t.valor = g.turnos[ti].valor;
      });
    }
    var iconos = P.ICONOS_ESPACIO.filter(function (n) { return window.ICONOS[n]; }).map(function (n) {
      return '<label class="pnl-ico-opc"><input type="radio" name="icono" value="' + n + '"' + (n === esp.icono ? " checked" : "") + ' aria-label="' + n + '"><span>' + ico(n) + "</span></label>";
    }).join("");
    function filaTurno(t, i) {
      return (
        '<div class="pnl-turno-edit" data-fila-turno="' + i + '" data-id="' + esc(t.id) + '">' +
        '<select data-t="icono" aria-label="Ícono del turno">' + P.ICONOS_TURNO.map(function (n) { return '<option value="' + n + '"' + (n === t.icono ? " selected" : "") + ">" + ({ sun: "Día", sunset: "Tarde", moon: "Noche", clock: "Horario", star: "Especial", coffee: "Mañana" })[n] + "</option>"; }).join("") + "</select>" +
        '<input data-t="nombre" maxlength="30" placeholder="Nombre (Ej.: De noche)" value="' + esc(t.nombre) + '" aria-label="Nombre del turno">' +
        '<input data-t="horario" maxlength="40" placeholder="21:00 a 04:00 hs" value="' + esc(t.horario || "") + '" aria-label="Horario">' +
        '<span class="pnl-plata chica"><i>$</i><input data-t="valor" inputmode="numeric" maxlength="11" value="' + (t.valor ? miles(t.valor) : "") + '" placeholder="0" aria-label="Precio"></span>' +
        '<button type="button" class="pnl-mini-btn rojo" data-quitar-turno aria-label="Quitar turno">' + ico("trash-2") + "</button></div>"
      );
    }
    var cuerpo =
      '<form class="pnl-form" id="form-espacio" novalidate>' +
      campo("Nombre del espacio", '<input name="nombre" required maxlength="50" placeholder="Ej.: Salón principal, Quincho" value="' + esc(esp.nombre) + '">') +
      campo("Descripción corta", '<input name="descripcion" maxlength="120" placeholder="Ej.: Climatizado, con pista y barra" value="' + esc(esp.descripcion || "") + '">') +
      '<div class="pnl-dos">' + campo("Mínimo de invitados", '<input name="min" inputmode="numeric" maxlength="4" value="' + esc(esp.min) + '">') + campo("Máximo de invitados", '<input name="max" inputmode="numeric" maxlength="4" value="' + esc(esp.max) + '">') + "</div>" +
      '<fieldset class="pnl-campo"><legend>Cómo cobrás el espacio</legend><div class="pnl-chips">' +
      '<label class="pnl-chip-radio"><input type="radio" name="modelo" value="por_persona"' + (esp.precio.modelo !== "fijo" ? " checked" : "") + "><span>Por invitado</span></label>" +
      '<label class="pnl-chip-radio"><input type="radio" name="modelo" value="fijo"' + (esp.precio.modelo === "fijo" ? " checked" : "") + "><span>Alquiler fijo por turno</span></label></div></fieldset>" +
      '<fieldset class="pnl-campo"><legend>Turnos y precios</legend><div id="esp-turnos">' + esp.turnos.map(filaTurno).join("") + "</div>" +
      '<button type="button" class="pnl-opcion-nueva" id="esp-turno-mas">' + ico("plus") + "<span>Agregar turno</span></button></fieldset>" +
      '<fieldset class="pnl-campo"><legend>Ícono</legend><div class="pnl-iconos">' + iconos + "</div></fieldset>" +
      "</form>";
    var pie =
      (!nuevo && C.espacios.length > 1 ? '<button type="button" class="pnl-btn peligro" id="esp-borrar">' + ico("trash-2") + "Borrar</button>" : "") +
      '<button type="button" class="pnl-btn sec" data-cerrar>Cancelar</button>' +
      '<button type="submit" form="form-espacio" class="pnl-btn pri">' + ico("check") + (nuevo ? "Agregar" : "Guardar") + "</button>";
    abrirHoja(nuevo ? "Nuevo espacio" : "Editar espacio", cuerpo, pie);
    var f = $("form-espacio");
    var cont = $("esp-turnos");
    $("esp-turno-mas").addEventListener("click", function () {
      if (cont.children.length >= 6) return aviso("Hasta 6 turnos por espacio.", { tipo: "error" });
      cont.insertAdjacentHTML("beforeend", filaTurno({ id: "", icono: "clock", nombre: "", horario: "", valor: 0 }, cont.children.length));
      cont.lastElementChild.querySelector('[data-t="nombre"]').focus();
    });
    cont.addEventListener("click", function (e) {
      var b = e.target.closest("[data-quitar-turno]");
      if (!b) return;
      if (cont.children.length <= 1) return aviso("El espacio necesita al menos un turno.", { tipo: "error" });
      b.closest("[data-fila-turno]").remove();
    });
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var nombre = recortar(f.nombre.value, 50);
      if (!nombre) return marcarError(f.nombre, "Poné un nombre.");
      var min = numero(f.min.value);
      var max = numero(f.max.value);
      if (min < 1) return marcarError(f.min, "Poné cuántos invitados como mínimo.");
      if (max < min) return marcarError(f.max, "El máximo tiene que ser igual o más que el mínimo.");
      var turnos = [].slice.call(cont.querySelectorAll("[data-fila-turno]")).map(function (fila) {
        var v = function (k) { return fila.querySelector('[data-t="' + k + '"]').value; };
        return { id: fila.getAttribute("data-id") || P.idNuevo("t"), icono: v("icono"), nombre: recortar(v("nombre"), 30), horario: recortar(v("horario"), 40), valor: numero(v("valor")) };
      });
      var sinNombre = turnos.filter(function (t) { return !t.nombre; })[0];
      if (sinNombre) {
        var i = turnos.indexOf(sinNombre);
        return marcarError(cont.children[i].querySelector('[data-t="nombre"]'), "Poné el nombre del turno.");
      }
      var def = {
        id: esp.id || P.idNuevo("esp"),
        icono: (f.querySelector("[name=icono]:checked") || {}).value || esp.icono,
        nombre: nombre,
        descripcion: recortar(f.descripcion.value, 120),
        min: min,
        max: max,
        precio: { modelo: (f.querySelector("[name=modelo]:checked") || {}).value === "fijo" ? "fijo" : "por_persona" },
        turnos: turnos,
        fotos: esp.fotos || [],
      };
      if (cambiar(function () {
        var s = salon();
        s.espacios = s.espacios || P.copia(C.espacios);
        if (nuevo) s.espacios.push(def);
        else s.espacios[ei] = def;
        estado.salon = P.limpiarSalon(estado.salon);
        estado = P.normalizar(BASE, estado);
        // Los precios de los turnos se guardan donde los edita "Menú y precios"
        var idx = nuevo ? estado.espacios.length - 1 : ei;
        var ge = estado.espacios[idx];
        if (ge) ge.turnos.forEach(function (t) {
          var nt = turnos.filter(function (x) { return x.id === t.id; })[0];
          if (nt) t.valor = nt.valor;
        });
      }, nuevo ? "Agregaste «" + nombre + "». Subile fotos en «Fotos de la web»." : "Espacio guardado. Ya se ve en el cotizador.")) cerrarHoja();
    });
    if ($("esp-borrar")) {
      $("esp-borrar").addEventListener("click", function () {
        var usados = estado.eventos.filter(function (ev) { return ev.espacio === esp.id && ev.fecha >= hoyIso() && ev.estado !== "cancelado"; }).length;
        cerrarHoja();
        cambiar(function () {
          var s = salon();
          s.espacios = (s.espacios || P.copia(C.espacios)).filter(function (x) { return x.id !== esp.id; });
          estado.salon = P.limpiarSalon(estado.salon);
          estado = P.normalizar(BASE, estado);
        }, "Borraste «" + esp.nombre + "»." + (usados ? " Ojo: tenías " + usados + " evento" + (usados === 1 ? "" : "s") + " ahí." : ""));
      });
    }
  }

  function abrirReglas() {
    var r = C.reglas || {};
    var pagos = C.pagos || {};
    var sena = pagos.sena || {};
    var cuerpo =
      '<form class="pnl-form" id="form-reglas" novalidate>' +
      '<div class="pnl-dos">' + campo("Recargo de fin de semana", '<span class="pnl-plata"><input name="recargo" inputmode="numeric" maxlength="3" value="' + esc(r.recargoFindePct || 0) + '"><i>%</i></span>') +
      campo("Anticipación mínima (días)", '<input name="anticipacion" inputmode="numeric" maxlength="3" value="' + esc(r.diasAnticipacionMin || 0) + '">') + "</div>" +
      '<fieldset class="pnl-campo"><legend>Días con recargo</legend><div class="pnl-chips">' +
      DIAS_SEMANA.map(function (d) {
        return '<label class="pnl-chip-radio"><input type="checkbox" name="finde" value="' + d.d + '"' + ((r.diasFinde || []).indexOf(d.d) !== -1 ? " checked" : "") + "><span>" + d.n + "</span></label>";
      }).join("") +
      "</div></fieldset>" +
      campo("Mínimo a cobrar por evento (opcional)", '<span class="pnl-plata"><i>$</i><input name="minimo" inputmode="numeric" maxlength="11" value="' + (r.minimoCobro ? miles(r.minimoCobro) : "") + '" placeholder="Sin mínimo"></span>') +
      '<fieldset class="pnl-campo"><legend>Seña</legend>' +
      '<label class="pnl-check"><input type="checkbox" name="sena"' + (sena.activa ? " checked" : "") + "><span>Mostrar el botón «Pagar la seña» en la web" + (NUBE && !cuenta.tiene_mp ? " (aparece cuando conectes Mercado Pago)" : "") + "</span></label>" +
      '<div class="pnl-dos">' + campo("Porcentaje de seña", '<span class="pnl-plata"><input name="porcentaje" inputmode="numeric" maxlength="3" value="' + esc(sena.porcentaje || 20) + '"><i>%</i></span>') +
      campo("El resto, en cuántas cuotas", '<input name="cuotas" inputmode="numeric" maxlength="2" value="' + esc(pagos.cuotas || 0) + '">') + "</div>" +
      '<p class="pnl-ayuda">Las cuotas son informativas: se muestran en el presupuesto. 0 para no mostrarlas.</p></fieldset>' +
      "</form>";
    abrirHoja("Reglas y seña", cuerpo, '<button type="button" class="pnl-btn sec" data-cerrar>Cancelar</button><button type="submit" form="form-reglas" class="pnl-btn pri">' + ico("check") + "Guardar</button>");
    var f = $("form-reglas");
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var pct = numero(f.porcentaje.value);
      if (f.sena.checked && (pct < 1 || pct > 100)) return marcarError(f.porcentaje, "Entre 1 y 100.");
      if (numero(f.recargo.value) > 100) return marcarError(f.recargo, "Hasta 100%.");
      if (cambiar(function () {
        var s = salon();
        s.reglas = Object.assign({}, s.reglas || {}, {
          recargoFindePct: numero(f.recargo.value),
          diasAnticipacionMin: numero(f.anticipacion.value),
          minimoCobro: numero(f.minimo.value),
          diasFinde: [].slice.call(f.querySelectorAll("[name=finde]:checked")).map(function (i) { return Number(i.value); }),
        });
        s.pagos = { sena: { activa: f.sena.checked, porcentaje: pct || 20 }, cuotas: Math.min(12, numero(f.cuotas.value)) };
        estado.salon = P.limpiarSalon(estado.salon);
      }, "Reglas guardadas. El cotizador ya calcula así.")) cerrarHoja();
    });
  }

  function abrirMP() {
    var cuerpo =
      '<form class="pnl-form" id="form-mp" novalidate>' +
      '<ol class="pnl-guia">' +
      '<li>Entrá a <a href="https://www.mercadopago.com.ar/developers/panel/app" target="_blank" rel="noopener">Mercado Pago Developers</a> con tu cuenta (la que recibe la plata).</li>' +
      "<li>Tocá <b>Crear aplicación</b>: nombre «Web del salón», tipo <b>Pagos online</b> → <b>Checkout Pro</b>.</li>" +
      "<li>En la app, entrá a <b>Credenciales de producción</b> y copiá el <b>Access Token</b> (empieza con APP_USR-).</li>" +
      "<li>Pegalo acá abajo y guardá.</li></ol>" +
      campo("Access Token de producción", '<input name="token" type="password" autocomplete="off" spellcheck="false" placeholder="APP_USR-..." maxlength="200">') +
      '<p class="pnl-ayuda">' + ico("lock") + "Queda guardado solo en el servidor, nunca se muestra en la web y solo se usa para crear los cobros de tus señas.</p>" +
      "</form>";
    var pie =
      (cuenta.tiene_mp ? '<button type="button" class="pnl-btn peligro" id="mp-quitar">' + ico("trash-2") + "Desconectar</button>" : "") +
      '<button type="button" class="pnl-btn sec" data-cerrar>Cancelar</button><button type="submit" form="form-mp" class="pnl-btn pri">' + ico("check") + "Guardar</button>";
    abrirHoja("Conectar Mercado Pago", cuerpo, pie);
    var f = $("form-mp");
    function enviar(valor, listo) {
      api("POST", "api/cuenta", JSON.stringify({ accion: "mp_token", valor: valor })).then(function (r) {
        if (!r.ok) return marcarError(f.token, r.datos.error || "No se pudo guardar.");
        cuenta.tiene_mp = r.datos.tiene_mp;
        cerrarHoja();
        render();
        aviso(listo);
      });
    }
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = String(f.token.value).trim();
      if (!/^(APP_USR|TEST)-[\w-]{20,}$/.test(v)) return marcarError(f.token, "Tiene que empezar con APP_USR- (es el Access Token, no la Public Key).");
      enviar(v, "Mercado Pago conectado. Tus clientes ya pueden señar online.");
    });
    if ($("mp-quitar")) $("mp-quitar").addEventListener("click", function () {
      enviar("", "Desconectaste Mercado Pago. El botón de seña ya no se muestra.");
    });
  }

  function abrirPassword() {
    var cuerpo =
      '<form class="pnl-form" id="form-pass" novalidate>' +
      campo("Contraseña actual", '<input name="actual" type="password" autocomplete="current-password" maxlength="200">') +
      campo("Contraseña nueva (8 o más)", '<input name="nueva" type="password" autocomplete="new-password" maxlength="200">') +
      "</form>";
    abrirHoja("Cambiar contraseña", cuerpo, '<button type="button" class="pnl-btn sec" data-cerrar>Cancelar</button><button type="submit" form="form-pass" class="pnl-btn pri">' + ico("check") + "Cambiar</button>");
    var f = $("form-pass");
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      if (String(f.nueva.value).length < 8) return marcarError(f.nueva, "Usá 8 caracteres o más.");
      api("POST", "api/cuenta", JSON.stringify({ accion: "password", actual: f.actual.value, nueva: f.nueva.value })).then(function (r) {
        if (!r.ok) return marcarError(r.datos.campo === "nueva" ? f.nueva : f.actual, r.datos.error || "No se pudo cambiar.");
        cerrarHoja();
        aviso("Contraseña cambiada. Las otras sesiones se cerraron.");
      });
    });
  }

  function suscribir(b) {
    b.disabled = true;
    b.innerHTML = ico("clock") + "Abriendo Mercado Pago…";
    api("POST", "api/cuenta", JSON.stringify({ accion: "suscribir" })).then(function (r) {
      if (r.ok && r.datos.url) return (location.href = r.datos.url);
      b.disabled = false;
      b.innerHTML = ico("credit-card") + "Activar plan";
      aviso(r.datos.error || "No pudimos abrir Mercado Pago. Probá de nuevo.", { tipo: "error" });
    });
  }

  function copiarWeb() {
    var url = linkWeb();
    var listo = function () {
      try { if (NUBE) localStorage.setItem("salon-compartido-" + NUBE.slug, "1"); } catch (e) {}
      aviso("Copiamos la dirección de tu web. Pegala en tu Instagram, estados y respuestas.");
      if (vista === "inicio") render();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(listo, listo);
    else listo();
  }

  function enlazarSalon(cont) {
    cont.addEventListener("click", function (e) {
      var b = e.target.closest("[data-salon], [data-espacio], [data-espacio-nuevo], [data-paso]");
      if (!b) return;
      if (b.hasAttribute("data-espacio")) return abrirEspacio(Number(b.getAttribute("data-espacio")));
      if (b.hasAttribute("data-espacio-nuevo")) return abrirEspacio(null);
      if (b.hasAttribute("data-paso")) {
        var q = b.getAttribute("data-paso").split(":");
        irA(q[0]);
        if (q[1] === "datos") abrirDatos();
        if (q[1] === "mp") abrirMP();
        if (q[1] === "espacio-0") abrirEspacio(0);
        if (q[1] === "copiar") copiarWeb();
        return;
      }
      var a = b.getAttribute("data-salon");
      if (a === "datos") return abrirDatos();
      if (a === "portada") return abrirPortada();
      if (a === "reglas") return abrirReglas();
      if (a === "mp") return abrirMP();
      if (a === "password") return abrirPassword();
      if (a === "copiar") return copiarWeb();
      if (a === "suscribir") return suscribir(b);
      if (a === "salir") {
        return api("POST", "/api/salir", "{}").then(function () {
          location.href = "/ingresar";
        });
      }
      if (a === "colores-base") {
        return cambiar(function () {
          marcaSalon().colores = {};
        }, "Volviste a los colores del estilo.");
      }
      if (a === "logo-quitar") {
        return cambiar(function () {
          marcaSalon().logo = "";
        }, "Sacaste el logo.");
      }
      if (a === "logo") {
        return elegirFotos(false, 600, function (d) {
          cambiar(function () {
            marcaSalon().logo = d[0];
          }, "Logo nuevo. Ya se ve en tu web.");
        });
      }
    });
    cont.addEventListener("change", function (e) {
      var t = e.target;
      if (t.name === "tema" && vista === "salon") {
        return cambiar(function () {
          salon().tema = t.value;
        }, "Estilo «" + TEMAS.filter(function (x) { return x.id === t.value; })[0].nombre + "» aplicado a tu web.");
      }
      if (t.hasAttribute("data-color")) {
        var k = t.getAttribute("data-color");
        return cambiar(function () {
          var mm = marcaSalon();
          mm.colores = Object.assign({}, mm.colores || {});
          mm.colores[k] = t.value;
        }, "Color guardado.");
      }
    });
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
        if (acc === "nuevo-stock") return abrirStock(null, false);
        if (acc === "nuevo-lugar") return abrirStock(null, true);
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
      if ((b = t.closest("[data-evento-org]"))) return abrirEvento(b.getAttribute("data-evento-org"), "org");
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
      if ((b = t.closest("[data-stock]"))) return abrirStock(Number(b.getAttribute("data-stock")), false);
      if ((b = t.closest("[data-lugar]"))) return abrirStock(Number(b.getAttribute("data-lugar")), true);
      if ((b = t.closest("[data-stock-cant]"))) {
        var sc = b.getAttribute("data-stock-cant").split(":").map(Number);
        var it0 = estado.stock[sc[0]];
        var nueva = Math.max(0, Math.min(999, it0.cantidad + sc[1]));
        if (nueva === it0.cantidad) return;
        return cambiar(function () {
          it0.cantidad = nueva;
        }, it0.nombre + ": ahora tenés " + nueva + ".");
      }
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
  enlazarSalon($("pnl-contenido"));
  render();
  if (NUBE && /[?&]plan=1/.test(location.search)) {
    history.replaceState(null, "", location.pathname + location.hash);
    api("GET", "api/cuenta").then(function (r) {
      if (!r.ok) return;
      cuenta = r.datos;
      pintarFranjaPlan();
      render();
      aviso(cuenta.estado === "activa" ? "¡Listo! Tu plan está activo." : "Recibimos tu suscripción. En cuanto Mercado Pago la confirme, se activa sola.");
    });
  }
})();
