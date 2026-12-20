"use strict";
/* نوبت‌گیری عمومی داخل سایت: نوبت‌های خالی را می‌خواند و درخواست نگه‌داشتن موقت می‌فرستد. */
(function () {
  const $ = (id) => document.getElementById(id);
  const faDay = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { weekday: "long", day: "numeric", month: "long" });
  const faNum = (s) => String(s).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
  const pick = { service: "", day: "", time: "", place: "" };
  let data = { items: [], services: {} };

  function height() {
    try { parent.postMessage({ icosBookHeight: document.documentElement.scrollHeight }, "*"); } catch (e) { /* خارج از قاب */ }
  }
  function chip(box, label, on, click) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "bk-chip";
    b.textContent = label;
    b.setAttribute("aria-pressed", on ? "true" : "false");
    b.addEventListener("click", click);
    box.appendChild(b);
  }
  function dayLabel(day) {
    const d = new Date(day + "T12:00:00Z");
    return faDay.format(d);
  }
  function render() {
    const sb = $("bk-services");
    sb.textContent = "";
    const have = Object.keys(data.services).filter((k) => data.items.some((x) => x.service === k));
    have.forEach((k) => chip(sb, data.services[k], pick.service === k, () => { pick.service = k; pick.day = ""; pick.time = ""; render(); }));
    $("bk-load").hidden = true;
    $("bk-empty").hidden = have.length > 0;
    const forSvc = data.items.filter((x) => x.service === pick.service);
    const days = [...new Set(forSvc.map((x) => x.day))].sort();
    $("bk-daybox").hidden = !pick.service;
    const db = $("bk-days");
    db.textContent = "";
    days.forEach((d) => chip(db, dayLabel(d), pick.day === d, () => { pick.day = d; pick.time = ""; render(); }));
    $("bk-timebox").hidden = !pick.day;
    const tb = $("bk-times");
    tb.textContent = "";
    forSvc.filter((x) => x.day === pick.day).sort((a, b) => a.time.localeCompare(b.time)).forEach((x) =>
      chip(tb, faNum(x.time), pick.time === x.time, () => { pick.time = x.time; pick.place = x.place; showForm(); }));
    height();
  }
  function showForm() {
    $("bk-pick").hidden = true;
    $("bk-form").hidden = false;
    $("bk-sel").textContent = `${data.services[pick.service]} · ${dayLabel(pick.day)} · ساعت ${faNum(pick.time)}`;
    $("bk-msg").textContent = "";
    height();
  }
  async function load() {
    try {
      const r = await fetch("api/patient/site-slots", { cache: "no-store" });
      if (!r.ok) throw new Error();
      data = await r.json();
    } catch (e) {
      $("bk-load").textContent = "دریافت نوبت‌ها ممکن نشد؛ کمی بعد دوباره تلاش کنید.";
      return;
    }
    render();
  }
  $("bk-back").addEventListener("click", () => { $("bk-form").hidden = true; $("bk-pick").hidden = false; load(); });
  $("bk-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector(".bk-go"), msg = $("bk-msg");
    btn.disabled = true;
    msg.textContent = "";
    try {
      const r = await fetch("api/patient/site-book", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: $("bk-name").value, phone: $("bk-phone").value, note: $("bk-note").value, website: $("bk-trap").value, service: pick.service, day: pick.day, time: pick.time }),
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) { msg.textContent = out.error || "ثبت انجام نشد؛ دوباره تلاش کنید."; if (r.status === 409) { pick.time = ""; load(); } return; }
      $("bk-form").hidden = true;
      $("bk-done").hidden = false;
      $("bk-done-text").textContent = `${data.services[pick.service]} · ${dayLabel(pick.day)} · ساعت ${faNum(pick.time)}`;
    } catch (err) {
      msg.textContent = "اتصال برقرار نشد؛ دوباره تلاش کنید.";
    } finally { btn.disabled = false; height(); }
  });
  load();
})();
