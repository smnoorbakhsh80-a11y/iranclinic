"use strict";
// ارجاع بین بخش‌ها: هر بخش بیمار (یا تماس‌گیرندهٔ تازه) را به بخش دیگر می‌سپارد؛ مثلاً تماس با پذیرش که با فروش کار دارد.
// بیمار موجود از جست‌وجو انتخاب می‌شود؛ تماس‌گیرندهٔ تازه با نام و موبایل ثبت و به پرونده‌ها اضافه می‌شود. بخش مقصد در «کارهای امروز من» می‌بیند.
const refUnits = () => Object.entries(units).filter(([k]) => !["services", "management"].includes(k));
const refMyUnit = () => staff.find(s => s.id === internal.me)?.unit || "";
const refState = { status: "open", to: "mine", open: null, mode: null, ...rangeFor("month"), preset: "month" };
const deptReferrals = () => (demo.state.deptReferrals ||= []);
function addDeptReferral({ from, to, personId, name, phone, reason, note, assignee }) {
  if (!units[from] || !units[to] || (from === to && !assignee) || (assignee && !staff.some(p => p.id === assignee && p.unit === to))) throw new Error("بخش مبدأ و مقصد را درست انتخاب کنید.");
  if (!reason) throw new Error("موضوع ارجاع را انتخاب کنید.");
  let pid = personId;
  if (!pid) { const ph = normalizeDigits(phone || "").replace(/\D/g, "").replace(/^98/, "0"), hit = demo.people.find(p => normalizeDigits(String(p.phone || "")).replace(/\D/g, "").endsWith(ph.slice(-10))); pid = hit?.id || demo.registerPerson({ name, phone: ph }).id; }
  const r = { id: `dref-${globalThis.clinicId ? globalThis.clinicId(() => deptReferrals().length + 1) : deptReferrals().length + 1}`, from, to, ...(assignee ? {assignee} : {}), personId: pid, reason, note: String(note || "").trim().slice(0, 300), status: "open", at: new Date().toISOString(), by: typeof staffName === "function" ? staffName(internal.me) : "" };
  deptReferrals().push(r); demo.state.cases.filter(c => c.personId === pid).at(-1)?.history.push({ at: r.at, text: `ارجاع از ${units[from]} به ${units[to]}: ${reason}${r.note ? ` · ${r.note}` : ""}` });
  return r;
}
function renderReferralsPage() {
  const root = byId("referrals-root"); if (!root) return; root.replaceChildren();
  if (refState.mode === "new") { root.append(action("بازگشت به فهرست", () => { refState.mode = null; renderReferralsPage(); }, "text-button cc-back"), referralForm()); return; }
  const cur = refState.open && deptReferrals().find(r => r.id === refState.open);
  const mine = refMyUnit(), list = deptReferrals().filter(r => (refState.status === "all" || r.status === refState.status) && (refState.to === "all" || (refState.to === "mine" ? (r.assignee ? r.assignee === internal.me : r.to === mine) : refState.to === "sent" ? r.from === mine : r.to === refState.to)) && inRange(r.at.slice(0, 10), refState)).sort((a, b) => b.at.localeCompare(a.at));
  const body = listShell(root, [dateRangeControl(refState, renderReferralsPage, "تاریخ ارجاع"),
    selectFilter("بخش", [["mine", "به بخش من"], ["sent", "ارسالی بخش من"], ["all", "همهٔ بخش‌ها"], ...refUnits()], refState.to, v => { refState.to = v; renderReferralsPage(); }),
    selectFilter("وضعیت", [["open", "باز"], ["done", "انجام‌شده"], ["all", "همه"]], refState.status, v => { refState.status = v; renderReferralsPage(); })], ["بیمار", "از", "به", "موضوع", "تاریخ", "وضعیت"]);
  for (const r of list) rowWith(body, person(r.personId), () => { refState.open = refState.open === r.id ? null : r.id; renderReferralsPage(); }, [units[r.from], r.assignee ? staffName(r.assignee) : units[r.to], r.reason, timestamp(r.at), el("span", r.status === "open" ? "باز" : "انجام شد", `tag ${r.status === "open" ? "cc-tag-due" : "success"}`)]);
  if (!list.length) emptyRow(body, "ارجاعی در این فیلتر نیست. برای ارجاع تازه «ارجاع جدید» را بزنید.", 6);
  // کادر هر بخش: ارجاع‌های باز همان بخش جدا دیده می‌شود؛ کلیک فهرست را به همان بخش محدود می‌کند.
  const strip = el("div", undefined, "ref-units"); strip.setAttribute("aria-label", "ارجاع‌های هر بخش");
  for (const [id, name] of refUnits()) { const all = deptReferrals().filter(r => r.to === id), open = all.filter(r => r.status === "open").length; if (!all.length && id !== mine) continue;
    const box = action("", () => { refState.to = refState.to === id ? "all" : id; refState.open = null; renderReferralsPage(); }, `booking-box${refState.to === id || (refState.to === "mine" && id === mine) ? " active" : ""}${open ? " has-open" : ""}`);
    box.append(el("span", name), el("strong", open.toLocaleString("fa-IR")), el("small", `ارجاع باز${all.length > open ? ` · ${faDigits(all.length - open)} انجام‌شده` : ""}`)); box.setAttribute("aria-pressed", String(refState.to === id)); strip.append(box); }
  if (strip.children.length) root.querySelector(".list-filters").before(strip);
  root.prepend(action("ارجاع جدید", () => { refState.mode = "new"; renderReferralsPage(); }, "refresh-button"));
  if (cur) { const rec = el("article", undefined, "panel cc-record bt-form"), p = demo.people.find(x => x.id === cur.personId);
    rec.append(recordHead(person(cur.personId), `${units[cur.from]} به ${units[cur.to]} · ${cur.reason} · ${timestamp(cur.at)}${cur.by ? ` · ثبت: ${cur.by}` : ""}`, el("span", cur.status === "open" ? "باز" : "انجام شد", `tag ${cur.status === "open" ? "cc-tag-due" : "success"}`)));
    if (p?.phone) rec.append(el("p", `موبایل: ${faDigits(p.phone)}`, "muted")); if (cur.note) rec.append(el("p", cur.note));
    const bar = el("div", undefined, "bt-actions cc-actions"), note = textInput("", 200); note.placeholder = "نتیجه (اختیاری)"; note.setAttribute("aria-label", "نتیجهٔ ارجاع");
    if (cur.status === "open") bar.append(note, action("انجام شد", () => { cur.status = "done"; cur.doneAt = new Date().toISOString(); cur.doneBy = staffName(internal.me); cur.result = note.value.trim(); renderReferralsPage(); if (typeof storeSoon === "function") storeSoon(); }));
    const c = demo.state.cases.filter(x => x.personId === cur.personId).at(-1); if (c) bar.append(action("پروندهٔ بیمار", () => openCase(c.id), "text-button"));
    if (cur.result) rec.append(el("p", `نتیجه: ${cur.result}`, "data-message"));
    rec.append(bar); root.append(rec); }
}
function referralForm() {
  const form = el("form", undefined, "panel cc-record bt-form"), g = section(form, "ارجاع به بخش دیگر", "بیمار موجود را جست‌وجو کنید، یا برای تماس‌گیرندهٔ تازه نام و موبایل بنویسید.");
  const from = el("select"), to = el("select"); options(from, refUnits().map(([id, name]) => ({ id, name })), refMyUnit() || "reception"); options(to, [{ id: "", name: "انتخاب کنید" }, ...refUnits().map(([id, name]) => ({ id, name }))], ""); field(g, "از بخش", from); field(g, "به بخش", to);
  const mode = el("select"); options(mode, [{ id: "existing", name: "بیمار موجود در سیستم" }, { id: "new", name: "تماس‌گیرندهٔ تازه" }], "existing"); field(g, "بیمار", mode);
  const q = textInput("", 60), pick = el("select"); q.placeholder = "نام یا موبایل"; q.setAttribute("aria-label", "جست‌وجوی بیمار"); options(pick, [{ id: "", name: "اول جست‌وجو کنید" }]);
  q.addEventListener("input", () => { const t = normalizeDigits(q.value).trim(); const hits = t.length < 2 ? [] : demo.people.filter(p => String(p.name || "").includes(t) || normalizeDigits(String(p.phone || "")).includes(t)).slice(0, 30); options(pick, hits.length ? hits.map(p => ({ id: p.id, name: `${p.name}${p.phone ? ` · ${faDigits(String(p.phone).slice(-4))}` : ""}` })) : [{ id: "", name: t.length < 2 ? "اول جست‌وجو کنید" : "پیدا نشد" }]); });
  const lq = field(g, "جست‌وجوی بیمار", q), lp = field(g, "انتخاب بیمار", pick);
  const nm = textInput("", 100), ph = textInput("", 15); ph.inputMode = "tel"; const ln = field(g, "نام و نام خانوادگی", nm), lph = field(g, "شمارهٔ موبایل", ph);
  const sync = () => { const n = mode.value === "new"; for (const l of [lq, lp]) l.closest(".bt-field").hidden = n; for (const l of [ln, lph]) l.closest(".bt-field").hidden = !n; }; mode.addEventListener("change", sync); sync();
  const reason = el("select"); options(reason, ["", "مشاورهٔ فروش / قیمت", "نوبت‌دهی", "پشتیبانی بعد عمل", "مالی و اقساط", "مدارک و آزمایش", "آمپول", "زیبایی", "تغذیه", "شکایت یا پیگیری", "سایر"]); field(g, "موضوع", reason);
  const note = el("textarea"); note.maxLength = 300; field(g, "توضیح", note, true);
  actionsBar(form, submitButton("ثبت ارجاع"));
  form.addEventListener("submit", e => { e.preventDefault(); guarded("referrals-status", () => { if (mode.value === "existing" && !pick.value) throw new Error("بیمار را انتخاب کنید."); addDeptReferral({ from: from.value, to: to.value, personId: mode.value === "existing" ? pick.value : "", name: nm.value, phone: ph.value, reason: reason.value, note: note.value }); refState.mode = null; refState.to = "sent"; renderReferralsPage(); message("referrals-status", "ارجاع ثبت شد و در کارهای بخش مقصد دیده می‌شود."); if (typeof storeSoon === "function") storeSoon(); }); });
  return form;
}
document.addEventListener("clinic:view", e => { if (e.detail === "referrals") renderReferralsPage(); });
