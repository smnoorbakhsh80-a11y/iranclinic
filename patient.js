"use strict";
// پنل بیمار: فقط دادهٔ خود بیمار و فقط از /api/patient/*؛ هیچ کد یا دادهٔ کارکنان این‌جا بارگذاری نمی‌شود.
(() => {
  const $ = id => document.getElementById(id);
  const fa = v => String(v).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);
  const en = v => String(v || "").replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
  const dayFmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
  const stampFmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const dayLabel = iso => dayFmt.format(new Date(`${iso}T12:00:00Z`));
  const statusNames = { new: "در انتظار پذیرش", done: "انجام شد", rejected: "انجام نشد" };
  const li = (text, sub, cls) => { const x = document.createElement("li"); if (cls) x.className = cls; const s = document.createElement("span"); s.textContent = text; x.append(s); if (sub) { const m = document.createElement("small"); m.textContent = sub; x.append(m); } return x; };
  const empty = (ul, text) => { if (!ul.children.length) ul.append(li(text, "", "pp-empty")); };
  const say = (id, text, bad) => { const m = $(id); m.textContent = text; m.classList.toggle("pp-bad", !!bad); };
  let idle;

  async function api(path, body) {
    const r = await fetch(path, body === undefined ? { credentials: "same-origin", cache: "no-store" } : { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && !["/api/patient/login", "/api/patient/verify"].includes(path)) { show(null); throw Error("زمان ورود تمام شده؛ دوباره وارد شوید."); }
    if (!r.ok) throw Error(j.error || "ارتباط برقرار نشد؛ دوباره امتحان کنید.");
    return j;
  }

  function show(me) {
    $("pp-login").hidden = !!me; $("pp-app").hidden = !me; $("pp-logout").hidden = !me;
    if (!me) { $("pp-nid").value = ""; otpMode(false); return; }
    $("pp-hello").textContent = me.name ? `${me.name} عزیز، خوش آمدید` : "خوش آمدید";
    const appts = $("pp-appts"); appts.replaceChildren();
    for (const a of me.appointments || []) {
      const date = [dayLabel(a.date), a.time && `ساعت ${fa(a.time)}`].filter(Boolean).join(" · ");
      const title = [a.service, a.department].filter((value, index, items) => value && items.indexOf(value) === index).join(" · ");
      appts.append(li(title || "نوبت کلینیک", date, "pp-appointment"));
    }
    for (const b of me.bookings || []) {
      const row = li(`${me.services?.[b.service] || "نوبت"}${b.place ? ` · ${b.place}` : ""}`, `${dayLabel(b.day)} · ساعت ${fa(b.time)}`, "pp-appointment pp-booking");
      if (b.canCancel) { const x = document.createElement("button"); x.type = "button"; x.className = "pp-link pp-cancel"; x.textContent = "لغو یا جابه‌جایی";
        x.addEventListener("click", async () => { if (!confirm("این نوبت لغو شود؟ برای جابه‌جایی، بعد از لغو زمان تازه را انتخاب کنید.")) return; x.disabled = true;
          try { await api("/api/patient/cancel", { id: b.id }); await refresh(); location.hash = "#book"; } catch (err) { alert(err.message); x.disabled = false; } }); row.append(x); }
      else { const n = document.createElement("small"); n.className = "pp-muted pp-small"; n.textContent = "برای لغو با پذیرش تماس بگیرید (کمتر از ۲۴ ساعت مانده)."; row.append(n); }
      appts.append(row);
    }
    empty(appts, "نوبت ثبت‌شده‌ای ندارید.");
    if (!me.postop) for (const v of me.visits || []) appts.append(li(v.label, `زمان پیشنهادی: ${v.window} · برای نوبت با پشتیبان هماهنگ کنید`, "pp-appointment pp-visit"));
    postopUi(me); journeyUi(me); careUi(me);
    docsUi(me);
    const club = $("pp-club"); club.replaceChildren();
    if (me.club) {
      const g = document.createElement("dl"); g.className = "pp-club";
      for (const [k, v] of [["امتیاز", Number(me.club.points || 0).toLocaleString("fa-IR")], ["سطح", me.club.tier || "هنوز سطحی ندارید"], ["کد معرف", me.club.code]]) { const w = document.createElement("div"), dt2 = document.createElement("dt"), dd = document.createElement("dd"); dt2.textContent = k; dd.textContent = v; w.append(dt2, dd); g.append(w); }
      club.append(g);
      const p = document.createElement("p"); p.className = "pp-muted pp-small"; p.textContent = "با معرفی دوستانتان با همین کد، امتیاز می‌گیرید."; club.append(p);
    } else { const p = document.createElement("p"); p.className = "pp-muted"; p.textContent = "هنوز عضو باشگاه نیستید؛ پس از اولین خدمت عضو می‌شوید."; club.append(p); }
    const reqs = $("pp-reqs"); reqs.replaceChildren();
    for (const r of me.requests || []) {
      const what = r.kind === "message" ? `پیام · ${me.messageTopics?.[r.topic] || ""}` : r.kind === "booking" ? `نوبت ${me.services?.[r.service] || ""}${r.time && r.day ? ` · ${dayLabel(r.day)} ساعت ${fa(r.time)}` : ""}` : `مدرک ${me.docTypes?.[r.docType] || ""}`;
      reqs.append(li(`${what} · ${r.kind === "booking" && r.time && r.status === "new" ? "در حال ثبت" : (r.kind === "message" ? { new: "در انتظار پاسخ", done: "پاسخ داده شد", rejected: "بسته شد" } : statusNames)[r.status] || ""}`, [stampFmt.format(new Date(r.created * 1000)), r.reply].filter(Boolean).join(" · ")));
    }
    empty(reqs, "درخواستی ثبت نکرده‌اید.");
    slotsUi(me);
    tab();
    clearTimeout(idle); idle = setTimeout(logout, 25 * 60 * 1000); // پیش از پایان نشست سرور، خودکار خارج می‌شود
  }

  // ویزیت‌های بعد از عمل (فاز C): بازهٔ دقیق، وضعیت، روزشمار و نوبت داخل همان بازه
  const tehranToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(new Date());
  const between = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
  const shortDay = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "UTC", day: "numeric", month: "long" });
  const short = iso => shortDay.format(new Date(`${iso}T12:00:00Z`));
  function openWindow(me) { const t = tehranToday(); return (me?.postop?.steps || []).find(x => !x.done && x.from <= t && t <= x.to) || null; }
  function postopUi(me) {
    const box = $("pp-postop"), p = me.postop, steps = p?.steps || [];
    box.hidden = !p || !steps.length; if (box.hidden) return;
    const t = tehranToday(), day = between(p.since, t);
    $("pp-postop-day").textContent = day >= 0 ? `روز ${fa(day)} بعد از عمل` : "";
    const ol = $("pp-postop-steps"); ol.replaceChildren();
    const slotDays = new Set((me.slots || []).filter(x => x.service === "postop").map(x => x.day));
    for (const x of steps) {
      const state = x.done ? "done" : t < x.from ? "later" : t <= x.to ? "now" : "late";
      const li = document.createElement("li"); li.className = `pp-step-${state}`;
      const h = document.createElement("span"); h.className = "pp-step-label"; h.textContent = x.label;
      const w = document.createElement("small"); w.textContent = `${short(x.from)} تا ${short(x.to)}`;
      const tag = document.createElement("small"); tag.className = `pp-tag pp-tag-${state}`;
      tag.textContent = { done: "انجام شد", now: `وقت این ویزیت است · ${fa(between(t, x.to))} روز تا پایان بازه`, later: `${fa(between(t, x.from))} روز تا شروع بازه`, late: "بازه گذشت؛ با پشتیبانی تماس بگیرید" }[state];
      li.append(h, w, tag);
      if (state === "now") {
        const has = [...slotDays].some(d => x.from <= d && d <= x.to);
        if (has) { const b = document.createElement("a"); b.className = "pp-primary pp-step-go"; b.href = "#book"; b.textContent = "گرفتن نوبت در همین بازه";
          b.addEventListener("click", () => { pick.service = "postop"; pick.day = ""; pick.time = ""; slotsUi(); }); li.append(b); }
        else { const n = document.createElement("small"); n.className = "pp-muted"; n.textContent = "ساعت خالی برای این بازه منتشر نشده؛ پشتیبانی برای تعیین زمان تماس می‌گیرد یا خودتان تماس بگیرید."; li.append(n); }
      }
      ol.append(li);
    }
    const call = $("pp-support-call"), tel = String(me.supportPhone || ""); call.hidden = !tel; if (tel) call.href = `tel:${tel}`;
  }

  // آمپول، زیبایی و نظرسنجی‌ها (بدون هیچ مبلغ یا موضوع مالی)
  function careUi(me) {
    const t = tehranToday(), a = me.ampoule, ab = $("pp-ampoule"); ab.hidden = !a;
    if (a) {
      const left = a.next ? between(t, a.next) : null;
      $("pp-ampoule-next").textContent = a.next ? `تزریق بعدی: ${dayLabel(a.next)}${left > 0 ? ` · ${fa(left)} روز دیگر` : left === 0 ? " · امروز" : ` · ${fa(-left)} روز گذشته؛ نوبت بگیرید`}` : "تاریخ تزریق بعدی هنوز تعیین نشده است.";
      $("pp-ampoule-plan").textContent = [a.medicine, a.dose ? `دوز ${fa(a.dose)} ${a.unit || ""}`.trim() : "", a.every ? `هر ${fa(a.every)} روز` : ""].filter(Boolean).join(" · ");
      const ul = $("pp-ampoule-doses"); ul.replaceChildren();
      for (const d of (a.doses || []).slice().reverse()) ul.append(li(`${dayLabel(d.date)}`, `دوز ${fa(d.dose)} ${d.unit || ""}`));
      empty(ul, "هنوز تزریقی ثبت نشده است.");
      $("pp-ampoule-book").onclick = () => { pick.service = "ampoule"; pick.day = ""; pick.time = ""; slotsUi(); };
    }
    // پیشنهاد زیبایی ماه ۹ تا ۱۲ بعد از عمل: زمان مناسب فرم‌دهی پوست و بدن؛ بدون قیمت و تخفیف
    const since = me.postop?.since, months = since ? between(since, t) / 30.4 : -1, offer = months >= 9 && months < 12.5;
    const bz = $("pp-beauty"); bz.hidden = !me.beauty && !offer;
    if (!bz.hidden) {
      const o = $("pp-beauty-offer"); o.hidden = !offer; o.textContent = "حالا که وزنتان به ثبات نزدیک شده، زمان خوبی برای مشاورهٔ فرم‌دهی پوست و بدن است.";
      const ul = $("pp-beauty-done"); ul.replaceChildren();
      for (const x of (me.beauty?.done || []).slice().reverse()) ul.append(li(x.items.join("، "), dayLabel(x.date)));
      if (!ul.children.length) ul.hidden = true; else ul.hidden = false;
      $("pp-beauty-book").onclick = () => { pick.service = "beauty"; pick.day = ""; pick.time = ""; slotsUi(); };
    }
    const sv = $("pp-surveys"), list = me.surveys || []; sv.hidden = !list.length;
    const ul = $("pp-survey-links"); ul.replaceChildren();
    for (const x of list) { const item = document.createElement("li"), a2 = document.createElement("a"); a2.href = x.url; a2.target = "_blank"; a2.rel = "noopener noreferrer"; a2.className = "pp-link"; a2.textContent = `نظرسنجی ${x.label}`; item.append(a2); ul.append(item); }
  }

  // مسیر من (فاز C): وزن، چک‌لیست روزانه، زنجیره، نشان‌ها، مرحلهٔ غذایی، علائم هشدار و پیام به پشتیبانی
  const SVG = "http://www.w3.org/2000/svg";
  const svg = (tag, attrs) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  const kg = v => fa(String(Math.round(v * 10) / 10).replace(".", "٫"));
  const DIET = [[1, 14, "مرحلهٔ مایعات", "مایعات صاف و بدون قند، جرعه‌جرعه و در طول روز."], [15, 28, "مرحلهٔ پوره", "غذای پوره‌شده و نوشیدنی پرپروتئین، در حجم کم."],
    [29, 42, "مرحلهٔ نرم", "غذای نرم و خوب‌پخته، لقمهٔ کوچک و جویدن کامل."], [43, null, "مرحلهٔ معمولی", "غذای معمولی در حجم کم؛ اول پروتئین، نوشیدن جدا از غذا."]];
  let journeyData = null;
  function journeyUi(me) {
    const j = me.journey || { days: [], streak: 0, habits: {}, today: tehranToday() }; journeyData = j;
    $("pp-streak").textContent = j.streak ? `${fa(j.streak)} روز پیاپی` : "زنجیره از امروز شروع می‌شود";
    const todayRec = j.days.find(x => x.day === j.today) || { habits: [] };
    if (todayRec.weight && document.activeElement !== $("pp-weight")) $("pp-weight").value = kg(todayRec.weight);
    const hb = $("pp-habits"); hb.replaceChildren();
    for (const [k, v] of Object.entries(j.habits || {})) {
      const on = todayRec.habits.includes(k), b = document.createElement("button"); b.type = "button"; b.className = "pp-chip pp-habit"; b.setAttribute("aria-pressed", String(on)); b.textContent = v;
      b.addEventListener("click", async () => { const next = on ? todayRec.habits.filter(x => x !== k) : [...todayRec.habits, k]; b.disabled = true;
        try { await api("/api/patient/journey", { habits: next }); await refresh(); } catch (err) { say("pp-weight-msg", err.message, true); b.disabled = false; } });
      hb.append(b);
    }
    // نمودار وزن
    const pts = j.days.filter(x => x.weight).slice(-90), chart = $("pp-chart"); chart.replaceChildren();
    if (!pts.length) $("pp-weight-sum").textContent = "هنوز وزنی ثبت نکرده‌اید. با ثبت وزن، روندتان این‌جا دیده می‌شود.";
    else {
      const first = pts[0].weight, last = pts.at(-1).weight, diff = first - last;
      $("pp-weight-sum").textContent = `شروع ${kg(first)} · حالا ${kg(last)} کیلو${pts.length > 1 ? ` · ${diff > 0 ? `${kg(diff)} کیلو کمتر` : diff < 0 ? `${kg(-diff)} کیلو بیشتر` : "بدون تغییر"}` : ""}`;
      if (pts.length > 1) {
        const W = 320, H = 140, P = 14, lo = Math.min(...pts.map(x => x.weight)) - 1, hi = Math.max(...pts.map(x => x.weight)) + 1;
        const t0 = Date.parse(pts[0].day), span = Math.max(1, Date.parse(pts.at(-1).day) - t0);
        // راست‌به‌چپ: روز اول سمت راست، امروز سمت چپ
        const xy = x => [W - P - (Date.parse(x.day) - t0) / span * (W - 2 * P), P + (hi - x.weight) / (hi - lo) * (H - 2 * P)];
        const g = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `روند وزن از ${kg(first)} تا ${kg(last)} کیلو` });
        for (const y of [P, H - P]) g.append(svg("line", { x1: P, x2: W - P, y1: y, y2: y, class: "pp-grid" }));
        g.append(svg("polyline", { points: pts.map(x => xy(x).join(",")).join(" "), class: "pp-line" }));
        for (const x of pts.slice(-30)) { const [cx, cy] = xy(x); g.append(svg("circle", { cx, cy, r: 3, class: "pp-dot" })); }
        chart.append(g);
      }
    }
    // نشان‌ها
    const lost = pts.length > 1 ? pts[0].weight - pts.at(-1).weight : 0, logged = j.days.length, best = Math.max(j.streak, 0);
    const badges = [["اولین ثبت", logged >= 1], ["هفت روز پیاپی", best >= 7], ["یک ماه پیاپی", best >= 30], ["۳۰ روز ثبت", logged >= 30], ["۵ کیلو کمتر", lost >= 5], ["۱۰ کیلو کمتر", lost >= 10], ["۲۰ کیلو کمتر", lost >= 20]];
    const bl = $("pp-badges"); bl.replaceChildren();
    for (const [name, got] of badges) { const li = document.createElement("li"); li.className = got ? "pp-badge pp-badge-on" : "pp-badge"; li.textContent = name; if (!got) li.setAttribute("aria-label", `${name} (هنوز نگرفته‌اید)`); bl.append(li); }
    // مرحلهٔ غذایی بعد از عمل
    const since = me.postop?.since, day = since ? between(since, tehranToday()) : -1;
    $("pp-diet").hidden = !(day >= 0 && day <= 120);
    const dl = $("pp-diet-steps"); dl.replaceChildren();
    if (day >= 0) for (const [a, b, name, text] of DIET) {
      const state = day < a ? "later" : b === null || day <= b ? "now" : "done", li = document.createElement("li"); li.className = `pp-diet-${state}`;
      const h = document.createElement("span"); h.className = "pp-step-label"; h.textContent = `${name} · ${b ? `روز ${fa(a)} تا ${fa(b)}` : `از روز ${fa(a)}`}`;
      const p = document.createElement("small"); p.textContent = state === "now" ? `الان در این مرحله‌اید. ${text}` : text; li.append(h, p); dl.append(li);
    }
    const tel = String(me.supportPhone || me.clinicPhone || ""), u = $("pp-urgent"); u.hidden = !tel; if (tel) u.href = `tel:${tel}`;
    const ts = $("pp-msg-topic"); if (!ts.options.length) for (const [k, v] of Object.entries(me.messageTopics || {})) ts.append(new Option(v, k));
  }
  $("pp-weight-form").addEventListener("submit", async e => {
    e.preventDefault(); const v = en($("pp-weight").value).replace("٫", ".").replace("/", ".").trim();
    if (!/^\d{2,3}(\.\d)?$/.test(v)) return say("pp-weight-msg", "وزن را به کیلوگرم بنویسید؛ مثلاً ۹۸٫۵", true);
    try { await api("/api/patient/journey", { weight: v }); say("pp-weight-msg", "وزن امروز ثبت شد."); await refresh(); } catch (err) { say("pp-weight-msg", err.message, true); }
  });
  $("pp-msg-form").addEventListener("submit", async e => {
    e.preventDefault(); const text = $("pp-msg-text").value.trim(); if (text.length < 3) return say("pp-msg-msg", "پیام را بنویسید.", true);
    const btn = e.submitter; if (btn) btn.disabled = true;
    try { await api("/api/patient/message", { topic: $("pp-msg-topic").value, text }); $("pp-msg-text").value = ""; say("pp-msg-msg", "پیام رسید. پاسخ را در «درخواست‌های من» می‌بینید."); await refresh(); }
    catch (err) { say("pp-msg-msg", err.message, true); } finally { if (btn) btn.disabled = false; }
  });

  // منوی پنل بیمار: خانه، گرفتن نوبت، مدارک، باشگاه (نشانی # همان بخش)
  const TABS = ["home", "book", "journey", "docs", "club"];
  function tab() {
    const t = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "home";
    for (const p of document.querySelectorAll(".pp-page")) p.hidden = p.dataset.page !== t;
    for (const a of document.querySelectorAll(".pp-nav a")) { if (a.dataset.tab === t) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
  }
  addEventListener("hashchange", () => { tab(); scrollTo({ top: 0 }); });

  // گرفتن نوبت از ساعت‌های خالی‌ای که کلینیک تعریف کرده
  const pick = { service: "", day: "", time: "" };
  const chip = (text, sub, on, go) => { const b = document.createElement("button"); b.type = "button"; b.className = "pp-chip"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(on)); const t = document.createElement("span"); t.textContent = text; b.append(t); if (sub) { const m = document.createElement("small"); m.textContent = sub; b.append(m); } b.addEventListener("click", go); return b; };
  let lastMe = null;
  function slotsUi(me) {
    lastMe = me || lastMe; if (!lastMe) return;
    const slots = lastMe.slots || [], services = lastMe.services || {}, has = k => slots.some(x => x.service === k);
    const sc = $("pp-svc-chips"); sc.replaceChildren();
    const win = openWindow(lastMe);
    for (const [k, v] of Object.entries(services)) { if (k === "postop" && !win) continue; sc.append(chip(v, has(k) ? "زمان خالی دارد" : "تماس با پذیرش", pick.service === k, () => { pick.service = k; pick.day = ""; pick.time = ""; say("pp-slot-msg", ""); slotsUi(); })); }
    const mine = slots.filter(x => x.service === pick.service && (pick.service !== "postop" || (win && win.from <= x.day && x.day <= win.to))), days = [...new Set(mine.map(x => x.day))].sort();
    // ساعت خالی نیست: فرم درخواست حذف شد (فاز C)؛ فقط تماس با پذیرش
    $("pp-noslot").hidden = !pick.service || days.length > 0;
    const call = $("pp-call"), tel = String(lastMe.clinicPhone || ""); call.hidden = !tel; if (tel) call.href = `tel:${tel}`;
    $("pp-day-step").hidden = !days.length;
    const dc = $("pp-day-chips"); dc.replaceChildren();
    for (const d of days.slice(0, 21)) { const n = mine.filter(x => x.day === d).length; dc.append(chip(dayLabel(d), `${fa(n)} ساعت خالی`, pick.day === d, () => { pick.day = d; pick.time = ""; slotsUi(); })); }
    const times = mine.filter(x => x.day === pick.day).sort((a, b) => a.time.localeCompare(b.time));
    $("pp-time-step").hidden = !pick.day || !times.length;
    const tc = $("pp-time-chips"); tc.replaceChildren();
    for (const x of times) tc.append(chip(fa(x.time), "", pick.time === x.time, () => { pick.time = x.time; slotsUi(); }));
    const ready = pick.service && pick.day && pick.time && times.some(x => x.time === pick.time);
    $("pp-confirm-step").hidden = !ready;
    if (ready) $("pp-pick-sum").textContent = `${services[pick.service]} · ${dayLabel(pick.day)} · ساعت ${fa(pick.time)}${times.find(x => x.time === pick.time)?.place ? ` · بخش ${times.find(x => x.time === pick.time).place}` : ""}`;
  }
  $("pp-slot-go").addEventListener("click", async e => {
    const btn = e.currentTarget; btn.disabled = true; say("pp-slot-msg", "");
    try { await api("/api/patient/book", { service: pick.service, day: pick.day, time: pick.time }); pick.day = ""; pick.time = ""; say("pp-slot-msg", "نوبت شما ثبت شد. تا ۲۴ ساعت پیش از نوبت می‌توانید آن را لغو یا جابه‌جا کنید."); await refresh(); }
    catch (err) { say("pp-slot-msg", err.message, true); await refresh(); }
    finally { btn.disabled = false; }
  });

  const refresh = () => api("/api/patient/me").then(show).catch(() => show(null));
  async function logout() { clearTimeout(idle); try { await api("/api/patient/logout", {}); } catch { /* نشست از قبل بسته است */ } show(null); }


  $("pp-login-form").addEventListener("submit", async e => {
    e.preventDefault();
    const phone = en($("pp-phone").value).replace(/\D/g, ""), nid = en($("pp-nid").value).replace(/\D/g, "");
    if (!/^(0?9\d{9}|989\d{9})$/.test(phone)) return say("pp-login-msg", "شماره موبایل را کامل بنویسید.", true);
    if (nid.length !== 10) return say("pp-login-msg", "کد ملی ۱۰ رقم است.", true);
    const btn = e.submitter; btn.disabled = true; say("pp-login-msg", "");
    try { const r = await api("/api/patient/login", { phone, nid }); if (r.otp) { challenge = r.challenge; otpMode(true); } else await refresh(); }
    catch (err) { say("pp-login-msg", err.message, true); }
    finally { btn.disabled = false; }
  });

  // دستگاه تازه: کد پیامکی؛ بعد از تأیید، این مرورگر ۳۰ روز مورد اعتماد است.
  let challenge = "";
  function otpMode(on) { $("pp-login-form").hidden = on; $("pp-otp-form").hidden = !on; $("pp-otp").value = ""; say("pp-otp-msg", ""); if (on) $("pp-otp").focus(); else challenge = ""; }
  $("pp-otp-back").addEventListener("click", () => otpMode(false));
  $("pp-otp-form").addEventListener("submit", async e => {
    e.preventDefault();
    const code = en($("pp-otp").value).replace(/\D/g, "");
    if (code.length !== 6) return say("pp-otp-msg", "کد ۶ رقم است.", true);
    const btn = e.submitter; btn.disabled = true; say("pp-otp-msg", "");
    try { await api("/api/patient/verify", { challenge, code }); await refresh(); }
    catch (err) { say("pp-otp-msg", err.message, true); if (/منقضی|دوباره وارد/.test(err.message)) setTimeout(() => otpMode(false), 1800); }
    finally { btn.disabled = false; }
  });


  // مدارک: همهٔ انواع در یک صفحه؛ هر ردیف وضعیت خودش را دارد و با انتخاب فایل همان‌جا ارسال می‌شود.
  const DOC_STATE = { "تأییدشده": "ok", "ردشده": "bad", "منتظر بررسی": "wait", "بدون پرونده": "wait" };
  function docsUi(me) {
    const list = $("pp-doclist"), busy = new Set([...list.querySelectorAll("li.busy")].map(x => x.dataset.type));
    list.replaceChildren();
    for (const [key, name] of Object.entries(me.docTypes || {})) {
      const sent = (me.docs || []).filter(d => d.type === name).at(-1);                                   // آخرین مدرک همین نوع که کارکنان دیده‌اند
      const queued = (me.requests || []).some(r => r.kind === "doc" && r.docType === key && r.status === "new"); // رسیده، هنوز وارد پروندهٔ کارکنان نشده
      const st = queued && !sent ? "wait" : sent ? DOC_STATE[sent.status] || "wait" : "none";
      const label = queued && !sent ? "ارسال شد؛ در صف بررسی" : sent ? (sent.status === "ردشده" ? "رد شد" + (sent.note ? ` · علت: ${sent.note}` : "") : sent.status === "تأییدشده" ? "تأیید شد" : "ارسال شد؛ در انتظار بررسی") : "هنوز ارسال نشده";
      const li = document.createElement("li"); li.className = `pp-doc pp-doc-${st}`; li.dataset.type = key;
      const head = document.createElement("div"), t = document.createElement("strong"), small = document.createElement("small");
      t.textContent = name; small.textContent = label; head.append(t, small);
      const pick = document.createElement("label"), input = document.createElement("input"), btn = document.createElement("span");
      pick.className = "pp-pick"; input.type = "file"; input.hidden = true; input.accept = "application/pdf,image/jpeg,image/png,image/webp";
      input.setAttribute("aria-label", `انتخاب فایل ${name}`); btn.textContent = st === "none" ? "انتخاب فایل" : st === "bad" ? "ارسال دوباره" : "ارسال فایل دیگر";
      pick.append(btn, input);
      input.addEventListener("change", () => uploadDoc(key, name, input, li, small));
      li.append(head, pick); if (busy.has(key)) li.classList.add("busy");
      list.append(li);
    }
  }
  async function uploadDoc(key, name, input, li, small) {
    const file = input.files[0]; if (!file) return;
    li.classList.add("busy"); input.disabled = true; small.textContent = "در حال ارسال…"; say("pp-upload-msg", "");
    try {
      const ready = await ppCompress(file);
      if (ready.size > 10 * 1024 * 1024) throw Error("حجم فایل بیشتر از ۱۰ مگابایت است.");
      await api("/api/patient/upload", { docType: key, mime: ready.type, fileName: ready.name, contentBase64: ready.b64 });
      say("pp-upload-msg", `«${name}» رسید و در صف بررسی است.`);
    } catch (err) { say("pp-upload-msg", `«${name}»: ${err.message}`, true); }
    finally { li.classList.remove("busy"); await refresh(); }
  }

  $("pp-logout").addEventListener("click", logout);
  refresh();
})();

