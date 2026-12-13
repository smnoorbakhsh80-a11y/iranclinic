"use strict";
// صفحهٔ «هدف‌گذاری ماهانه» (بند ۲ راهنمای دوئت). منطق و اعتبارسنجی در مدل (setTarget، approveTarget، importTargets).
// نوشتن فقط مدیر (سرور هم با access.py رد می‌کند)؛ بقیه فقط شاخص‌های بخش خودشان را می‌بینند.
const targetsState = { month: "", unit: "all", editing: "", error: "", importNote: "" };
const TARGET_UNIT_OF = { callcenter: ["کال‌سنتر"], room: ["اتاق قوتی"], support: ["پشتیبانی"], beauty: ["زیبایی"], nutrition: ["آمپول"], finance: ["کلینیک"], marketing: ["کلینیک", "کال‌سنتر"] };
const targetsMonthNow = () => sheetDate(todayISO).slice(0, 7);
const targetsShift = (key, n) => { let [y, m] = key.split("/").map(Number); m += n; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return `${y}/${String(m).padStart(2, "0")}`; };
const targetsMonthName = key => { const [y, m] = key.split("/").map(Number); return `${["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"][m - 1]} ${faDigits(y)}`; };
function targetsIsManager() { return session.demo || !session.authorized ? (typeof myUnit !== "function" || myUnit() === "management") : session.user?.role === "manager"; }
function targetsVisibleUnits() { if (targetsIsManager()) return null; const u = typeof myUnit === "function" ? myUnit() : ""; return TARGET_UNIT_OF[u] || []; }
const targetFmt = (v, measure) => v == null ? "—" : measure === "ریال" ? `${Math.round(v / 10).toLocaleString("fa-IR")} تومان` : measure === "درصد" ? `${faDigits(v)}٪` : faDigits(v);
const targetTag = t => t ? el("span", t.status, `tag ${t.status === "تأییدشده" ? "cc-tag-booked" : "cc-tag-due"}`) : el("span", "ثبت نشده", "tag neutral");

// سهم هدف تا امروز بر پایهٔ روزهای کاری (بدون جمعه)؛ خروجی برای کارت‌های نمای کلی.
function targetPace(month, done, goal) {
  if (!goal) return null;
  const days = []; let d = todayISO; while (sheetDate(addDays(d, -1)).slice(0, 7) === month) d = addDays(d, -1);
  if (sheetDate(d).slice(0, 7) !== month) return null;
  for (let x = d; sheetDate(x).slice(0, 7) === month; x = addDays(x, 1)) days.push(x);
  const work = days.filter(x => persianWeekday(x) !== 6), passed = work.filter(x => x <= todayISO).length || 1;
  const share = goal * passed / work.length, gap = done - share, forecast = Math.round(done * work.length / passed);
  return { share: Math.round(share), gap: Math.round(gap), forecast, passed, total: work.length };
}

