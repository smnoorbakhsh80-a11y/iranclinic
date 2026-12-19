"use strict";
// محتوا و تبلیغات جدا (درخواست مدیر):
// «تبلیغات»: ثبت دستی کمپین‌ها مطابق ستون‌های شیت تبلیغات فاطمه؛ هزینه بین روزهای کمپین پخش می‌شود و
//   هزینهٔ هر منبع در گزارش فروش (هر لید و هر عمل) خودکار پر می‌شود؛ عملکرد هر کمپین از لیدهای همان منبع در همان بازه.
// «محتوا (از شیت)»: تقویم پست کسری و استوری نگین و داشبورد هفتگی، فقط‌خواندنی از شیت (بدون ستون شمارهٔ دایرکت).

// BEGIN ADS MODEL
function createAds(store, today) {
  const A = store.ads ||= { list: [], seq: 0 };
  A.sources ||= {};
  const fail = m => { throw new Error(m); };
  const methods = ["اینستاگرام (پولی)", "اینستاگرام (محتوای ارگانیک)", "گوگل ادز", "سئو و وب‌سایت", "پیامک", "واتساپ و تلگرام", "اینفلوئنسر", "تبلیغ محلی و بنر", "ارجاع بیماران و پزشکان", "رویداد و همایش", "دایرکتوری", "سایر"];
  const goals = ["جراحی", "آمپول", "زیبایی", "تغذیه", "برند و آگاهی"];
  const days = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
  const add = (iso, n) => { const t = new Date(`${iso}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  function save(data, sources) {
    const start = String(data.start || ""), end = String(data.end || start);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) fail("تاریخ شروع را وارد کنید."); if (end < start) fail("تاریخ پایان نباید قبل از شروع باشد.");
    if (!methods.includes(data.method)) fail("روش تبلیغ را انتخاب کنید."); if (!sources.includes(data.source)) fail("منبع لید متناظر در کال‌سنتر را انتخاب کنید.");
    if (!String(data.campaign || "").trim()) fail("کمپین یا موضوع را بنویسید."); const cost = Number(data.costToman); if (!Number.isFinite(cost) || cost < 0) fail("هزینه (تومان) را به عدد بنویسید.");
    const row = { id: data.id || `ad-${globalThis.clinicId ? globalThis.clinicId(() => ++A.seq) : ++A.seq}`, start, end, method: data.method, source: data.source, campaign: String(data.campaign).trim().slice(0, 200), goal: goals.includes(data.goal) ? data.goal : "", costRial: Math.round(cost * 10), owner: String(data.owner || "").slice(0, 60), note: String(data.note || "").slice(0, 300), at: new Date().toISOString() };
    const i = A.list.findIndex(x => x.id === row.id); if (i >= 0) A.list[i] = row; else A.list.push(row); return row;
  }
  // هزینه به نسبت روز بین ماه‌های کمپین → {YYYY-MM: {منبع: ریال}}
  function monthlyCosts() {
    const out = {};
    for (const a of A.list) { const n = days(a.start, a.end) + 1, perDay = a.costRial / n; for (let k = 0; k < n; k++) { const m = add(a.start, k).slice(0, 7); (out[m] ||= {})[a.source] = Math.round(((out[m] ||= {})[a.source] || 0) + perDay); } }
    return out;
  }
  // نمایهٔ یک‌باره (بیماران نوبت‌دار، حاضرشده و عمل‌شده) به‌جای جست‌وجوی تو در تو برای هر بیمار هر کمپین.
  let perfIx = { key: "", v: null };
  function perfIndex(st) {
    const key = `${st.appointments.length}:${st.surgeries.length}:${st.cases.length}:${st.appointments.filter(a => a.status === "arrived").length}`;
    if (perfIx.key === key) return perfIx.v;
    const booked = new Set(), came = new Set(), surg = new Set(), owner = new Map(st.cases.map(c => [c.id, c.personId]));
    for (const a of st.appointments) { booked.add(a.personId); if (a.status === "arrived") came.add(a.personId); }
    for (const s of st.surgeries) if (s.status !== "cancelled" && owner.has(s.caseId)) surg.add(owner.get(s.caseId));
    return (perfIx = { key, v: { booked, came, surg } }).v;
  }
  // عملکرد هر کمپین: لیدهای همان منبع در بازهٔ کمپین تا ۱۴ روز بعد
  function performance(a, st) {
    const to = add(a.end, 14), leads = st.leads.filter(l => l.source === a.source && (l.receivedDate || "") >= a.start && (l.receivedDate || "") <= to), pids = new Set(leads.map(l => l.personId));
    const ix = perfIndex(st), booked = [...pids].filter(p => ix.booked.has(p)).length, came = [...pids].filter(p => ix.came.has(p)).length;
    const surg = [...pids].filter(p => ix.surg.has(p)).length;
    return { leads: leads.length, booked, came, surgery: surg, cpl: leads.length ? Math.round(a.costRial / leads.length) : 0, cac: surg ? Math.round(a.costRial / surg) : 0 };
  }
  return { methods, goals, data: A, save, monthlyCosts, performance, remove: id => { A.list = A.list.filter(x => x.id !== id); } };
}
// END ADS MODEL

const ads = createAds(internal, () => todayISO);
const syncAdCosts = () => { const m = ads.monthlyCosts(); for (const k of Object.keys(reports.costs)) delete reports.costs[k]; Object.assign(reports.costs, m); };
const adsState = { open: null, refreshing: false, sheetModifiedAt: "" };
const tomanNumber = value => (value / 10).toLocaleString("en-US", { maximumFractionDigits: 1 });
const adSourceKey = value => String(value || "").normalize("NFKC").replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\s‌]+/g, " ").trim().toLowerCase();
const adSources = () => [...new Map([...demo.sources, ...Object.values(ads.data.sources)].map(x => [adSourceKey(x), x])).values()];
function rememberAdSource(value) {
  const name = String(value || "").trim().slice(0, 60), key = adSourceKey(name);
  if (!key || ["__proto__", "constructor", "prototype"].includes(key)) throw Error("نام منبع معتبر نیست.");
  const existing = adSources().find(x => adSourceKey(x) === key);
  if (existing) { if (!demo.sources.includes(existing)) demo.sources.push(existing); return existing; }
  demo.sources.push(name); ads.data.sources[key] = name; return name;
}
function renderAdsPage() {
  const root = byId("adsmanual-root"); if (!root) return; root.replaceChildren();
  if (adsState.open && !String(adsState.open).startsWith("sheet-ad:")) {
    const a = adsState.open === "new" ? {} : ads.data.list.find(x => x.id === adsState.open) || {}, f = el("form", undefined, "panel bt-form"), g = section(f, a.id ? "ویرایش کمپین" : "کمپین تازه", "ستون‌ها مطابق شیت تبلیغات فاطمه؛ هزینه به تومان مثل شیت.");
    const st = field(g, "تاریخ شروع (شمسی)", dateInput(a.start || todayISO)), en = field(g, "تاریخ پایان (شمسی)", dateInput(a.end || todayISO)), me = field(g, "روش تبلیغ", finSel(ads.methods.map(x => [x, x]), a.method || "", "انتخاب کنید")), so = field(g, "منبع لید متناظر در کال سنتر", finSel(adSources().map(x => [x, x]), a.source || "", "انتخاب کنید")), ca = field(g, "کمپین یا موضوع", textInput(a.campaign || "", 200), true), go = field(g, "هدف", finSel(ads.goals.map(x => [x, x]), a.goal || "", "—")), co = field(g, "هزینه (تومان)", textInput(a.costRial ? tomanNumber(a.costRial) : "", 15)), ow = field(g, "مسئول", textInput(a.owner || staffName(internal.me), 60)), no = field(g, "توضیحات", textInput(a.note || "", 300), true);
    const newSource = field(g, "منبع جدید (اختیاری)", textInput("", 60));
    newSource.placeholder = "مثلاً ایزوویزیت";
    co.inputMode = "decimal";
    co.addEventListener("blur", () => { const raw = normalizeDigits(co.value).replace(/[,٬]/g, ""); if (raw && /^\d+(?:\.\d+)?$/.test(raw)) co.value = tomanNumber(Number(raw) * 10); });
    actionsBar(f, submitButton("ذخیره"), ...(a.id ? [action("حذف کمپین", () => askThen({ title: "کمپین حذف شود؟", body: "کمپین و هزینه‌های ثبت‌شده‌اش از گزارش تبلیغات برداشته می‌شود. این کار برگشت ندارد.", ok: "حذف کمپین" }, () => { ads.remove(a.id); syncAdCosts(); adsState.open = null; renderAdsPage(); }), "text-button")] : []));
    f.addEventListener("submit", e => { e.preventDefault(); guarded("adsmanual-status", () => { ads.save({ id: a.id, start: readDate(st), end: readDate(en) || readDate(st), method: me.value, source: newSource.value.trim() ? rememberAdSource(newSource.value) : so.value, campaign: ca.value, goal: go.value, costToman: normalizeDigits(co.value).replace(/[,٬]/g, ""), owner: ow.value, note: no.value }, demo.sources); syncAdCosts(); storeSoon(); adsState.open = null; renderAdsPage(); message("adsmanual-status", "کمپین ذخیره شد؛ هزینه در گزارش فروش (هر لید و هر عمل) اعمال شد."); }); });
    root.append(action("بازگشت", () => { adsState.open = null; renderAdsPage(); }, "text-button cc-back"), f); return;
  }
  const bar = el("div", undefined, "panel list-filters"); bar.append(action("کمپین تازه", () => { adsState.open = "new"; renderAdsPage(); })); const refresh = action(adsState.refreshing ? "در حال خواندن…" : "خواندن آخرین خروجی شیت", async () => {
    if (adsState.refreshing) return;
    adsState.refreshing = true; refresh.disabled = true;
    const result = await loadAdsSheet(); adsState.refreshing = false; renderAdsPage();
    if (!result) { message("adsmanual-status", "خواندن آخرین خروجی شیت ممکن نشد.", true); return; }
    message("adsmanual-status", `${faDigits(result.n)} کمپین از ${result.file} خوانده شد${result.skipped ? `؛ ${faDigits(result.skipped)} ردیف نامعتبر` : ""}. اگر شیت آنلاین تازه‌تر است، خروجی اکسل همگام‌شدهٔ سرور باید به‌روز شود.`);
  }, "text-button"); refresh.disabled = adsState.refreshing; bar.append(refresh);
  // E0: برچسب تازگی دادهٔ تبلیغات؛ بیش از ۳ روز = رنگ هشدار
  if (adsState.sheetModifiedAt) { const days = Math.floor((Date.now() - Date.parse(adsState.sheetModifiedAt)) / 864e5), old = days > 3;
    bar.append(el("span", `آخرین به‌روزرسانی شیت تبلیغات: ${timestamp(adsState.sheetModifiedAt)}${old ? ` · ${faDigits(days)} روز پیش؛ خروجی شیت را تازه کنید` : ""}`, `tag ${old ? "cc-tag-due" : "neutral"} ads-freshness`)); }
  root.append(bar);
  const rows = ads.data.list.slice().sort((a, b) => b.start.localeCompare(a.start)), total = rows.reduce((s, a) => s + a.costRial, 0);
  repCards(root, [["کمپین", rows.length], ["هزینهٔ کل", `${tomanNumber(total)} تومان`]]);
  const body = finTable(root, ["کمپین", "بازه", "روش", "منبع", "هزینه (تومان)", "لید", "نوبت", "حضور", "عمل", "هر لید (تومان)", "هر عمل (تومان)"], [], ""); body.replaceChildren();
  for (const a of rows) { const p = ads.performance(a, demo.state); rowWith(body, a.campaign, () => { if (String(a.id).startsWith("sheet-ad:")) { message("adsmanual-status", "این کمپین از شیت می‌آید؛ برای ویرایش، ردیف شیت را اصلاح و خروجی همگام‌شده را به‌روز کنید."); return; } adsState.open = a.id; renderAdsPage(); }, [`${jalaliText(a.start)} تا ${jalaliText(a.end)}`, a.method, a.source, tomanNumber(a.costRial), faDigits(p.leads), faDigits(p.booked), faDigits(p.came), faDigits(p.surgery), p.cpl ? tomanNumber(p.cpl) : "—", p.cac ? tomanNumber(p.cac) : "—"]); }
  if (!rows.length) emptyRow(body, "کمپینی ثبت نشده است. ردیف‌های شیت تبلیغات را این‌جا ثبت کنید.", 11);
  for (const [tab, list] of Object.entries(ads.data.budget || {})) if (list.length) { const cols = Object.keys(list[0]).filter(k => k && !/کمکی/.test(k)); root.append(el("h3", tab), dataTable(cols, list.map(r => cols.map(c => r[c] || "")), "")); }
  if (rows.length) root.append(barChart("هزینه به تفکیک منبع (تومان)", Object.entries(rows.reduce((m, a) => (m[a.source] = (m[a.source] || 0) + a.costRial / 10, m), {})).sort((a, b) => b[1] - a[1])));
}
// برچسب هفته با تاریخ: «هفتهٔ اول آذر (۱ تا ۷ آذر)» — از ستون‌های «از» و «تا» شیت محتوا (شمسی).
const contentWeekLabel = w => { const f = String(w["از"] || "").split(/[-/]/), t = String(w["تا"] || "").split(/[-/]/); if (f.length < 3) return w["هفته"] ? `هفتهٔ ${faDigits(w["هفته"])}` : "—";
  const mf = JALALI_MONTHS_C[Number(f[1]) - 1], mt = JALALI_MONTHS_C[Number(t[1]) - 1], ord = ["اول", "دوم", "سوم", "چهارم", "پنجم"][Math.min(4, Math.floor((Number(f[2]) - 1) / 7))];
  return `هفتهٔ ${ord} ${mf} (${faDigits(Number(f[2]))}${mt && mt !== mf ? ` ${mf}` : ""} تا ${faDigits(Number(t[2]))} ${mt || mf})`; };
const JALALI_MONTHS_C = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
// محتوا از شیت
let contentData = null;
async function renderContentSheet() {
  const root = byId("contentsheet-root"); if (!root) return; root.replaceChildren();
  if (!contentData) { try { const r = await fetch("/api/content-calendar", { credentials: "same-origin" }); const j = await r.json(); if (!r.ok) throw new Error(j.error || "خوانده نشد"); contentData = j; } catch (e) { root.append(el("p", /دمو|demo/i.test(e.message) || /403|فقط/.test(e.message) ? "این صفحه در اجرای واقعی و برای مدیر و مارکتینگ، از شیت تقویم محتوای کسری و نگین خوانده می‌شود." : e.message, "panel data-message warning")); return; } }
  const d = contentData, n = v => Number(String(v || "").replace(/[۰-۹]/g, x => "۰۱۲۳۴۵۶۷۸۹".indexOf(x)).replace(/[,٬%٪]/g, "")) || 0;
  root.append(el("p", `منبع: ${d.file} · به‌روزرسانی ${new Date(d.modifiedAt).toLocaleDateString("fa-IR")}`, "muted"));
  const published = d.posts.filter(p => /منتشر/.test(p["وضعیت"])), storiesDone = d.stories.filter(s => /انجام|منتشر/.test(s["وضعیت"] || s["اجرا"]));
  repCards(root, [["پست برنامه/منتشرشده", `${faDigits(d.posts.length)} / ${faDigits(published.length)}`], ["استوری برنامه/انجام‌شده", `${faDigits(d.stories.length)} / ${faDigits(storiesDone.length)}`], ["ریچ پست‌ها", published.reduce((s, p) => s + n(p["ریچ"]), 0)], ["شمارهٔ دایرکت از پست‌ها", published.reduce((s, p) => s + n(p["شماره دایرکت انتخاب‌شده (تعداد)"]), 0)]]);
  const grid = el("div", undefined, "chart-grid");
  grid.append(barChart("هفته‌ها: لید اینستاگرام (دایرکت + باکس)", d.weekly.filter(w => n(w["لید دایرکت اینستا"]) + n(w["لید باکس اینستا"])).slice(-12).map(w => [contentWeekLabel(w), n(w["لید دایرکت اینستا"]) + n(w["لید باکس اینستا"]), `${faDigits(n(w["نوبت مطب از لیدهای همان هفته"]))} نوبت`])));
  root.append(el("h3", "خلاصهٔ هفته‌ها"), dataTable(["هفته", "پست برنامه / منتشرشده", "استوری برنامه / انجام‌شده", "ریچ پست‌ها", "لید اینستاگرام", "نوبت مطب از همان هفته"], d.weekly.filter(w => n(w["پست برنامه"]) + n(w["لید دایرکت اینستا"]) + n(w["استوری برنامه"])).slice(-12).reverse().map(w => [contentWeekLabel(w), `${faDigits(n(w["پست برنامه"]))} / ${faDigits(n(w["پست منتشرشده"]))}`, `${faDigits(n(w["استوری برنامه"]))} / ${faDigits(n(w["استوری انجام‌شده"]))}`, n(w["ریچ کل پست‌ها"]).toLocaleString("fa-IR"), faDigits(n(w["لید دایرکت اینستا"]) + n(w["لید باکس اینستا"])), faDigits(n(w["نوبت مطب از لیدهای همان هفته"]))]), "هفته‌ای نیست."));
  grid.append(barChart("ستون محتوایی: شماره دایرکت به‌ازای هر پست", d.columns.filter(c => c["ستون محتوایی"] && n(c["پست منتشرشده"])).sort((a, b) => n(b["شماره به‌ازای هر پست"]) - n(a["شماره به‌ازای هر پست"])).slice(0, 10).map(c => [c["ستون محتوایی"], n(c["شماره به‌ازای هر پست"]), `${faDigits(n(c["پست منتشرشده"]))} پست`])));
  root.append(grid);
  root.append(el("h3", "پست‌ها (کسری)")); finTable(root, ["کد", "تاریخ انتشار", "قالب", "ستون", "خدمت", "موضوع", "وضعیت", "ریچ", "تعامل", "شمارهٔ دایرکت", "نوبت"], d.posts.map(p => [p["کد پست"], p["تاریخ انتشار واقعی"] || "—", p["قالب"], p["ستون محتوایی"], p["خدمت"], p["موضوع"], p["وضعیت"], faDigits(n(p["ریچ"])), faDigits(n(p["تعامل کل"])), faDigits(n(p["شماره دایرکت انتخاب‌شده (تعداد)"])), faDigits(n(p["نوبت از همین شماره‌ها"]))]), "پستی نیست.");
  root.append(el("h3", "استوری‌ها (نگین)")); finTable(root, ["کد", "تاریخ", "خدمت", "هدف", "وضعیت", "بازدید فریم اول", "بازدید فریم آخر", "شمارهٔ دایرکت", "نوبت", "عمل"], d.stories.slice().reverse().map(s => [s["کد استوری"], s["تاریخ برنامه (شمسی)"], s["خدمت"], s["هدف"], s["وضعیت"], faDigits(n(s["بازدید فریم اول"])), faDigits(n(s["بازدید فریم آخر"])), faDigits(n(s["شماره دایرکت انتخاب‌شده (تعداد)"])), faDigits(n(s["نوبت مطب از این شماره‌ها"])), faDigits(n(s["عمل از این شماره‌ها"]))]), "");
}
internalRenderers.adsmanual = renderAdsPage; internalRenderers.contentsheet = () => { renderContentSheet(); };

// تبلیغات از شیت فاطمه (تب «تبلیغات»): هر ردیف یک کمپین در صفحهٔ «تبلیغات»؛ ویرایش کمپین‌های دستی مستقل است.
async function loadAdsSheet() {
  try {
    const r = await fetch("/api/ads-sheet", { credentials: "same-origin", cache: "no-store" }); if (!r.ok) return null; const d = await r.json(); let n = 0, skipped = 0;
    const snapshot = createAds({}, () => todayISO), seen = new Set(), dates = new Map();
    const readDateOnce = value => {
      if (!dates.has(value)) dates.set(value, parseSheetDate(value || ""));
      return dates.get(value);
    };
    for (const x of d.ads) {
      try {
        const start = readDateOnce(x["تاریخ شروع (شمسی)"]);
        const end = readDateOnce(x["تاریخ پایان (شمسی)"]) || start;
        const method = x["روش تبلیغ"], campaign = x["کمپین یا موضوع"];
        if (!start) { skipped++; continue; }
        const source = rememberAdSource(x["منبع لید متناظر در کال سنتر"] || "سایر");
        if (!snapshot.methods.includes(method)) snapshot.methods.push(method);
        if (!ads.methods.includes(method)) ads.methods.push(method);
        const id = `sheet-ad:${JSON.stringify([start, end, method, source, campaign])}`;
        if (seen.has(id)) continue;
        const row = snapshot.save({ id, start, end, method, source, campaign, goal: x["هدف"], costToman: normalizeDigits(String(x["هزینه (تومان)"] || "0")).replace(/[,٬\s]/g, ""), owner: x["مسئول"], note: x["توضیحات"] }, demo.sources);
        row.at = d.modifiedAt || "";
        seen.add(id); n++;
      } catch { skipped++; }
    }
    const manual = ads.data.list.filter(x => !/^sheet-ad[-:]/.test(x.id));
    const manualIds = new Set(manual.map(x => `sheet-ad:${JSON.stringify([x.start, x.end, x.method, x.source, x.campaign])}`));
    ads.data.list.splice(0, ads.data.list.length, ...manual, ...snapshot.data.list.filter(x => !manualIds.has(x.id)));
    ads.data.budget = d.budget;
    adsState.sheetModifiedAt = d.modifiedAt || "";
    syncAdCosts();
    return { n, skipped, file: d.file };
  } catch { return null; }
}
