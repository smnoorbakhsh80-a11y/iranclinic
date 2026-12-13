"use strict";
// «تصمیم امروز» بالای نمای کلی مدیر (بند ۴ راهنمای دوئت): هر کارت یک عدد قابل اقدام و یک کلیک تا فهرست پشتش.
// فقط از دادهٔ همین پنل؛ جایی که داده وصل نیست، کارت همین را می‌گوید و عدد نمی‌سازد.
const decState = { open: "" };
const DEC_UNANSWERED_DAYS = 1; // «بی‌پاسخ بیش از ۲۴ ساعت»

function decisionCards() {
  const st = demo.state, today = todayISO, tomorrow = addDays(today, 1), week = addDays(today, 7), personOf = id => person(id);
  const cards = [];
  // ۱) لیدهای بی‌پاسخ بیش از ۲۴ ساعت (۳۰ روز اخیر)
  const unanswered = st.leads.filter(l => l.receivedDate && l.receivedDate <= addDays(today, -DEC_UNANSWERED_DAYS) && l.receivedDate >= addDays(today, -30) && !demo.hasLeadResult(l.id));
  cards.push({ id: "unanswered", title: "لید بی‌پاسخ بیش از ۲۴ ساعت", n: unanswered.length, sub: "دریافت‌شده در ۳۰ روز اخیر، هنوز بدون نتیجهٔ تماس",
    rows: unanswered.sort((a, b) => a.receivedDate.localeCompare(b.receivedDate)).map(l => ({ name: personOf(l.personId), detail: `${l.source} · ${l.owner || "بدون مسئول"} · از ${dayLabel(l.receivedDate)}`, open: () => openOperatorLead(l, "overview") })) });
  // ۲) نوبت‌های فردا با ریسک عدم حضور
  const srcRate = {}; for (const a of st.appointments.filter(a => a.date < today && a.date >= addDays(today, -90) && ["arrived", "no_show"].includes(a.status))) { const s = (srcRate[a.source] ||= { n: 0, came: 0 }); s.n++; if (a.status === "arrived") s.came++; }
  const risk = a => { const why = [];
    if (st.appointments.some(x => x.personId === a.personId && x.status === "no_show")) why.push("سابقهٔ عدم حضور");
    const r = srcRate[a.source]; if (r && r.n >= 5 && r.came / r.n < 0.5) why.push(`حضور منبع ${faDigits(Math.round(100 * r.came / r.n))}٪`);
    const l = st.leads.find(x => x.id === a.leadId); if (l?.receivedDate && (Date.parse(a.date) - Date.parse(l.receivedDate)) / 864e5 > 14) why.push("فاصلهٔ لید تا نوبت بیش از ۱۴ روز");
    return why; };
  const tom = st.appointments.filter(a => a.date === tomorrow && a.status === "booked").map(a => ({ a, why: risk(a) })), risky = tom.filter(x => x.why.length);
  cards.push({ id: "noshow", title: "نوبت فردا با ریسک عدم حضور", n: risky.length, sub: `از ${faDigits(tom.length)} نوبت فردا`,
    rows: risky.map(({ a, why }) => ({ name: personOf(a.personId), detail: `${a.time || ""} · ${appointmentServiceLabel?.(a) || demo.services[a.service]} · ${why.join("، ")}`, open: () => navigateToView("appointments") })) });
  // ۳) عمل‌های ۷ روز آینده با آمادگی ناقص
  const soon = st.surgeries.filter(s => s.status === "planned" && s.date >= today && s.date <= week).map(s => ({ s, open: (demo.mizitoChecklist(s.caseId) || []).filter(i => i.index !== undefined && !i.done).map(i => i.label) }));
  const notReady = soon.filter(x => x.open.length);
  cards.push({ id: "preop", title: "عمل ۷ روز آینده با آمادگی ناقص", n: notReady.length, sub: `از ${faDigits(soon.length)} عمل برنامه‌ریزی‌شده`,
    rows: notReady.map(({ s, open }) => { const c = st.cases.find(c => c.id === s.caseId); return { name: personOf(c?.personId), detail: `${dayLabel(s.date)} · ${s.type} · ${s.location} · ناقص: ${open.slice(0, 3).join("، ")}${open.length > 3 ? "…" : ""}`, open: () => { navigateToView("patientfiles"); selectedCaseId = s.caseId; renderCases(); } }; }) });
  // ۴) اقساط معوق و بدهی بیمار
  const F = typeof fin === "object" ? fin.data : null;
  if (F) {
    const late = (F.installments || []).filter(x => x.status !== "paid" && x.dueDate < today && (x.amount - (x.paid || 0)) > 0), sum = late.reduce((t, x) => t + x.amount - (x.paid || 0), 0);
    const partyName = id => (fin.parties || F.parties || []).find?.(p => p.id === id)?.name || "طرف حساب";
    cards.push({ id: "debt", title: "قسط معوق بیماران", n: late.length, sub: late.length ? `جمع مانده ${toman(sum)}` : "قسط سررسیدگذشته‌ای نیست", rows: late.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map(x => ({ name: partyName(x.partyId), detail: `سررسید ${dayLabel(x.dueDate)} · مانده ${toman(x.amount - (x.paid || 0))}`, open: () => navigateToView("fin-installments") })) });
  }
  // ۵) کمپین پرهزینه بدون نوبت (۶۰ روز اخیر)
  if (typeof ads === "object") {
    const camps = ads.data.list.filter(a => a.end >= addDays(today, -60) && a.costRial > 0).map(a => ({ a, p: ads.performance(a, st) })), bad = camps.filter(x => !x.p.booked);
    cards.push({ id: "ads", title: "کمپین با هزینه و بدون نوبت", n: bad.length, sub: camps.length ? `از ${faDigits(camps.length)} کمپین ۶۰ روز اخیر` : "هزینهٔ کمپینی ثبت نشده؛ از بخش بازاریابی، تبلیغات ثبت کنید", empty: !camps.length,
      rows: bad.map(({ a, p }) => ({ name: a.campaign, detail: `${a.source} · ${toman(a.costRial)} · ${faDigits(p.leads)} لید${p.leads ? ` · هر لید ${toman(p.cpl)}` : ""}`, open: () => navigateToView("adsmanual") })) });
  }
  // ۶) فاصله تا هدف ماه (فقط شاخص‌هایی که از پنل قابل شمارش‌اند)
  const month = sheetDate(today).slice(0, 7), inMonth = iso => iso && sheetDate(iso).slice(0, 7) === month;
  const actual = { "کلینیک|جمع عمل": st.surgeries.filter(s => s.status === "completed" && inMonth(s.actualDate || s.date)).length, "کال‌سنتر|تعداد لید": st.leads.filter(l => inMonth(l.receivedDate)).length, "کال‌سنتر|نوبت مطب": st.appointments.filter(a => inMonth(a.date) && a.status !== "cancelled").length, "کال‌سنتر|تعداد حضور در مطب": st.appointments.filter(a => inMonth(a.date) && a.status === "arrived").length };
  const tg = Object.keys(actual).map(k => { const [u, m] = k.split("|"); const t = demo.targetFor(month, u, m); return t ? { u, m, t, pace: targetPace(month, actual[k], t.value), done: actual[k] } : null; }).filter(Boolean), behind = tg.filter(x => x.pace && x.pace.gap < 0);
  cards.push({ id: "targets", title: "شاخص عقب از هدف ماه", n: behind.length, sub: tg.length ? `از ${faDigits(tg.length)} شاخص دارای هدف و قابل شمارش` : "هدفی برای این ماه ثبت نشده", empty: !tg.length,
    rows: behind.map(x => ({ name: `${x.u} · ${x.m}`, detail: `انجام ${faDigits(x.done)} از ${faDigits(x.t.value)} · سهم تا امروز ${faDigits(x.pace.share)} · پایان ماه ≈ ${faDigits(x.pace.forecast)}${x.t.status === "پیشنهادی" ? " · هدف پیشنهادی" : ""}`, open: () => navigateToView("targets") })), go: () => navigateToView("targets") });
  // ۷) درصد تماس دارای نتیجه به تفکیک کارشناس (لیدهای ۷ روز اخیر، تا دیروز)
  const recent = st.leads.filter(l => l.owner && l.receivedDate >= addDays(today, -7) && l.receivedDate < today), byOwner = {};
  for (const l of recent) { const o = (byOwner[l.owner] ||= { n: 0, ok: 0 }); o.n++; if (demo.hasLeadResult(l.id)) o.ok++; }
  const ops = Object.entries(byOwner).map(([o, v]) => ({ o, ...v, pct: Math.round(100 * v.ok / v.n) })).sort((a, b) => a.pct - b.pct), low = ops.filter(x => x.pct < 90);
  cards.push({ id: "results", title: "کارشناس با تماس بی‌نتیجه", n: low.length, sub: ops.length ? `هدف: ۹۰٪ لیدهای ۷ روز اخیر نتیجه داشته باشند` : "لیدی در ۷ روز اخیر نیست", empty: !ops.length,
    rows: ops.map(x => ({ name: x.o, detail: `${faDigits(x.pct)}٪ دارای نتیجه · ${faDigits(x.ok)} از ${faDigits(x.n)} لید`, open: () => navigateToView("leads") })) });
  return cards;
}

