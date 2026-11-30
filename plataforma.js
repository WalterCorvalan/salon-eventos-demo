/* Registro e ingreso de los dueños de salón (páginas /registro y /ingresar). Sin dependencias. */
(function () {
  "use strict";
  var $ = function (id) {
    return document.getElementById(id);
  };

  document.querySelectorAll("[data-ico]").forEach(function (el) {
    el.insertAdjacentHTML("afterbegin", window.icono(el.getAttribute("data-ico")));
  });
  document.querySelectorAll("[data-ver]").forEach(function (b) {
    b.addEventListener("click", function () {
      var i = b.parentNode.querySelector("input");
      var ver = i.type === "password";
      i.type = ver ? "text" : "password";
      b.textContent = ver ? "Ocultar" : "Ver";
    });
  });

  function slug(v) {
    return String(v || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30).replace(/-+$/, "");
  }
  function pesos(n) {
    return "$" + Math.round(n).toLocaleString("es-AR");
  }
  function marcar(form, nombre, texto) {
    var i = form.querySelector('[name="' + nombre + '"]');
    if (!i) return mostrar(texto);
    var c = i.closest(".pla-campo") || i.closest("label");
    var viejo = c.querySelector(".pla-error");
    if (viejo) viejo.remove();
    c.insertAdjacentHTML("beforeend", '<small class="pla-error"></small>');
    c.querySelector(".pla-error").textContent = texto;
    i.setAttribute("aria-invalid", "true");
    i.focus();
    i.addEventListener("input", function limpiar() {
      i.removeAttribute("aria-invalid");
      var e = c.querySelector(".pla-error");
      if (e) e.remove();
      i.removeEventListener("input", limpiar);
    }, { once: true });
  }
  function mostrar(texto) {
    var a = $("aviso");
    a.textContent = texto;
    a.hidden = !texto;
  }
  function enviar(ruta, datos) {
    return fetch(ruta, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-Salon": "1" },
      body: JSON.stringify(datos),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        return { ok: r.ok, datos: d };
      });
    });
  }
  function ocupado(btn, si, texto) {
    btn.disabled = si;
    if (si) {
      btn.setAttribute("data-texto", btn.textContent);
      btn.textContent = texto;
    } else btn.textContent = btn.getAttribute("data-texto") || btn.textContent;
  }

  /* ── Registro ── */
  var fr = $("form-registro");
  if (fr) {
    $("url-base").textContent = location.host + "/";
    var tocado = false;
    fr.slug.addEventListener("input", function () {
      tocado = true;
    });
    fr.nombre.addEventListener("input", function () {
      if (!tocado) fr.slug.value = slug(fr.nombre.value);
    });
    fr.slug.addEventListener("blur", function () {
      fr.slug.value = slug(fr.slug.value);
    });
    fetch("/api/plataforma/estado")
      .then(function (r) { return r.json(); })
      .then(function (e) {
        if (e.precio) $("precio").textContent = $("precio-2").textContent = pesos(e.precio);
        if (!e.alta) {
          var a = $("aviso-cerrado");
          a.hidden = false;
          a.textContent = "Estamos terminando de abrir las altas. Si querés, dejá tus datos por WhatsApp y te la armamos.";
        }
      })
      .catch(function () {});

    fr.addEventListener("submit", function (e) {
      e.preventDefault();
      mostrar("");
      var d = {
        nombre: fr.nombre.value.trim(),
        slug: slug(fr.slug.value || fr.nombre.value),
        ciudad: fr.ciudad.value.trim(),
        whatsapp: fr.whatsapp.value.replace(/\D/g, ""),
        email: fr.email.value.trim(),
        password: fr.password.value,
        acepto: fr.acepto.checked,
      };
      if (d.nombre.length < 2) return marcar(fr, "nombre", "Escribí el nombre de tu salón.");
      if (d.slug.length < 3) return marcar(fr, "slug", "Elegí una dirección de 3 letras o más.");
      if (d.whatsapp.length < 10) return marcar(fr, "whatsapp", "Con código de área, sin 0 ni 15. Ej.: 5493511234567");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email)) return marcar(fr, "email", "Revisá el email.");
      if (d.password.length < 8) return marcar(fr, "password", "Usá 8 caracteres o más.");
      if (!d.acepto) return mostrar("Para seguir, aceptá las condiciones.");
      var btn = $("btn");
      ocupado(btn, true, "Creando tu web…");
      enviar("/api/registro", d)
        .then(function (r) {
          if (r.ok) return (location.href = r.datos.admin + "#inicio");
          ocupado(btn, false);
          if (r.datos.campo && r.datos.campo !== "acepto") marcar(fr, r.datos.campo, r.datos.error);
          else mostrar(r.datos.error || "No pudimos crear tu web. Probá de nuevo.");
        })
        .catch(function () {
          ocupado(btn, false);
          mostrar("Sin conexión. Probá de nuevo.");
        });
    });
  }

  /* ── Ingreso ── */
  var fi = $("form-ingresar");
  if (fi) {
    fi.addEventListener("submit", function (e) {
      e.preventDefault();
      mostrar("");
      if (!fi.email.value.trim()) return marcar(fi, "email", "Escribí tu email.");
      if (!fi.password.value) return marcar(fi, "password", "Escribí tu contraseña.");
      var btn = $("btn");
      ocupado(btn, true, "Entrando…");
      enviar("/api/ingresar", { email: fi.email.value.trim(), password: fi.password.value })
        .then(function (r) {
          if (r.ok) return (location.href = r.datos.admin);
          ocupado(btn, false);
          mostrar(r.datos.error || "No pudimos entrar. Probá de nuevo.");
        })
        .catch(function () {
          ocupado(btn, false);
          mostrar("Sin conexión. Probá de nuevo.");
        });
    });
  }
})();