function renderTargets() {
  const root = byId("targets-root"); if (!root) return;
  const month = targetsState.month ||= targetsMonthNow(), boss = targetsIsManager(), only = targetsVisibleUnits();
  const metrics = demo.allTargetMetrics().filter(m => !only || only.includes(m.unit)).filter(m => targetsState.unit === "all" || m.unit === targetsState.unit);
  root.replaceChildren();
  const head = el("div", undefined, "lq-head tg-head"), months = el("select", undefined, "chip");
  options(months, [-3, -2, -1, 0, 1, 2, 3].map(n => { const k = targetsShift(targetsMonthNow(), n); return { id: k, name: targetsMonthName(k) }; }), month); months.setAttribute("aria-label", "ماه");
  months.addEventListener("change", () => { targetsState.month = months.value; targetsState.editing = ""; renderTargets(); });
  const units = el("select", undefined, "chip"); options(units, [{ id: "all", name: "همهٔ بخش‌ها" }, ...demo.targetUnits().filter(u => !only || only.includes(u)).map(u => ({ id: u, name: u }))], targetsState.unit); units.setAttribute("aria-label", "بخش");
  units.addEventListener("change", () => { targetsState.unit = units.value; renderTargets(); });
  const filters = el("div", undefined, "lq-chips"); filters.append(months, units);
  const all = demo.allTargetMetrics().filter(m => !only || only.includes(m.unit)), set = all.filter(m => demo.targetFor(month, m.unit, m.metric)), ok = set.filter(m => demo.targetFor(month, m.unit, m.metric).status === "تأییدشده");
  filters.append(el("span", `${faDigits(set.length)} از ${faDigits(all.length)} شاخص هدف دارد · ${faDigits(ok.length)} تأییدشده`, "lq-total"));
  head.append(filters);
  if (boss) {
    const acts = el("div", undefined, "p-actions");
    const imp = action("", importTargetsSheet, "p-btn"); imp.append(icon("file-text"), el("span", "ورود از شیت اهداف")); acts.append(imp);
    const add = action("", addTargetMetricUi, "p-btn"); add.append(icon("plus"), el("span", "شاخص تازه")); acts.append(add);
    head.append(acts);
  }
  root.append(head);
  if (targetsState.importNote) root.append(el("p", targetsState.importNote, "data-message"));
  if (!boss) root.append(el("p", only && only.length ? "فقط مشاهده؛ هدف را مدیر ثبت و تأیید می‌کند." : "برای بخش شما هدفی تعریف نشده است.", "muted"));
  const card = el("section", undefined, "lq-card"), table = el("table", undefined, "bt-table tbl tg-table"), thead = el("thead"), hr = el("tr");
  for (const h of ["بخش", "شاخص", "هدف", "وضعیت", "یادداشت", "ثبت‌کننده", ...(boss ? [""] : [])]) hr.append(el("th", h));
  thead.append(hr); table.append(thead); const tbody = el("tbody");
  for (const m of metrics) {
    const t = demo.targetFor(month, m.unit, m.metric), key = `${m.unit}|${m.metric}`, tr = el("tr");
    if (boss && targetsState.editing === key) { tbody.append(targetEditRow(month, m, t)); continue; }
    tr.append(el("td", m.unit, "muted"), el("td", m.metric), el("td", targetFmt(t?.value, m.measure), "num"));
    const st = el("td"); st.append(targetTag(t)); tr.append(st, el("td", t?.note || "—", "muted"), el("td", t ? `${t.by} · ${timestamp(t.at)}` : "—", "muted"));
    if (boss) {
      const td = el("td", undefined, "tg-acts"); td.append(action(t ? "ویرایش" : "ثبت هدف", () => { targetsState.editing = key; targetsState.error = ""; renderTargets(); }, "text-button"));
      if (t?.status === "پیشنهادی") td.append(action("تأیید", () => { try { demo.approveTarget(month, m.unit, m.metric, whoAmI()); storeSoon?.(); v5Toast(`هدف «${m.metric}» تأیید شد.`); renderTargets(); } catch (e) { v5Toast(e.message, "circle-alert", "error"); } }, "text-button"));
      tr.append(td);
    }
    tbody.append(tr);
  }
  if (!metrics.length) { const tr = el("tr"), td = el("td", "شاخصی برای نمایش نیست.", "bt-empty"); td.colSpan = boss ? 7 : 6; tr.append(td); tbody.append(tr); }
  table.append(tbody); card.append(table); root.append(card);
  // تاریخچهٔ تغییر هدف‌های همین ماه
  const hist = (demo.state.targetHistory || []).filter(h => h.target.startsWith(`${month}|`)).slice().reverse();
  const det = el("details", undefined, "p-card p-queues tg-history"); det.append(el("summary", `تاریخچهٔ تغییر هدف‌های ${targetsMonthName(month)} (${faDigits(hist.length)})`));
  const ol = el("ol", undefined, "history");
  for (const h of hist.slice(0, 60)) { const [, unit, metric] = h.target.split("|"), m = demo.allTargetMetrics().find(x => x.unit === unit && x.metric === metric), li = el("li"), hd = el("div", undefined, "h-head");
    li.append(el("i", undefined, `h-dot ${h.after == null ? "violet" : "blue"}`)); hd.append(el("span", unit, "tag neutral"), el("b", h.by), el("time", timestamp(h.at)));
    li.append(hd, el("p", `${metric}: ${h.after == null ? `${targetFmt(h.before, m?.measure)} حذف شد` : h.before == null ? `ثبت ${targetFmt(h.after, m?.measure)}` : `از ${targetFmt(h.before, m?.measure)} به ${targetFmt(h.after, m?.measure)}`}${h.afterStatus && h.afterStatus !== h.beforeStatus ? ` · ${h.afterStatus}` : ""}`)); ol.append(li); }
  if (!hist.length) ol.append(el("li", "هنوز تغییری ثبت نشده است.", "p-empty"));
  det.append(ol); root.append(det);
}