function renderDecisions(root) {
  byId("dec-today")?.remove();
  const isBoss = session.demo || !session.authorized ? (typeof myUnit !== "function" || myUnit() === "management") : session.user?.role === "manager";
  if (!isBoss || !root) return;
  const box = el("section", undefined, "dec-today"); box.id = "dec-today"; box.setAttribute("aria-labelledby", "dec-title");
  const h = el("div", undefined, "dec-head"); h.append(el("h2", "تصمیم امروز"), el("span", dayLabel(todayISO), "muted")); h.firstChild.id = "dec-title"; box.append(h);
  let cards; try { cards = decisionCards(); } catch (e) { box.append(el("p", `کارت‌ها ساخته نشد: ${e.message}`, "data-message warning")); root.prepend(box); return; }
  const grid = el("div", undefined, "dec-grid");
  for (const c of cards) {
    const b = el("button", undefined, `dec-card ${c.empty ? "is-empty" : c.n ? "is-alert" : "is-ok"}${decState.open === c.id ? " on" : ""}`); b.type = "button"; b.setAttribute("aria-expanded", String(decState.open === c.id)); b.setAttribute("aria-controls", "dec-list");
    b.append(el("span", c.title, "dec-t"), el("strong", c.empty ? "—" : faDigits(c.n), "dec-n"), el("span", c.sub, "dec-s"));
    b.addEventListener("click", () => { decState.open = decState.open === c.id ? "" : c.id; renderDecisions(root); });
    grid.append(b);
  }
  box.append(grid);
  const cur = cards.find(c => c.id === decState.open);
  if (cur) {
    const list = el("div", undefined, "lq-card dec-list"); list.id = "dec-list";
    if (!cur.rows.length) list.append(el("p", cur.empty ? cur.sub : "موردی نیست.", "p-empty"));
    else { const t = el("table", undefined, "bt-table tbl"), tb = el("tbody"), hr = el("tr"); hr.append(el("th", "مورد"), el("th", "جزئیات")); const th = el("thead"); th.append(hr); t.append(th);
      for (const r of cur.rows.slice(0, 50)) { const tr = el("tr"), n = el("td"); n.append(action(r.name || "—", r.open, "row-open")); tr.append(n, el("td", r.detail, "muted")); tr.tabIndex = 0; tr.addEventListener("keydown", e => { if (e.key === "Enter") r.open(); }); tb.append(tr); }
      t.append(tb); list.append(t); if (cur.rows.length > 50) list.append(el("p", `${faDigits(cur.rows.length - 50)} مورد دیگر در صفحهٔ مربوط.`, "muted")); }
    box.append(list);
  }
  root.prepend(box);
}
if (typeof renderOverviewV2 === "function") renderOverviewV2 = (orig => async function (...a) { await orig.apply(this, a); renderDecisions(byId("ov-root")); })(renderOverviewV2);
