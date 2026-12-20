(function () {
  "use strict";
  var faWeek = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { weekday: "long" });
  var faDayNum = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { day: "numeric" });
  function faDay(d) { return faWeek.format(d) + " " + faDayNum.format(d); }
  var faMonth = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { month: "long", year: "numeric" });
  var faFull = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { weekday: "long", day: "numeric", month: "long" });
  function faNum(s) { return String(s).replace(/\d/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹"[d]; }); }
  function at(day) { return new Date(day + "T12:00:00Z"); }

  function mount(root) {
    var cfg;
    try { cfg = JSON.parse(root.getAttribute("data-config")); } catch (e) { return; }
    var T = cfg.text, pick = { service: "", day: "", time: "" }, data = { items: [] };
    function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
    function chip(box, label, on, click) {
      var b = el("button", "icos-chip", label); b.type = "button"; b.setAttribute("aria-pressed", on ? "true" : "false"); b.addEventListener("click", click); box.appendChild(b);
    }
    root.textContent = "";
    root.appendChild(el("h3", "icos-h1", T.title));
    if (cfg.closed) { root.appendChild(el("p", "icos-note", T.closed)); return; }
    root.appendChild(el("p", "icos-muted", T.intro));

    var pickBox = el("div"), svcBox = el("div", "icos-chips"), dayHost = el("div"), timeHost = el("div"), load = el("p", "icos-muted", "در حال دریافت نوبت‌های خالی…"), empty = el("p", "icos-note", T.empty);
    empty.hidden = true;
    pickBox.append(el("h4", "icos-h2", T.stepService), svcBox, dayHost, timeHost, empty, load);
    root.appendChild(pickBox);

    var form = el("form"), sel = el("p", "icos-sel"), msg = el("p", "icos-msg");
    form.noValidate = true; form.hidden = true;
    function field(label, input) { var l = el("label"); l.append(label, input); return l; }
    var name = el("input"); name.type = "text"; name.maxLength = 60; name.autocomplete = "name"; name.required = true;
    var phone = el("input"); phone.type = "tel"; phone.inputMode = "numeric"; phone.maxLength = 14; phone.autocomplete = "tel"; phone.placeholder = "۰۹۱۲۱۲۳۴۵۶۷"; phone.required = true;
    var note = el("textarea"); note.rows = 2; note.maxLength = 200;
    var trap = el("input"); trap.type = "text"; trap.tabIndex = -1; trap.autocomplete = "off";
    var trapLabel = el("label", "icos-trap"); trapLabel.setAttribute("aria-hidden", "true"); trapLabel.append("وب‌سایت", trap);
    var terms = el("input"); terms.type = "checkbox";
    var termsLabel = el("label", "icos-check"); termsLabel.append(terms, T.terms);
    var go = el("button", "icos-go", T.button); go.type = "submit";
    var back = el("button", "icos-link", "تغییر زمان"); back.type = "button";
    form.append(el("h4", "icos-h2", T.stepDetails), sel, field(T.name, name), field(T.phone, phone));
    if (T.noteOn) form.appendChild(field(T.note, note));
    form.appendChild(trapLabel);
    if (T.termsOn) form.appendChild(termsLabel);
    form.append(go, back, msg);
    root.appendChild(form);

    var done = el("div", "icos-ok"), doneText = el("p");
    done.hidden = true; done.append(el("h4", null, T.successTitle), doneText, el("p", "icos-muted", T.success));
    root.appendChild(done);

    function render() {
      svcBox.textContent = ""; dayHost.textContent = ""; timeHost.textContent = "";
      var have = Object.keys(cfg.services).filter(function (k) { return data.items.some(function (x) { return x.service === k; }); });
      load.hidden = true; empty.hidden = have.length > 0; pickBox.querySelector(".icos-h2").hidden = !have.length;
      have.forEach(function (k) { chip(svcBox, cfg.services[k], pick.service === k, function () { pick.service = k; pick.day = ""; pick.time = ""; render(); }); });
      if (!pick.service) return;
      var forSvc = data.items.filter(function (x) { return x.service === pick.service; });
      var days = forSvc.map(function (x) { return x.day; }).filter(function (d, i, a) { return a.indexOf(d) === i; }).sort();
      dayHost.appendChild(el("h4", "icos-h2", T.stepDay));
      var lastMonth = "", box = null;
      days.forEach(function (d) {
        var m = faMonth.format(at(d));
        if (m !== lastMonth) { dayHost.appendChild(el("p", "icos-month", m)); box = el("div", "icos-chips"); dayHost.appendChild(box); lastMonth = m; }
        chip(box, faDay(at(d)), pick.day === d, function () { pick.day = d; pick.time = ""; render(); });
      });
      if (!pick.day) return;
      timeHost.appendChild(el("h4", "icos-h2", T.stepTime));
      var tb = el("div", "icos-chips"); timeHost.appendChild(tb);
      forSvc.filter(function (x) { return x.day === pick.day; }).sort(function (a, b) { return a.time < b.time ? -1 : 1; }).forEach(function (x) {
        chip(tb, faNum(x.time), pick.time === x.time, function () { pick.time = x.time; showForm(); });
      });
    }
    function summary() { return cfg.services[pick.service] + " · " + faFull.format(at(pick.day)) + " · ساعت " + faNum(pick.time); }
    function showForm() { pickBox.hidden = true; form.hidden = false; sel.textContent = summary(); msg.textContent = ""; form.scrollIntoView({ block: "nearest" }); }
    function loadSlots() {
      fetch(cfg.portal + "/api/patient/site-slots", { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (j) {
        var last = new Date(Date.now() + cfg.daysAhead * 86400000).toISOString().slice(0, 10);
        data = { items: (j.items || []).filter(function (x) { return cfg.services[x.service] && x.day <= last; }) };
        render();
      }).catch(function () { load.hidden = false; load.textContent = "دریافت نوبت‌ها ممکن نشد؛ کمی بعد دوباره تلاش کنید."; });
    }
    back.addEventListener("click", function () { form.hidden = true; pickBox.hidden = false; loadSlots(); });
    form.addEventListener("submit", function (e) {
      e.preventDefault(); msg.textContent = "";
      if (T.termsOn && !terms.checked) { msg.textContent = "برای ادامه شرایط را بپذیرید."; return; }
      go.disabled = true;
      fetch(cfg.portal + "/api/patient/site-book", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.value, phone: phone.value, note: T.noteOn ? note.value : "", website: trap.value, service: pick.service, day: pick.day, time: pick.time }),
      }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); }).then(function (res) {
        if (!res.ok) { msg.textContent = res.j.error || "ثبت انجام نشد؛ دوباره تلاش کنید."; if (res.status === 409) { pick.time = ""; form.hidden = true; pickBox.hidden = false; loadSlots(); } return; }
        form.hidden = true; done.hidden = false; doneText.textContent = summary(); done.scrollIntoView({ block: "nearest" });
      }).catch(function () { msg.textContent = "اتصال برقرار نشد؛ دوباره تلاش کنید."; }).then(function () { go.disabled = false; });
    });
    loadSlots();
  }
  function init() { Array.prototype.forEach.call(document.querySelectorAll(".icos-bk[data-config]"), mount); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
