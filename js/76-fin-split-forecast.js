"use strict";
// «تقسیم سود نهایی» و «پیش‌بینی عمل» از روی داده ماه (بازسازی شیت مبنای مالی). فقط مدیر، دکتر و واحد مالی (گروه منوی مالی).
// تقسیم سود (مدل تقسیم سود کلینیک؛ درصدها قابل تغییر و ذخیره): جراحی و کلینیک: اول سهم حق‌العمل جراحی به A، باقی میان A، B و کلینیک؛
// آمپول: A، B، کلینیک؛ زیبایی: B و کلینیک، و زیانش از جمع کم می‌شود.
// دقیقاً مطابق تب «تقسیم سود شرکا» و «ورودی ها» در شیت مبنای مالی:
// حق‌العمل پزشک (C) فقط از «درآمد کل کلینیک»: اگر سود عملیاتی > ۰، سود × ۶۰٪. سود قابل تقسیم D = B − C (اگر منفی و رفتار زیان «خارج از تقسیم» یا «تعدیل از سود کل»: ۰).
// F = D × سهم a، H = D × سهم b، J = D × سهم کلینیک (در حالت «فقط کلینیک» زیان منفی کامل به کلینیک). K = C + F (جمع a). L = B − C − D (زیان خارج از تقسیم).
// «تعدیل از سود کل»: زیان L به نسبت K، H، J از سهم هر ذی‌نفع کم می‌شود؛ دریافتی نهایی = جمع + تعدیل؛ کنترل: جمع دریافتی = سود خالص کل.
const splitDefaults = { fee: 60, mode: "تعدیل از سود کل", rows: { "درآمد کل کلینیک": [81, 9], "آمپول": [45, 35], "لاین زیبایی": [0, 10] } };
const splitRules = () => { const r = demo.state.splitRules2 || {}; return { ...splitDefaults, ...r, rows: { ...splitDefaults.rows, ...(r.rows || {}) } }; };
async function finMonthSummary() { if (!monthState.loaded) await loadFinanceMonth(); const pkg = monthState.pkg; return pkg?.available ? month.summarize(pkg["data-tab"] || []) : null; }
function splitCompute(centers, R) {
  const rows = ["درآمد کل کلینیک", "آمپول", "لاین زیبایی"].map(k => {
    const B = centers.find(x => x.key === k)?.profit || 0, [pa, pb] = R.rows[k], pc = 100 - pa - pb;
    const C = k === "درآمد کل کلینیک" && B > 0 ? B * R.fee / 100 : 0;
    const D = B - C < 0 && ["خارج از تقسیم", "تعدیل از سود کل"].includes(R.mode) ? 0 : B - C;
    const onlyClinic = D < 0 && R.mode === "فقط کلینیک", F = onlyClinic ? 0 : D * pa / 100, H = onlyClinic ? 0 : D * pb / 100, J = onlyClinic ? D : D * pc / 100;
    return { k, B, C, D, pa, pb, pc, F, H, J, K: C + F, L: B - C - D };
  });
  const sum = f => rows.reduce((a, r) => a + r[f], 0), T = { B: sum("B"), C: sum("C"), D: sum("D"), F: sum("F"), H: sum("H"), J: sum("J"), K: sum("K"), L: sum("L") };
  const base = T.K + T.H + T.J, adj = R.mode === "تعدیل از سود کل" && base !== 0 ? { K: T.L * T.K / base, H: T.L * T.H / base, J: T.L * T.J / base } : { K: 0, H: 0, J: 0 };
  const fin = { K: T.K + adj.K, H: T.H + adj.H, J: T.J + adj.J, L: T.L - (adj.K + adj.H + adj.J) };
  const ok = Math.round(T.B - (fin.K + fin.H + fin.J) - fin.L) === 0;
  return { rows, T, adj, fin, ok };
}
finRenderers["fin-split"] = async root => {
  root.replaceChildren(); const sum = await finMonthSummary(); if (!sum) { root.append(el("p", "بستهٔ مالی ماه روی سرور نیست.", "data-message warning")); return; }
  const R = splitRules(), X = splitCompute(sum.centers, R), money = v => rial(Math.round(v)), pct = v => `${faDigits(Math.round(v * 10) / 10)}٪`;
  // «نهایی» فقط بعد از تأیید مسئول مالی که هزینه‌های ماه کامل است؛ تا آن موقع «موقت (پیش‌نویس)».
  const monthKey = sum.month || "1405/08", conf = (demo.state.splitConfirm ||= {})[monthKey], word = conf ? "نهایی" : "موقت";
  // گرد کردن: هر سهم جدا به ریال گرد می‌شود؛ اختلاف با مبنا صریح نشان داده می‌شود تا جمع سهم‌ها با مبلغ قابل تقسیم برابر باشد.
  const rK = Math.round(X.fin.K), rH = Math.round(X.fin.H), rJ = Math.round(X.fin.J), rL = Math.round(X.fin.L), roundDiff = Math.round(X.T.B) - (rK + rH + rJ + rL);
  const head = el("div", undefined, `panel data-message${conf ? "" : " warning"}`); head.append(conf ? `سود ${monthKey} نهایی است · تأیید ${conf.by} در ${timestamp(conf.at)}.` : `سود ${monthKey} موقت (پیش‌نویس) است؛ تا هزینه‌های ماه کامل و تأیید نشده، عددها قطعی نیستند.`);
  if (finCanUse()) head.append(" ", conf ? action("برگشت به پیش‌نویس", () => { delete demo.state.splitConfirm[monthKey]; storeSoon?.(); rerenderFin(); }, "text-button") : action("تأیید نهایی (هزینه‌های ماه کامل است)", () => { demo.state.splitConfirm[monthKey] = { by: staffName(internal.me), at: new Date().toISOString() }; storeSoon?.(); rerenderFin(); }, "text-button"));
  root.append(head);
  root.append(el("p", "آبان ۱۴۰۵ · ریال · روش دقیقاً همان تب «تقسیم سود شرکا» شیت مبنای مالی؛ ماه‌های مرداد تا مهر در خود شیت است.", "muted"));
  repCards(root, [[`سود خالص کل (${word})`, money(X.T.B)], [`دریافتی ${word} a`, money(X.fin.K), pct(100 * X.fin.K / (X.fin.K + X.fin.H + X.fin.J || 1))], [`دریافتی ${word} b`, money(X.fin.H), pct(100 * X.fin.H / (X.fin.K + X.fin.H + X.fin.J || 1))], [`دریافتی ${word} کلینیک`, money(X.fin.J), pct(100 * X.fin.J / (X.fin.K + X.fin.H + X.fin.J || 1))]]);
  root.append(dataTable(["مرکز سود", "سود عملیاتی", "حق‌العمل پزشک (فقط درآمد کل کلینیک)", "سود قابل تقسیم", "سهم a ٪", "مبلغ a از باقی‌مانده", "سهم b ٪", "مبلغ b", "سهم کلینیک ٪", "مبلغ کلینیک", "جمع دریافتی a (حق‌العمل + سهم)", "زیان خارج از تقسیم"],
    [...X.rows.map(r => [r.k, money(r.B), money(r.C), money(r.D), pct(r.pa), money(r.F), pct(r.pb), money(r.H), pct(r.pc), money(r.J), money(r.K), money(r.L)]),
     ["جمع", money(X.T.B), money(X.T.C), money(X.T.D), "", money(X.T.F), "", money(X.T.H), "", money(X.T.J), money(X.T.K), money(X.T.L)],
     ["تعدیل زیان (کسر از سود کل به نسبت سهم)", "", "", "", "", "", "", money(X.adj.H), "", money(X.adj.J), money(X.adj.K), money(-(X.adj.K + X.adj.H + X.adj.J))],
     [`دریافتی ${word} (مبنا: سود خالص)`, money(X.T.B), "", "", "", "", "", rial(rH), "", rial(rJ), rial(rK), rial(rL)],
     ["اختلاف گرد کردن (به ریال)", rial(roundDiff), "", "", "", "", "", "", "", "", "", ""]], ""));
  root.append(el("p", `کنترل جمع: سهم a + سهم b + سهم کلینیک + زیان تقسیم‌نشده + اختلاف گرد کردن (${faDigits(roundDiff)} ریال) = سود خالص کل → ${X.ok ? "برابر است" : "برابر نیست؛ ورودی‌ها را بررسی کنید"}. ستون‌های هزینهٔ ثابت در بستهٔ آبان هنوز خالی‌اند، پس «سود عملیاتی» فعلاً همان حاشیهٔ مشارکت است؛ با پر شدن آن‌ها خودکار درست می‌شود.`, X.ok ? "muted" : "data-message warning"));
  const box = el("details", undefined, "cc-auto-details"), g = el("div", undefined, "bt-grid"); box.append(el("summary", "ورودی‌ها (مثل تب «ورودی ها» شیت)"));
  const fee = el("input"); fee.inputMode = "decimal"; fee.value = R.fee; g.append(labelled("حق‌العمل پزشک از سود کل کلینیک (٪)", fee));
  const mode = el("select"); options(mode, ["تعدیل از سود کل", "خارج از تقسیم", "فقط کلینیک"], R.mode); g.append(labelled("رفتار با زیان یک مرکز سود", mode));
  const ins = {}; for (const k of Object.keys(R.rows)) { const a = el("input"), b = el("input"); a.inputMode = b.inputMode = "decimal"; [a.value, b.value] = R.rows[k]; ins[k] = [a, b]; g.append(labelled(`${k}: سهم a ٪`, a), labelled(`${k}: سهم b ٪`, b)); }
  box.append(g, el("p", "سهم کلینیک = ۱۰۰ − a − b.", "muted"), action("ذخیرهٔ ورودی‌ها", () => { const rows = {}; for (const [k, [a, b]] of Object.entries(ins)) { const va = Number(faToEn(a.value)), vb = Number(faToEn(b.value)); if (!(va >= 0 && vb >= 0 && va + vb <= 100)) { message("fin-split-status", `جمع سهم a و b در «${k}» نباید از ۱۰۰ بیشتر باشد.`, true); return; } rows[k] = [va, vb]; } demo.state.splitRules2 = { fee: Number(faToEn(fee.value)) || 0, mode: mode.value, rows }; rerenderFin(); if (typeof storeSoon === "function") storeSoon(); }, "refresh-button"));
  root.append(box);
};
finRenderers["fin-forecast"] = async root => {
  root.replaceChildren(); const sum = await finMonthSummary(); if (!sum) { root.append(el("p", "بستهٔ مالی ماه روی سرور نیست.", "data-message warning")); return; }
  if (!ovState.series) { try { const r = await fetch("/api/overview-series", { credentials: "same-origin" }); if (r.ok) ovState.series = await r.json(); } catch {} }
  const money = v => rial(Math.round(v)), surg = sum.subs.find(s => /درآمد عمل/.test(s.key)) || { n: 0, net: 0, margin: 0 };
  const perNet = surg.n ? surg.net / surg.n : 0, perMargin = surg.n ? surg.margin / surg.n : 0;
  const months = (ovState.series?.months || []).filter(m => m.obesity + m.therapeutic > 0), last3 = months.slice(-3), avg = last3.length ? last3.reduce((a, m) => a + m.obesity + m.therapeutic, 0) / last3.length : surg.n;
  const st = (demo.state.forecastRules ||= { growth: 0, base: Math.round(avg) });
  const f = el("div", undefined, "panel list-filters"), base = el("input"), growth = el("input"); base.inputMode = growth.inputMode = "decimal"; base.value = st.base; growth.value = st.growth;
  f.append(labelled("تعداد پایهٔ عمل در ماه", base), labelled("رشد ماهانه (٪)", growth), action("محاسبه", () => { st.base = Number(faToEn(base.value)) || 0; st.growth = Number(faToEn(growth.value)) || 0; rerenderFin(); if (typeof storeSoon === "function") storeSoon(); }, "refresh-button")); root.append(f);
  root.append(el("p", `مبنا: میانگین ${faDigits(last3.length)} ماه اخیر شیت عمل ${faDigits(Math.round(avg))} عمل · درآمد خالص هر عمل ${money(perNet)} و حاشیهٔ هر عمل ${money(perMargin)} از داده ماه (${faDigits(surg.n)} عمل).`, "muted"));
  const cur = ovState.series?.currentMonth || 9, booked = ovState.series?.months?.find(m => m.month === cur)?.bookedNext || 0, rows = [];
  for (let k = 1; k <= 3; k++) { const mm = ((cur - 1 + k) % 12) + 1, n = Math.max(Math.round(st.base * (1 + st.growth / 100) ** k), k === 1 ? booked : 0); rows.push([JALALI_MONTHS[mm - 1], faDigits(n), money(n * perNet), money(n * perMargin), k === 1 ? `رزرو فعلی ${faDigits(booked)}` : "—"]); }
  root.append(dataTable(["ماه", "تعداد عمل پیش‌بینی", "درآمد خالص عمل", "سود (حاشیه) عمل", "توضیح"], rows, ""));
  if (months.length) root.append(el("h3", "عمل‌های ماه‌های گذشته (شیت عمل)"), dataTable(["ماه", "چاقی", "درمانی", "جمع"], months.slice(-6).map(m => [m.label, faDigits(m.obesity), faDigits(m.therapeutic), faDigits(m.obesity + m.therapeutic)]), ""));
};
for (const k of ["fin-split", "fin-forecast"]) internalRenderers[k] = rerenderFin;