function targetEditRow(month, m, t) {
  const tr = el("tr", undefined, "tg-edit"), td = el("td"); td.colSpan = 7;
  const form = el("form", undefined, "tg-form"), val = el("input"), st = el("select"), note = el("input"), err = el("p", targetsState.error, "exit-error");
  err.setAttribute("role", "alert"); val.inputMode = "decimal"; val.setAttribute("aria-label", `هدف ${m.metric} (${m.measure === "ریال" ? "تومان" : m.measure})`);
  val.placeholder = m.measure === "ریال" ? "مبلغ به تومان" : m.measure; val.value = t ? (m.measure === "ریال" ? String(Math.round(t.value / 10)) : String(t.value)) : "";
  options(st, demo.targetStatuses, t?.status || "پیشنهادی"); st.setAttribute("aria-label", "وضعیت");
  note.maxLength = 200; note.placeholder = "یادداشت (اختیاری)"; note.value = t?.note || ""; note.setAttribute("aria-label", "یادداشت");
  const label = (text, control) => { const l = el("label", undefined, "bt-field"); l.append(el("span", text), control); return l; };
  const save = el("button", "ذخیره", "refresh-button"); save.type = "submit";
  form.append(el("strong", `${m.unit} · ${m.metric}`), label(m.measure === "ریال" ? "هدف (تومان)" : `هدف (${m.measure})`, val), label("وضعیت", st), label("یادداشت", note), save, action("انصراف", () => { targetsState.editing = ""; renderTargets(); }, "text-button"), err);
  form.addEventListener("submit", e => {
    e.preventDefault();
    const raw = faToEn(val.value).replace(/[,٬\s]/g, ""), value = raw === "" ? "" : m.measure === "ریال" ? String(Number(raw) * 10) : raw;
    try { demo.setTarget(month, m.unit, m.metric, { value, status: st.value, note: note.value }, whoAmI()); targetsState.editing = ""; targetsState.error = ""; storeSoon?.(); v5Toast(value === "" ? `هدف «${m.metric}» پاک شد.` : `هدف «${m.metric}» ثبت شد.`); renderTargets(); }
    catch (x) { targetsState.error = x.message; err.textContent = x.message; val.setAttribute("aria-invalid", "true"); val.focus(); }
  });
  td.append(form); tr.append(td); setTimeout(() => val.focus(), 0); return tr;
}

async function importTargetsSheet() {
  if (session.demo || !session.authorized) { targetsState.importNote = "ورود از شیت اهداف فقط در پرتال اصلی (با ورود مدیر) کار می‌کند."; renderTargets(); return; }
  try {
    const r = await fetch("/api/targets-sheet", { credentials: "same-origin", cache: "no-store" }); const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "شیت اهداف خوانده نشد.");
    const out = demo.importTargets(j.rows, whoAmI()); storeSoon?.();
    targetsState.importNote = `از ${faDigits(j.rows.length)} ردیف شیت: ${faDigits(out.imported)} وارد شد، ${faDigits(out.existing)} از قبل بود، ${faDigits(out.empty)} خالی (هدف ثبت نشده)، ${faDigits(out.review.length)} نیاز به بازبینی${out.review.length ? `: ${out.review.slice(0, 6).map(x => `${x.unit} · ${x.metric}`).join("، ")}` : ""}.`;
  } catch (e) { targetsState.importNote = e.message; }
  renderTargets();
}
async function addTargetMetricUi() {
  const name = await askText({ title: "شاخص تازه", label: "بخش · نام شاخص (مثل: کلینیک · تعداد عمل اسلیو)", max: 80 }); if (!name) return;
  const [unit, metric] = name.split(/\s*[·:،,]\s*/); if (!metric) { v5Toast("بخش و نام شاخص را با «·» جدا کنید.", "circle-alert", "error"); return; }
  const measure = /درصد|نرخ/.test(metric) ? "درصد" : /درآمد|سود|بودجه|ریال|تومان/.test(metric) ? "ریال" : /لید/.test(metric) ? "لید" : /نوبت/.test(metric) ? "نوبت" : /عمل/.test(metric) ? "عمل" : /امتیاز/.test(metric) ? "امتیاز" : "نفر";
  try { const m = demo.addTargetMetric(unit, metric, measure, whoAmI()); storeSoon?.(); v5Toast(`شاخص «${m.metric}» (${m.measure}) به بخش ${m.unit} اضافه شد.`); renderTargets(); } catch (e) { v5Toast(e.message, "circle-alert", "error"); }
}
document.addEventListener("clinic:view", e => { if (e.detail === "targets") renderTargets(); });
// هدف‌های قدیمی دکمهٔ «هدف» نمای کلی یک‌بار به همین صفحه منتقل می‌شوند (منبع دوم نمی‌ماند).
function migrateOverviewTargets() {
  const old = demo.state.overviewTargets; if (!old || !Object.keys(old).length) return;
  for (const [month, depts] of Object.entries(old)) for (const [key, t] of Object.entries(depts || {})) {
    const map = (typeof OV_TARGET === "object" ? OV_TARGET : {})[key] || {};
    for (const [field, pair] of [["count", map.count], ["revenue", map.revenue]]) {
      if (!pair || t?.[field] == null || demo.targetFor(month, ...pair)) continue;
      try { demo.setTarget(month, pair[0], pair[1], { value: t[field], status: "تأییدشده", note: "منتقل‌شده از نمای کلی" }, "انتقال از نمای کلی"); } catch {}
    }
    delete old[month];
  }
  storeSoon?.();
}
