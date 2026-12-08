"use strict";
// افزوده‌های گزارش‌ها (درخواست مدیر ۱۴۰۵/۰۹/۰۷): کارت‌ها قابل کلیک ← فهرست همان بخش؛ عمل این ماه و ماه قبل جدا؛
// زیبایی به تفکیک خدمت (فروش و سود)؛ آمپول با موعد دوز تثبیت؛ پشتیبانی با فایل پرس‌لاین؛ مالی مثل شیت «مبنای مالی».
const repViewFor = { sales: "saleswork", booking: "appointments", surgery: "surgerycontrol", support: "supportvisits", ampoule: "ampoulepool", beauty: "beautysales", finance: "fin-reconcile", engagement: "club", internal: "workdesk" };
const surveyState = { list: null };
const _renderMgmtReports = renderMgmtReports;
renderMgmtReports = function (root) {
  _renderMgmtReports(root);
  const t = repState.tab, r = { from: repState.preset === "all" ? "" : repState.from, to: repState.preset === "all" ? "" : repState.to }, inR = d => (!r.from || d >= r.from) && (!r.to || d <= r.to);
  // کارت‌ها قابل انتخاب
  const target = repViewFor[t]; for (const card of root.querySelectorAll(".demo-metric")) { if (!target || (typeof canView === "function" && !canView(target))) break; card.classList.add("rep-link"); card.tabIndex = 0; card.setAttribute("role", "link"); card.addEventListener("click", () => navigateToView(target)); card.addEventListener("keydown", e => { if (e.key === "Enter") navigateToView(target); }); }
  if (t === "sales") {
    // قیف فروش تصویری: لید ← نوبت ← حضور ← رزرو عمل ← عمل؛ هر پله درصد نسبت به پلهٔ قبل و نسبت به لید.
    const x = reports.sales(r), src = repState.funnelSource || "all", pick = src === "all" ? x.total : x.bySource.find(b => b.key === src) || x.total;
    const steps = [["لید دریافتی", pick.leads], ["نوبت مطب گرفت", pick.booked], ["به مطب آمد", pick.came], ["رزرو عمل", pick.planned ?? null], ["عمل شد", pick.surgery]].filter(s => s[1] != null);
    const box = el("section", undefined, "panel funnel"), sel = el("select"); options(sel, [{ id: "all", name: "همهٔ منابع" }, ...x.bySource.map(b => ({ id: b.key, name: b.key }))], src); sel.addEventListener("change", () => { repState.funnelSource = sel.value; rerenderInternal(); }); sel.setAttribute("aria-label", "منبع قیف");
    box.append(el("h3", "قیف فروش"), sel);
    const top = Math.max(1, steps[0][1]);
    steps.forEach(([label, n], i) => { const row = el("div", undefined, "funnel-row"), bar = el("div", undefined, "funnel-bar"); bar.style.inlineSize = `${Math.max(6, 100 * n / top)}%`; bar.append(el("strong", faDigits(n)), el("span", label)); const prev = i ? steps[i - 1][1] : 0; row.append(bar, el("small", i ? `${faDigits(prev ? Math.round(100 * n / prev) : 0)}٪ از پلهٔ قبل · ${faDigits(Math.round(100 * n / top))}٪ از لید` : "۱۰۰٪", "muted")); box.append(row); });
    { let ref = root.querySelector(".demo-metric"); while (ref && ref.parentNode !== root) ref = ref.parentNode; ref = ref?.nextSibling || null; root.insertBefore(box, ref); }
    root.append(el("p", "راهنمای جدول منبع‌ها: «لید» تعداد لیدهای دریافتی آن منبع در بازه است؛ «نوبت»، «حضور» و «عمل» از همان لیدها جلو رفته‌اند؛ «تبدیل تا عمل» = عمل ÷ لید همان منبع (چند درصد لیدها به عمل رسیدند). «هر لید» و «هر عمل» = هزینهٔ تبلیغ ÷ تعداد لید یا عمل.", "muted rep-legend"));
  }
  if (t === "surgery") {
    const mk = iso => sheetDate(iso).slice(0, 7), cur = mk(todayISO), prev = (() => { let [y, m] = cur.split("/").map(Number); m--; if (!m) { m = 12; y--; } return `${y}/${String(m).padStart(2, "0")}`; })();
    const row = key => { const done = demo.state.surgeries.filter(s => s.status === "completed" && mk(s.actualDate || s.date) === key), ob = done.filter(s => /اسلیو|بای/.test(s.type)).length; return [key === cur ? "این ماه (تا امروز)" : "ماه قبل", faDigits(done.length), faDigits(ob), faDigits(done.length - ob), faDigits(demo.state.surgeries.filter(s => s.status === "planned" && mk(s.date) === key).length)]; };
    const sheet = ovState?.series?.months || [], last = sheet.filter(m => m.obesity + m.therapeutic).slice(-6);
    const box = el("section", undefined, "panel"); box.append(el("h3", "عمل‌ها: این ماه و ماه قبل جدا"), dataTable(["ماه", "انجام‌شده", "چاقی", "درمانی", "رزرو باز"], [row(cur), row(prev)], ""));
    if (last.length) box.append(el("h3", "شش ماه گذشته (شیت قوتی)"), dataTable(["ماه", "چاقی", "درمانی", "جمع"], last.map(m => [m.label, faDigits(m.obesity), faDigits(m.therapeutic), faDigits(m.obesity + m.therapeutic)]), ""));
    root.append(box);
  }
  if (t === "beauty") {
    const sales = beauty.data.sales.filter(s => inR(s.date || "")), by = {};
    for (const s of sales) { const sum = s.lines?.reduce((a, l) => a + (l.price || 0) * (l.qty || 1), 0) || s.total || 1; for (const l of s.lines?.length ? s.lines : [{ name: "خدمت ثبت نشده", price: s.total, qty: 1 }]) { const k = l.name || l.category || "—", share = ((l.price || 0) * (l.qty || 1)) / sum, x = by[k] ||= { n: 0, total: 0, profit: 0 }; x.n += l.qty || 1; x.total += (s.total || 0) * share; x.profit += (s.profit || 0) * share; } }
    const rows = Object.entries(by).sort((a, b) => b[1].total - a[1].total);
    root.append(el("h3", "زیبایی به تفکیک خدمت"), dataTable(["خدمت", "تعداد", "فروش", "سود", "حاشیه"], rows.map(([k, x]) => [k, faDigits(x.n), toman(x.total), toman(x.profit), x.total ? `${faDigits(Math.round(100 * x.profit / x.total))}٪` : "—"]), "فروشی در این بازه نیست."));
  }
  if (t === "ampoule") {
    const cases = demo.state.cases.filter(c => c.service === "ampoule" && c.ampouleStabilization).map(c => ({ c, due: demo.ampouleNextDue(c) })).sort((a, b) => String(a.due).localeCompare(String(b.due)));
    root.append(el("h3", "موعد تزریق دوز تثبیت"), dataTable(["بیمار", "دارو و دوز", "هر چند روز", "آخرین تزریق", "موعد بعدی", "وضعیت"], cases.map(({ c, due }) => { const st = c.ampouleStabilization, last = (c.doses || []).map(d => d.date).sort().at(-1); return [action(person(c.personId), () => openCase(c.id), "row-open"), `${st.medicine} ${faDigits(st.dose)} ${st.unit}`, faDigits(st.intervalDays), last ? jalaliText(last) : "—", jalaliText(due), due < todayISO ? "عقب‌افتاده" : due === todayISO ? "امروز" : "آینده"]; }), "هنوز برای بیماری دوز تثبیت تعیین نشده؛ پزشک آمپول در فرم تزریق پرونده ثبت می‌کند."));
  }
  if (t === "support") {
    const box = el("section", undefined, "panel"); box.append(el("h3", "رضایت بیماران از پرس‌لاین"));
    if (typeof uploadBox === "function") box.append(uploadBox("بارگذاری خروجی پرس‌لاین", "فایل xlsx یا csv پاسخ‌ها را از پرس‌لاین بگیرید؛ فقط امتیازها (۰ تا ۱۰) و تاریخ خوانده می‌شود.", "survey", () => ({}), () => { surveyState.list = null; rerenderInternal(); }));
    const draw = list => { const ans = list.flatMap(u => u.data.answers).filter(a => !a.date || inR(/^\d{4}\//.test(a.date) ? (() => { try { return parseSheetDate(a.date); } catch { return ""; } })() : a.date)); const first = ans.map(a => a.scores[0]).filter(v => v >= 0);
      if (!first.length) { box.append(el("p", "پاسخی در این بازه نیست.", "data-message")); return; }
      const pro = first.filter(v => v >= 9).length, det = first.filter(v => v <= 6).length, nps = Math.round(100 * (pro - det) / first.length), avg = first.reduce((a, b) => a + b, 0) / first.length;
      repCards(box, [["پاسخ", first.length], ["شاخص توصیهٔ کلینیک (NPS)", nps, "مروج‌ها (۹–۱۰) منهای منتقدها (۰–۶)، از ۱۰۰- تا ۱۰۰+"], ["میانگین امتیاز", avg.toFixed(1)], ["مروج / منتقد", `${faDigits(pro)} / ${faDigits(det)}`]]); };
    if (surveyState.list) draw(surveyState.list); else fetch("/api/finance/uploads?kind=survey", { credentials: "same-origin" }).then(x => x.ok ? x.json() : []).then(l => { surveyState.list = l; draw(l); }).catch(() => {});
    root.append(box);
  }
  if (t === "finance" && typeof renderFinMonth === "function") { const box = el("section", undefined, "panel"); box.append(el("h3", "سود و زیان ماه (مدل شیت مبنای مالی)")); const inner = el("div"); box.append(inner); root.append(box); renderFinMonth(inner); }
};
