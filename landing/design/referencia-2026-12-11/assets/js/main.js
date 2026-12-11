(function () {
  "use strict";

  /* ---------- Ano no rodapé ---------- */
  document.querySelectorAll("[data-year]").forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });

  /* ---------- Navbar: sombra ao rolar ---------- */
  var nav = document.getElementById("topo-nav");
  if (nav) {
    var onScroll = function () { nav.classList.toggle("is-scrolled", window.scrollY > 8); };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* ---------- Menu do celular ---------- */
  var toggle = document.querySelector(".nav-toggle");
  var menu = document.getElementById("menu-celular");
  if (toggle && menu) {
    var setOpen = function (open, returnFocus) {
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
      menu.hidden = !open;
      if (!open && returnFocus) toggle.focus();
    };
    toggle.addEventListener("click", function () {
      setOpen(toggle.getAttribute("aria-expanded") !== "true");
    });
    menu.addEventListener("click", function (e) {
      if (e.target.closest("a")) setOpen(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") setOpen(false, true);
    });
    window.matchMedia("(min-width: 1040px)").addEventListener("change", function (mq) {
      if (mq.matches) setOpen(false);
    });
  }

  /* ---------- Seção ativa na navbar ---------- */
  var links = Array.prototype.slice.call(document.querySelectorAll('.nav-links a[href^="#"]'));
  if (links.length && "IntersectionObserver" in window) {
    var byId = {};
    links.forEach(function (a) { byId[a.getAttribute("href").slice(1)] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var a = byId[en.target.id];
        if (!a) return;
        if (en.isIntersecting) {
          links.forEach(function (l) { l.removeAttribute("aria-current"); });
          a.setAttribute("aria-current", "true");
        }
      });
    }, { rootMargin: "-40% 0px -55% 0px" });
    Object.keys(byId).forEach(function (id) {
      var s = document.getElementById(id);
      if (s) io.observe(s);
    });
  }

  /* =========================================================
     Formulários
     ========================================================= */
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function onlyDigits(v) { return (v || "").replace(/\D+/g, ""); }

  function validCNPJ(value) {
    var c = onlyDigits(value);
    if (c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false;
    var calc = function (len) {
      var w = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
      var sum = 0;
      for (var i = 0; i < len; i++) sum += Number(c[i]) * w[i];
      var r = sum % 11;
      return r < 2 ? 0 : 11 - r;
    };
    return calc(12) === Number(c[12]) && calc(13) === Number(c[13]);
  }

  function maskCNPJ(v) {
    var d = onlyDigits(v).slice(0, 14);
    return d
      .replace(/^(\d{2})(\d)/, "$1.$2")
      .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1/$2")
      .replace(/(\d{4})(\d)/, "$1-$2");
  }

  function maskPhone(v) {
    var d = onlyDigits(v).slice(0, 11);
    if (d.length <= 2) return d.length ? "(" + d : "";
    if (d.length <= 6) return "(" + d.slice(0, 2) + ") " + d.slice(2);
    if (d.length <= 10) return "(" + d.slice(0, 2) + ") " + d.slice(2, 6) + "-" + d.slice(6);
    return "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7);
  }

  /* Regras: cada uma devolve a mensagem de erro ou "" */
  var RULES = {
    email: function (v) {
      if (!v.trim()) return "Informe um e-mail.";
      if (!EMAIL_RE.test(v.trim())) return "E-mail inválido. Confira o endereço.";
      return "";
    },
    razao: function (v) {
      if (!v.trim()) return "Informe a razão social.";
      if (v.trim().length < 3) return "Razão social muito curta. Confira o nome.";
      return "";
    },
    cnpj: function (v) {
      if (!onlyDigits(v)) return "Informe o CNPJ.";
      if (onlyDigits(v).length !== 14) return "O CNPJ tem 14 números. Confira o que falta.";
      if (!validCNPJ(v)) return "CNPJ inválido. Confira os números.";
      return "";
    },
    nome: function (v) {
      if (!v.trim()) return "Informe o nome do responsável.";
      if (v.trim().split(/\s+/).length < 2) return "Informe nome e sobrenome.";
      return "";
    },
    telefone: function (v) {
      var d = onlyDigits(v);
      if (!d) return "Informe um telefone.";
      if (d.length < 10) return "Telefone incompleto. Inclua o DDD.";
      return "";
    },
    aceite: function (_v, el) {
      return el.checked ? "" : "Para continuar, aceite o contato.";
    }
  };

  function errorEl(input) {
    var id = (input.getAttribute("aria-describedby") || "").split(" ").filter(function (x) { return /-erro$/.test(x); })[0];
    return id ? document.getElementById(id) : null;
  }

  function check(input) {
    var rule = RULES[input.getAttribute("data-rule") || input.name];
    if (!rule) return true;
    var msg = rule(input.value || "", input);
    var err = errorEl(input);
    if (err) err.textContent = msg;
    if (msg) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
    return !msg;
  }

  function isDemo(url) { return !url || /SEU_ID/.test(url); }

  function send(url, data) {
    if (isDemo(url)) {
      if (window.console) console.info("[Praxis] Modo de demonstração: configure assets/js/config.js para enviar de verdade.", data);
      return new Promise(function (res) { setTimeout(res, 700); });
    }
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(data),
      credentials: "omit",
      referrerPolicy: "no-referrer"
    }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); });
  }

  function setupForm(form) {
    var kind = form.getAttribute("data-form");
    var endpoints = window.PRAXIS_FORMS || {};
    var fields = Array.prototype.slice.call(form.querySelectorAll("[data-rule], input[name=email], input[name=aceite]"));
    var submit = form.querySelector('button[type="submit"]');
    var okBox = form.querySelector("[data-ok]") || document.querySelector('[data-ok-for="' + form.id + '"]');
    var errBox = form.querySelector("[data-err]");
    var touched = new WeakSet();

    // Máscaras
    form.querySelectorAll("[data-mask]").forEach(function (el) {
      var fn = el.getAttribute("data-mask") === "cnpj" ? maskCNPJ : maskPhone;
      el.addEventListener("input", function () {
        el.value = fn(el.value);
      });
    });

    fields.forEach(function (el) {
      el.addEventListener("blur", function () { if (el.value || el.type === "checkbox") { touched.add(el); check(el); } });
      el.addEventListener(el.type === "checkbox" ? "change" : "input", function () {
        if (touched.has(el) || el.getAttribute("aria-invalid") === "true") check(el);
      });
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (errBox) errBox.hidden = true;

      var firstBad = null;
      fields.forEach(function (el) {
        touched.add(el);
        if (!check(el) && !firstBad) firstBad = el;
      });
      if (firstBad) { firstBad.focus(); return; }

      // Robôs preenchem o campo oculto
      var trap = form.querySelector('[name="_gotcha"]');
      if (trap && trap.value) return;

      var data = {};
      new FormData(form).forEach(function (v, k) { if (k !== "_gotcha") data[k] = typeof v === "string" ? v.trim() : v; });
      data.formulario = kind;
      data.pagina = location.pathname;

      var label = submit.textContent;
      submit.disabled = true;
      submit.setAttribute("aria-busy", "true");
      submit.textContent = "Enviando…";

      send(endpoints[kind], data).then(function () {
        form.reset();
        fields.forEach(function (el) { el.removeAttribute("aria-invalid"); });
        if (kind === "contratar") {
          form.hidden = true;
          if (okBox) { okBox.hidden = false; okBox.focus(); }
        } else if (okBox) {
          okBox.hidden = false;
        }
      }).catch(function () {
        if (errBox) { errBox.hidden = false; }
      }).then(function () {
        submit.disabled = false;
        submit.removeAttribute("aria-busy");
        submit.textContent = label;
      });
    });
  }

  document.querySelectorAll("form[data-form]").forEach(setupForm);
})();
