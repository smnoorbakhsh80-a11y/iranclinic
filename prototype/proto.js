"use strict";
// نمونهٔ کلیک‌خور طراحی تازه؛ همهٔ نام‌ها و عددها ساختگی‌اند.
(() => {
  const $ = id => document.getElementById(id);
  const fa = v => String(v).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const h = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

  // ── آیکون‌های دورنگ (یک وزن خط، لایهٔ رنگی کم‌رنگ زیر خط) ──
  const I = {
    home: ['M4.5 11 12 4.5 19.5 11v8a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z', 'M4 11.5 12 4.5l8 7M9.5 20v-5.5h5V20'],
    phone: ['M6 4.5h2.5l1.6 4-2 1.4a10.5 10.5 0 0 0 5 5l1.4-2 4 1.6V17a2 2 0 0 1-2.1 2A14 14 0 0 1 5 6.6 2 2 0 0 1 6 4.5z', 'M6 4.5h2.5l1.6 4-2 1.4a10.5 10.5 0 0 0 5 5l1.4-2 4 1.6V17a2 2 0 0 1-2.1 2A14 14 0 0 1 5 6.6 2 2 0 0 1 6 4.5zM14.5 4.5a5 5 0 0 1 5 5'],
    calendar: ['M4 9h16v9.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z', 'M5.5 5.5h13A1.5 1.5 0 0 1 20 7v11.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5V7a1.5 1.5 0 0 1 1.5-1.5zM4 10h16M8.5 3.5v4M15.5 3.5v4M8 14h2M14 14h2'],
    user: ['M12 12a3.8 3.8 0 1 0 0-7.6 3.8 3.8 0 0 0 0 7.6zM5 19.5a7 7 0 0 1 14 0z', 'M12 12a3.8 3.8 0 1 0 0-7.6 3.8 3.8 0 0 0 0 7.6zM5 19.5a7 7 0 0 1 14 0'],
    clipboard: ['M6.5 5.5h11a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1z', 'M6.5 5.5h11a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1zM9 4h6v3H9zM9 11.5h6M9 15h4'],
    chart: ['M5 13h3v6H5zM10.5 8h3v11h-3zM16 11h3v8h-3z', 'M5 13h3v6H5zM10.5 8h3v11h-3zM16 11h3v8h-3zM4 19.5h16'],
    settings: ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 3.5v2.3M12 18.2v2.3M3.5 12h2.3M18.2 12h2.3M6 6l1.6 1.6M16.4 16.4 18 18M6 18l1.6-1.6M16.4 7.6 18 6'],
    search: ['M11 17a6 6 0 1 0 0-12 6 6 0 0 0 0 12z', 'M11 17a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM16 16l4 4'],
    bell: ['M6.5 16v-5a5.5 5.5 0 0 1 11 0v5l1.5 2h-14z', 'M6.5 16v-5a5.5 5.5 0 0 1 11 0v5l1.5 2h-14zM10 20.5a2 2 0 0 0 4 0'],
    plus: ['', 'M12 5.5v13M5.5 12h13'],
    x: ['', 'M6.5 6.5l11 11M17.5 6.5l-11 11'],
    check: ['', 'M5.5 12.5 10 17l8.5-9.5'],
    message: ['M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2V14a2 2 0 0 1-2 2H10l-4 3.5V16h0a1.5 1.5 0 0 1-1.5-1.5z', 'M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2V14a2 2 0 0 1-2 2H10l-4 3.5V16a1.5 1.5 0 0 1-1.5-1.5zM8.5 9h7M8.5 12h4'],
    file: ['M6.5 3.5h7l4 4v12a1 1 0 0 1-1 1h-10a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z', 'M6.5 3.5h7l4 4v12a1 1 0 0 1-1 1h-10a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1zM13.5 3.5v4h4M9 13h6M9 16.5h4'],
    flame: ['M12 20.5c3.3 0 5.5-2.3 5.5-5.3 0-3.7-3.2-5.7-4-9.7-2.3 1.7-3 4-3 5.6-1-.6-1.6-1.6-1.8-2.6-1.6 1.6-2.2 3.5-2.2 5.2 0 3.6 2.4 6.8 5.5 6.8z', 'M12 20.5c3.3 0 5.5-2.3 5.5-5.3 0-3.7-3.2-5.7-4-9.7-2.3 1.7-3 4-3 5.6-1-.6-1.6-1.6-1.8-2.6-1.6 1.6-2.2 3.5-2.2 5.2 0 3.6 2.4 6.8 5.5 6.8z'],
    clock: ['M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 7.5V12l3 2'],
    stethoscope: ['M17.5 13.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', 'M6 4H5v5a4 4 0 0 0 8 0V4h-1M9 13v1.5a4.5 4.5 0 0 0 9 0v-1M17.5 13.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'],
    wallet: ['M4.5 7.5h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z', 'M4.5 7.5h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1v-11A2 2 0 0 1 6.5 5.5h10M15.5 13.5h1.5'],
    target: ['M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM12 12h.01'],
    userplus: ['M10 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3.5 19.5a6.5 6.5 0 0 1 13 0z', 'M10 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3.5 19.5a6.5 6.5 0 0 1 13 0M18.5 8v5M16 10.5h5'],
    sparkle: ['M12 4.5 13.8 10l5.7 2-5.7 2-1.8 5.5-1.8-5.5-5.7-2 5.7-2z', 'M12 4.5 13.8 10l5.7 2-5.7 2-1.8 5.5-1.8-5.5-5.7-2 5.7-2z'],
    note: ['M5.5 4.5h13v15h-13z', 'M5.5 4.5h13v15h-13zM9 9h6M9 12.5h6M9 16h3'],
  };
  function ico(name, cls = "") {
    const [fill, stroke] = I[name] || I.sparkle, ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("class", `ico ${cls}`.trim());
    if (fill) { const f = document.createElementNS(ns, "path"); f.setAttribute("d", fill); f.setAttribute("class", "duo"); svg.append(f); }
    const s = document.createElementNS(ns, "path"); s.setAttribute("d", stroke); svg.append(s); return svg;
  }
  const hydrateIcons = (root = document) => { for (const n of root.querySelectorAll("[data-ico]")) { if (n.firstChild?.nodeName === "svg") continue; const svg = ico(n.dataset.ico); if (n.tagName === "I") n.replaceWith(svg); else n.append(svg); } };
  hydrateIcons();

  const initials = name => name.split(" ").map(w => w[0]).slice(0, 2).join("‌");
  const tint = name => `av-${[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % 5}`;
  const avatar = (name, extra = "") => { const a = h("span", `av ${tint(name)} ${extra}`.trim(), initials(name)); a.setAttribute("aria-hidden", "true"); return a; };

  // عدد شمار: از عدد فعلی تا عدد تازه، نرم
  function countTo(node, to, ms = 700) {
    const from = Number(node.dataset.v || 0); node.dataset.v = to;
    if (reduce || from === to) { node.textContent = fa(to); return; }
    const t0 = performance.now(), step = t => { const k = Math.min(1, (t - t0) / ms), e = 1 - (1 - k) ** 4; node.textContent = fa(Math.round(from + (to - from) * e)); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  // نشانگر لغزان زیر دکمهٔ فعال (تب‌ها، صف‌ها، منو)
  function slide(container, ind, active) {
    if (!active) return; const c = container.getBoundingClientRect(), a = active.getBoundingClientRect();
    ind.style.width = `${a.width}px`; ind.style.height = `${a.height}px`;
    ind.style.transform = `translate(${a.left - c.left + container.scrollLeft}px, ${a.top - c.top + container.scrollTop}px)`;
  }
  function toast(text, icon = "check") { const n = $("toast"); n.replaceChildren(ico(icon), h("span", "", text)); n.hidden = false; n.classList.remove("show"); void n.offsetWidth; n.classList.add("show"); clearTimeout(n._t); n._t = setTimeout(() => n.classList.remove("show"), 2600); }
  function burst(x, y) {
    if (reduce) return; for (let i = 0; i < 10; i++) { const p = h("i", "spark"); const a = (Math.PI * 2 * i) / 10, d = 26 + Math.random() * 18; p.style.left = `${x}px`; p.style.top = `${y}px`; p.style.setProperty("--dx", `${Math.cos(a) * d}px`); p.style.setProperty("--dy", `${Math.sin(a) * d}px`); document.body.append(p); setTimeout(() => p.remove(), 700); }
  }

  // ── دادهٔ ساختگی ──
  const tasks = [
    { id: 1, kind: "call", name: "نرگس احمدی", what: "پیگیری ۴۸ ساعته · جراحی اسلیو", when: "سررسید امروز", warm: "hot" },
    { id: 2, kind: "call", name: "علی کریمی", what: "تماس بی‌پاسخ دیروز · بای‌پس", when: "۱۰:۳۰", warm: "warm" },
    { id: 3, kind: "call", name: "مریم صادقی", what: "مشاورهٔ مالی و اقساط", when: "۱۱:۰۰", warm: "hot" },
    { id: 4, kind: "visit", name: "سارا رحیمی", what: "ویزیت جراح · اولین مراجعه", when: "۱۷:۳۰", warm: "hot" },
    { id: 5, kind: "visit", name: "رضا موسوی", what: "ویزیت تغذیه · دو هفته بعد عمل", when: "۱۸:۰۰" },
    { id: 6, kind: "docs", name: "زهرا نوری", what: "مدارک قبل عمل ناقص: اکو", when: "عمل ۲۸ آذر" },
    { id: 7, kind: "call", name: "حمید رستمی", what: "لید تازه از سایت", when: "۲ ساعت پیش", warm: "warm" },
    { id: 8, kind: "docs", name: "فاطمه جعفری", what: "آزمایش خون رسید؛ بررسی کنید", when: "امروز" },
    { id: 9, kind: "visit", name: "لیلا حسینی", what: "نوبت مطب ثبت شد", when: "۹:۴۰", done: true },
  ];
  const kinds = [["all", "همه", "sparkle"], ["call", "تماس", "phone"], ["visit", "ویزیت", "stethoscope"], ["docs", "مدارک", "file"]];
  const kindIcon = { call: "phone", visit: "stethoscope", docs: "file" };
  const day = [["۱۶:۰۰", "رضا موسوی", "ویزیت تغذیه"], ["۱۶:۳۰", "مینا شریفی", "آمپول · تزریق سوم"], ["۱۷:۰۰", "کاوه اکبری", "ویزیت جراح"], ["۱۷:۳۰", "سارا رحیمی", "ویزیت جراح"], ["۱۸:۰۰", "نیلوفر یزدانی", "مشاورهٔ زیبایی"]];
  const refs = [["بهاره قاسمی", "از پذیرش: هماهنگی تاریخ عمل", "۲۰ دقیقه پیش"], ["امیر نادری", "از پشتیبانی: درخواست مشاورهٔ مالی", "۱ ساعت پیش"]];
  const status = { new: ["جدید", "violet"], follow: ["در پیگیری", "blue"], booked: ["نوبت گرفته", "green"], noanswer: ["بی‌پاسخ", "amber"], docs: ["تکمیل مدارک", "amber"], done: ["عمل شده", "green"] };
  const leads = [
    ["نرگس احمدی", "جراحی اسلیو", "اینستاگرام", "hot", "follow", "امروز · پیگیری", "سلمانی"],
    ["علی کریمی", "بای‌پس", "تماس مستقیم", "warm", "noanswer", "امروز · تماس دوباره", "محسنی‌پور"],
    ["حمید رستمی", "جراحی اسلیو", "سایت", "warm", "new", "اولین تماس", "سلمانی"],
    ["سارا رحیمی", "جراحی اسلیو", "اینستاگرام", "hot", "booked", "ویزیت · ۲۵ آذر", "سلمانی"],
    ["مریم صادقی", "بای‌پس", "معرفی بیمار", "hot", "follow", "مشاورهٔ مالی", "محسنی‌پور"],
    ["پریسا طاهری", "آمپول لاغری", "تبلیغات", "cold", "noanswer", "فردا", "عبداللهی"],
    ["زهرا نوری", "جراحی اسلیو", "اینستاگرام", "hot", "docs", "اکو قلب", "سلمانی"],
    ["مهدی فرهادی", "زیبایی", "سایت", "warm", "new", "اولین تماس", "محسنی‌پور"],
    ["الهام کاظمی", "بای‌پس", "تماس مستقیم", "cold", "follow", "۲۸ آذر", "سلمانی"],
    ["لیلا حسینی", "جراحی اسلیو", "معرفی بیمار", "hot", "booked", "ویزیت · ۲۶ آذر", "محسنی‌پور"],
    ["کامران شهابی", "جراحی اسلیو", "اینستاگرام", "warm", "done", "پیگیری بعد عمل", "سلمانی"],
  ].map(([name, service, source, warm, st, next, owner]) => ({ name, service, source, warm, st, next, owner }));
  const queues = [["all", "همه"], ["today", "کار امروز"], ["new", "جدید"], ["noanswer", "بی‌پاسخ"], ["follow", "در پیگیری"], ["booked", "نوبت گرفته"], ["docs", "مدارک"], ["done", "عمل شده"]];
  const inQueue = (l, q) => q === "all" || l.st === q || (q === "today" && /امروز|اولین/.test(l.next));
  const warmName = { hot: "داغ", warm: "گرم", cold: "سرد" };

  // ── امروز من ──
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tehran", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  document.querySelector(".hello h1").textContent = `${hour < 12 ? "صبح بخیر" : hour < 17 ? "ظهر بخیر" : "عصر بخیر"}، مهدی`;
  const dp = Object.fromEntries(new Intl.DateTimeFormat("fa-IR-u-ca-persian", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).formatToParts(new Date()).map(p => [p.type, p.value]));
  const dateLine = $("today-date");
  const stats = [["phone", "تماس‌های امروز", 12, "۴ تا الان انجام شد", "blue"], ["calendar", "نوبت‌های امروز", 18, "۳ نفر حاضر شده‌اند", "green"], ["userplus", "لید تازه", 9, "۳ بیشتر از دیروز", "violet"], ["flame", "داغِ بی‌پیگیری", 2, "بیش از ۲۴ ساعت", "rose"]];
  for (const [i, [icon, label, n, sub, c]] of stats.entries()) {
    const card = h("button", `stat c-${c}`); card.type = "button"; card.style.setProperty("--i", i);
    const tile = h("span", "tile"); tile.append(ico(icon)); const num = h("b", "num", "۰");
    const txt = h("span", "s-txt"); txt.append(h("span", "", label), h("small", "", sub));
    card.append(tile, num, txt); card.onclick = () => { location.hash = icon === "calendar" ? "today" : "leads"; }; $("stats").append(card); card._num = num; card._n = n;
  }
  let kind = "all";
  const taskInd = h("span", "seg-ind");
  function progress() { const all = tasks.length, done = tasks.filter(t => t.done).length; countTo($("done-n"), done); countTo($("all-n"), all); $("done-bar").style.width = `${Math.round(done / all * 100)}%`; dateLine.textContent = `${dp.weekday} ${dp.day} ${dp.month} ${dp.year} · ${fa(all - done)} کار باز دارید`; }
  function renderTasks(animate = true) {
    const tabs = $("task-tabs"); tabs.replaceChildren(taskInd);
    let on;
    for (const [k, label, icon] of kinds) {
      const n = tasks.filter(t => !t.done && (k === "all" || t.kind === k)).length;
      const b = h("button", k === kind ? "on" : ""); b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", k === kind);
      b.append(ico(icon), h("span", "", label), h("em", "", fa(n))); b.onclick = () => { kind = k; renderTasks(); }; tabs.append(b); if (k === kind) on = b;
    }
    requestAnimationFrame(() => slide(tabs, taskInd, on));
    const list = $("task-list"); list.replaceChildren();
    const shown = tasks.filter(t => kind === "all" || t.kind === kind).sort((a, b) => a.done - b.done);
    shown.forEach((t, i) => {
      const li = h("li", `task${t.done ? " is-done" : ""}${animate ? " in" : ""}`); li.style.setProperty("--i", i);
      const chk = h("button", "chk"); chk.type = "button"; chk.setAttribute("aria-label", t.done ? "انجام شده" : "علامت انجام شد"); chk.append(ico("check"));
      chk.onclick = e => { if (t.done) return; const r = chk.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2); li.classList.add("completing"); t.done = true; setTimeout(() => { renderTasks(false); progress(); toast(`«${t.name}» انجام شد؛ یک کار کمتر.`); }, reduce ? 0 : 520); e.stopPropagation(); };
      const kindTile = h("span", `ktile k-${t.kind}`); kindTile.append(ico(kindIcon[t.kind]));
      const body = h("div", "t-body"); const nm = h("b"); nm.append(h("span", "", t.name)); if (t.warm === "hot") { const f = h("span", "hot-flag"); f.append(ico("flame")); f.title = "لید داغ"; nm.append(f); } body.append(nm, h("span", "", t.what));
      const meta = h("div", "t-meta"); const tm = h("time"); tm.append(ico("clock"), h("span", "", t.when)); meta.append(tm);
      const act = h(t.kind === "call" ? "a" : "button", "btn sm" + (t.kind === "call" ? " soft" : ""));
      if (t.kind === "call") { act.href = "tel:"; act.append(ico("phone"), h("span", "", "تماس")); } else { act.type = "button"; act.append(h("span", "", t.kind === "visit" ? "پرونده" : "بررسی")); act.onclick = () => { location.hash = "patient"; }; }
      li.append(chk, avatar(t.name), body, meta, t.done ? kindTile : act); list.append(li);
    });
  }
  for (const [i, [time, name, what]] of day.entries()) { const li = h("li", "in"), d = h("div"); li.style.setProperty("--i", i); d.append(h("b", "", name), h("span", "", what)); li.append(h("time", "", time), avatar(name, "sm"), d); if (name === "سارا رحیمی") { li.classList.add("now"); li.append(h("span", "live", "الان")); } $("day-list").append(li); }
  for (const [name, what, when] of refs) { const li = h("li"); const d = h("div"); d.append(h("b", "", name), h("span", "", what)); li.append(avatar(name, "sm"), d, h("time", "", when)); $("ref-list").append(li); }

  // ── لیدها ──
  let queue = "all";
  const qInd = h("span", "q-ind");
  function renderLeads() {
    const q = $("queues"); q.replaceChildren(qInd); let on;
    for (const [k, label] of queues) { const b = h("button", k === queue ? "on" : ""); b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", k === queue); b.append(h("span", "", label), h("em", "", fa(leads.filter(l => inQueue(l, k)).length))); b.onclick = () => { queue = k; renderLeads(); }; q.append(b); if (k === queue) on = b; }
    requestAnimationFrame(() => slide(q, qInd, on));
    const rows = leads.filter(l => inQueue(l, queue));
    countTo($("lead-count"), rows.length, 400);
    const tb = $("lead-rows"); tb.replaceChildren();
    rows.forEach((l, i) => {
      const tr = h("tr", "in"); tr.tabIndex = 0; tr.style.setProperty("--i", i);
      const who = h("td", "who"), wi = h("div", "cell"), w = h("div"); w.append(h("b", "", l.name), h("span", "", "شمارهٔ ساختگی")); wi.append(avatar(l.name), w); who.append(wi);
      const st = h("td"); st.append(h("span", `pill ${status[l.st][1]}`, status[l.st][0]));
      const wm = h("td"); const dot = h("span", `dot ${l.warm}`, warmName[l.warm]); wm.append(dot);
      const own = h("td", "owner"), oi = h("div", "cell"); oi.append(avatar(l.owner, "xs"), h("span", "", l.owner));
      const quick = h("div", "quick"); for (const [icon, label, fn] of [["phone", "تماس", () => openDrawer(l)], ["message", "پیامک", () => toast(`پیامک برای ${l.name} در صف ارسال رفت.`, "message")], ["file", "پرونده", () => { location.hash = "patient"; }]]) { const b = h("button", "qbtn"); b.type = "button"; b.setAttribute("aria-label", label); b.title = label; b.append(ico(icon)); b.onclick = e => { e.stopPropagation(); fn(); }; quick.append(b); }
      own.append(oi, quick);
      tr.append(who, h("td", "svc", l.service), h("td", "muted src", l.source), wm, st, h("td", "nx", l.next), own);
      tr.onclick = () => openDrawer(l); tr.onkeydown = e => { if (e.key === "Enter") openDrawer(l); };
      tb.append(tr);
    });
  }

  // پنجرهٔ کناری
  const results = [["پاسخ نداد", "clock"], ["پیگیری بعدی", "calendar"], ["نوبت مطب", "stethoscope"], ["مشاورهٔ مالی", "wallet"], ["منصرف شد", "x"]];
  let lastFocus;
  function openDrawer(l) {
    lastFocus = document.activeElement;
    const av = $("d-av"); av.className = `av ${tint(l.name)}`; av.textContent = initials(l.name);
    $("d-name").textContent = l.name; $("d-sub").textContent = `${l.service} · ${l.source} · ${status[l.st][0]}`;
    const box = $("d-results"); box.replaceChildren();
    for (const [r, icon] of results) { const b = h("button", "opt"); b.type = "button"; b.append(ico(icon), h("span", "", r)); b.onclick = () => { for (const x of box.children) x.classList.remove("on"); b.classList.add("on"); }; box.append(b); }
    $("drawer").classList.remove("saved");
    $("drawer").hidden = $("scrim").hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add("drawer-open"))); setTimeout(() => $("d-call").focus(), 60);
  }
  function closeDrawer() { document.body.classList.remove("drawer-open"); setTimeout(() => { $("drawer").hidden = $("scrim").hidden = true; lastFocus?.focus?.(); }, reduce ? 0 : 300); }
  $("d-close").onclick = closeDrawer; $("scrim").onclick = closeDrawer; $("d-open").onclick = closeDrawer;
  $("d-save").onclick = () => {
    if (!$("d-results").querySelector(".on")) { const box = $("d-results"); box.classList.remove("shake"); void box.offsetWidth; box.classList.add("shake"); toast("اول نتیجهٔ تماس را انتخاب کنید.", "sparkle"); return; }
    $("drawer").classList.add("saved"); setTimeout(() => { closeDrawer(); toast("نتیجه ثبت شد و قدم بعد به «امروز من» آمد."); }, reduce ? 0 : 900);
  };
  document.querySelector("[data-new-lead]").onclick = () => openDrawer({ name: "لید تازه", service: "خدمت را انتخاب کنید", source: "منبع", st: "new" });

  // ── جست‌وجوی سریع (⌘K) ──
  const items = [
    ...leads.map(l => ({ t: l.name, s: `${l.service} · ${status[l.st][0]}`, icon: "user", go: "patient" })),
    { t: "امروز من", s: "صفحه", icon: "home", go: "today" }, { t: "لیدها", s: "صفحه", icon: "phone", go: "leads" },
    { t: "لید تازه", s: "کار", icon: "userplus", go: "new" }, { t: "نوبت‌های امروز", s: "صفحه", icon: "calendar", go: "today" },
  ];
  let pSel = 0, pRows = [];
  function renderPalette() {
    const q = $("p-input").value.trim(); pRows = items.filter(x => !q || x.t.includes(q) || x.s.includes(q)).slice(0, 8);
    const ul = $("p-list"); ul.replaceChildren();
    if (!pRows.length) { ul.append(h("li", "p-empty", "چیزی پیدا نشد؛ نام یا شمارهٔ دیگری امتحان کنید.")); return; }
    pRows.forEach((x, i) => { const li = h("li", i === pSel ? "sel" : ""); li.setAttribute("role", "option"); const tile = h("span", "ptile"); tile.append(ico(x.icon)); const d = h("div"); d.append(h("b", "", x.t), h("span", "", x.s)); li.append(tile, d); li.onmouseenter = () => { pSel = i; for (const n of ul.children) n.classList.toggle("sel", n === li); }; li.onclick = () => pick(x); ul.append(li); });
  }
  function pick(x) { closePalette(); if (x.go === "new") document.querySelector("[data-new-lead]").click(); else location.hash = x.go; }
  function openPalette() { $("palette").hidden = false; $("p-input").value = ""; pSel = 0; renderPalette(); requestAnimationFrame(() => document.body.classList.add("palette-open")); setTimeout(() => $("p-input").focus(), 30); }
  function closePalette() { document.body.classList.remove("palette-open"); setTimeout(() => { $("palette").hidden = true; }, reduce ? 0 : 200); }
  document.querySelector(".search").addEventListener("click", e => { e.preventDefault(); openPalette(); });
  $("palette").addEventListener("click", e => { if (e.target.id === "palette") closePalette(); });
  $("p-input").addEventListener("input", () => { pSel = 0; renderPalette(); });
  $("p-input").addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); pSel = (pSel + (e.key === "ArrowDown" ? 1 : -1) + pRows.length) % pRows.length; renderPalette(); }
    if (e.key === "Enter" && pRows[pSel]) pick(pRows[pSel]);
  });
  document.addEventListener("keydown", e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openPalette(); }
    if (e.key === "Escape") { if (!$("palette").hidden) closePalette(); else if (!$("drawer").hidden) closeDrawer(); }
  });

  // ── پروندهٔ بیمار ──
  const steps = [["لید", "۱۸ آذر", "sparkle"], ["تماس و مشاوره", "۱۹ آذر", "phone"], ["نوبت مطب", "۲۰ آذر", "calendar"], ["ویزیت پزشک", "۲۵ آذر", "stethoscope"], ["هماهنگی عمل", "", "clipboard"], ["عمل", "", "target"], ["پیگیری بعد عمل", "", "message"]];
  steps.forEach(([t, d, icon], i) => { const li = h("li", i < 3 ? "done" : i === 3 ? "now" : ""); li.style.setProperty("--i", i); const dotEl = h("i"); dotEl.append(ico(i < 3 ? "check" : icon)); li.append(dotEl, h("b", "", t), h("span", "", d || "—")); $("journey").append(li); });
  const facts = [["خدمت", "جراحی اسلیو", "stethoscope"], ["قد و وزن", "۱۶۵ · ۱۰۴ کیلو", "chart"], ["بیمه", "تأمین اجتماعی", "file"], ["معرف", "اینستاگرام کلینیک", "sparkle"], ["پروندهٔ پذیرش", "۱۴۰۵-۲۳۱۸", "clipboard"]];
  for (const [k, v, icon] of facts) { const d = h("div"), dt = h("dt"); dt.append(ico(icon), h("span", "", k)); d.append(dt, h("dd", "", v)); $("facts").append(d); }
  const history = [
    ["۲۰ آذر · ۱۲:۱۰", "کال‌سنتر", "سلمانی", "نوبت ویزیت جراح برای ۲۵ آذر ثبت شد.", "blue", "calendar"],
    ["۱۹ آذر · ۱۸:۴۰", "مشاورهٔ مالی", "محسنی‌پور", "روش پرداخت اقساطی توضیح داده شد؛ ودیعه پرداخت شد.", "green", "wallet"],
    ["۱۹ آذر · ۱۱:۰۵", "کال‌سنتر", "سلمانی", "تماس اول؛ قد و وزن و سابقهٔ دیابت ثبت شد.", "blue", "phone"],
    ["۱۸ آذر · ۲۲:۳۰", "اینستاگرام", "ستایش", "لید از دایرکت ثبت شد.", "violet", "sparkle"],
  ];
  const tabs = [["history", "خط زمان", "clock"], ["medical", "پزشکی", "stethoscope"], ["finance", "مالی", "wallet"], ["docs", "مدارک", "file"]];
  let tab = "history"; const pInd = h("span", "seg-ind");
  function renderTab() {
    const t = $("p-tabs"); t.replaceChildren(pInd); let on;
    for (const [k, label, icon] of tabs) { const b = h("button", k === tab ? "on" : ""); b.type = "button"; b.append(ico(icon), h("span", "", label)); b.onclick = () => { tab = k; renderTab(); }; t.append(b); if (k === tab) on = b; }
    requestAnimationFrame(() => slide(t, pInd, on));
    const body = $("p-body"); body.replaceChildren(); body.classList.remove("fade"); void body.offsetWidth; body.classList.add("fade");
    if (tab === "history") {
      const add = h("form", "composer"); const inp = h("input"); inp.placeholder = "یادداشت تازه برای همهٔ بخش‌ها…"; inp.maxLength = 300; const b = h("button", "btn"); b.type = "submit"; b.append(ico("note"), h("span", "", "ثبت یادداشت")); add.append(inp, b);
      add.onsubmit = e => { e.preventDefault(); if (!inp.value.trim()) { inp.focus(); return; } history.unshift(["همین الان", "یادداشت", "مهدی نوربخش", inp.value.trim(), "violet", "note"]); renderTab(); toast("یادداشت برای همهٔ بخش‌ها ثبت شد.", "note"); };
      body.append(add);
      const ol = h("ol", "history");
      history.forEach(([when, unit, who, text, c, icon], i) => { const li = h("li", "in"); li.style.setProperty("--i", i); const head = h("div", "h-head"); head.append(h("span", `pill ${c}`, unit), h("b", "", who), h("time", "", when)); const dotEl = h("i", `h-dot ${c}`); dotEl.append(ico(icon)); li.append(dotEl, head, h("p", "", text)); ol.append(li); });
      body.append(ol);
    } else { const e = h("div", "empty"); const art = h("span", "empty-art"); art.append(ico(tabs.find(x => x[0] === tab)[2])); e.append(art, h("p", "", tab === "docs" ? "مدرکی بارگذاری نشده. لینک بارگذاری را برای بیمار بفرستید." : "این بخش در نمونه خالی است؛ در طراحی نهایی همین قالب پر می‌شود.")); if (tab === "docs") { const b = h("button", "btn primary"); b.type = "button"; b.append(ico("message"), h("span", "", "فرستادن لینک بارگذاری")); b.onclick = () => toast("لینک بارگذاری مدارک پیامک شد.", "message"); e.append(b); } body.append(e); }
  }

  // ── جابه‌جایی صفحه‌ها با حرکت ورود ──
  const navInd = document.querySelector(".nav-ind");
  function route() {
    const key = (location.hash || "#today").slice(1), known = ["today", "leads", "patient"].includes(key), target = known ? key : "other";
    for (const s of document.querySelectorAll(".screen")) { const show = s.dataset.screen === target; s.hidden = !show; s.classList.remove("enter"); if (show) { void s.offsetWidth; s.classList.add("enter"); } }
    let on; for (const a of document.querySelectorAll("[data-nav]")) { const yes = a.dataset.nav === key; a.classList.toggle("on", yes); if (yes && a.closest(".nav")) on = a; }
    navInd.style.opacity = on ? 1 : 0; if (on) slide(document.querySelector(".nav"), navInd, on);
    if (target === "today") { renderTasks(); progress(); for (const c of document.querySelectorAll(".stat")) { c._num.dataset.v = 0; countTo(c._num, c._n, 900); } }
    if (target === "leads") renderLeads();
    if (target === "patient") renderTab();
    window.scrollTo({ top: 0 });
  }
  addEventListener("hashchange", route); addEventListener("resize", () => { const on = document.querySelector(".nav a.on"); if (on) slide(document.querySelector(".nav"), navInd, on); });
  route();
})();