// عکس پیش از ارسال در همین مرورگر به JPEG (ضلع بلند حداکثر ۲۴۰۰ پیکسل، کیفیت ۰٫۸۵) تبدیل می‌شود تا هر مرورگری نمایشش دهد و حجم کم شود؛ PDF دست نمی‌خورد.
const PP_MAX_SIDE = 2400, PP_QUALITY = 0.85;
function ppReadDataURL(blob) { return new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(Error("فایل خوانده نشد.")); r.readAsDataURL(blob); }); }
async function ppCompress(file) {
  const plain = async () => ({ type: file.type, name: file.name, size: file.size, b64: (await ppReadDataURL(file)).split(",")[1] || "" });
  if (!/^image\//.test(file.type) || file.type === "image/gif") return plain();
  try {
    let src;
    if (typeof createImageBitmap === "function") src = await createImageBitmap(file);
    else { src = new Image(); src.src = await ppReadDataURL(file); await src.decode(); }
    const w = src.width, h = src.height, k = Math.min(1, PP_MAX_SIDE / Math.max(w, h));
    const canvas = document.createElement("canvas"); canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
    canvas.getContext("2d").drawImage(src, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", PP_QUALITY), b64 = url.split(",")[1] || "";
    return { type: "image/jpeg", name: file.name.replace(/\.[^.]+$/, "") + ".jpg", size: Math.floor(b64.length * 3 / 4), b64 };
  } catch { return plain(); } // مرورگر عکس را باز نکرد (مثلاً HEIC در کروم): همان فایل می‌رود و سرور تبدیلش می‌کند.
}
