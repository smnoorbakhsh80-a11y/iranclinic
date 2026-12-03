"use strict";
// نمایش بصری گزارش‌ها: نمودار میله‌ای سبک (بدون کتابخانهٔ بیرونی، مطابق CSP) برای هر تب «گزارش بخش‌ها»
// و «جمع‌بندی بنچمارک»: دسته‌بندی قیمت رقبا، جایگاه ما، تهدیدها و فرصت‌ها، روند بازار.

function barChart(title, rows, { fmt = v => faDigits(Math.round(v).toLocaleString("en")).replace(/,/g, "٬"), mark, unit = "" } = {}) {
  const box = el("figure", undefined, "panel bar-chart"), max = Math.max(1, ...rows.map(r => r[1]), mark?.value || 0);
  box.append(el("figcaption", title));
  for (const [label, value, note, cls] of rows) {
    const row = el("div", undefined, `bar-row ${cls || ""}`), track = el("div", undefined, "bar-track"), fill = el("div", undefined, "bar-fill");
    fill.style.width = `${Math.max(1.5, value * 100 / max)}%`; track.append(fill);
    row.append(el("span", label, "bar-label"), track, el("span", `${fmt(value)}${unit}${note ? ` · ${note}` : ""}`, "bar-value")); box.append(row);
  }
  if (mark) { const m = el("p", `خط ما: ${mark.label} ${fmt(mark.value)}${unit}`, "muted"); box.append(m); }
  if (!rows.length) box.append(el("p", "داده‌ای برای نمودار نیست.", "muted"));
  return box;
}
// نمودار هر تب گزارش، بعد از «نتیجه‌گیری»
const repChartsFor = (t, r) => {
  const out = [], pctFmt = { fmt: v => `${faDigits(Math.round(v))}٪` };
  if (t === "sales") { const x = reports.sales(r); out.push(barChart("لید هر منبع (و عمل)", x.bySource.slice(0, 10).map(s => [s.key, s.leads, `${faDigits(s.surgery)} عمل`])), barChart("تبدیل تا عمل هر منبع", x.bySource.filter(s => s.leads >= 3).sort((a, b) => b.conv - a.conv).map(s => [s.key, s.conv]), pctFmt)); }
  if (t === "booking") { const x = reports.booking(r); out.push(barChart("حضور در نوبت هر خدمت", x.bySvc.map(s => [demo.services[s.key] || s.key, s.total ? s.came * 100 / s.total : 0, `${faDigits(s.noShow)} غایب`]), pctFmt)); }
  if (t === "surgery") { const x = reports.surgery(r); out.push(barChart("عمل هر نوع", x.byType.map(s => [s.key, s.n])), barChart("عمل هر بیمارستان", x.byHospital.map(s => [s.key, s.n]))); }
  if (t === "support") { const x = reports.support(r); out.push(barChart("انجام پیگیری هر مرحله", x.stages.map(s => [s.key, s.rate, `${faDigits(s.due)} سررسید`, s.rate < 70 ? "bar-warn" : ""]), pctFmt), barChart("انجام پیگیری هر پشتیبان", x.owners.map(s => [s.key, s.rate, `${faDigits(s.due)} سررسید`, s.rate < 70 ? "bar-warn" : ""]), pctFmt)); }
  if (t === "ampoule") { const x = reports.ampoule(r); out.push(barChart("وضعیت بیماران آمپول", [["فعال", x.active], ["در خطر", x.risk, "", "bar-warn"], ["ریزش‌کرده", x.lost, "", "bar-warn"]])); }
  if (t === "beauty") { const x = reports.beauty(r); if (x) out.push(barChart("فروش زیبایی هر منبع (ریال)", x.bySource.map(s => [s.key, s.total, `${faDigits(s.n)} خدمت`]))); }
  if (t === "finance") { const x = reports.finance(r); if (x) out.push(barChart("درآمد (ریال)", x.revenue.slice(0, 8)), barChart("هزینه (ریال)", x.expense.slice(0, 10).map(([k, v]) => [k, v, "", ""]))); }
  if (t === "engagement") { const x = reports.engagement(r); if (x.calls) out.push(barChart("پاسخ‌گویی هر خط تلفن", x.calls.byLine.map(([n, a, b]) => [n, b, `${faDigits(a)} تماس`, b < 80 ? "bar-warn" : ""]), pctFmt)); if (x.club) out.push(barChart("اعضای باشگاه هر سطح", x.club.tiers)); }
  if (t === "internal") { const x = reports.internalOps({ tasks, internal }); out.push(barChart("کار عقب‌افتادهٔ هر نفر", x.byPerson.filter(p => p.overdue).map(p => [staffName(p.key), p.overdue]))); }
  return out;
};
{
  const base = renderMgmtReports;
  renderMgmtReports = function (root) {
    base(root);
    const r = { from: repState.preset === "all" ? "" : repState.from, to: repState.preset === "all" ? "" : repState.to };
    const grid = el("div", undefined, "chart-grid"); try { grid.append(...repChartsFor(repState.tab, r)); } catch (e) { console.warn(e); }
    const after = root.querySelector(".report-insights") || root.querySelector(".demo-metrics"); if (after && grid.children.length) after.after(grid);
  };
}

// ── جمع‌بندی بنچمارک ─────────────────────────────────────────
const bnum = v => { const n = Number(String(v ?? "").replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[,٬\s]/g, "")); return Number.isFinite(n) && String(v).trim() !== "" ? n : null; };
function benchmarkSummary(data) {
  // سرستون این شیت ردیف سوم است؛ اگر سرور ردیف اول را سرستون گرفته، ردیف سرستون واقعی پیدا می‌شود.
  const tab = (name, key) => { const t = data.tabs.find(x => x.name.trim() === name); if (!t) return null; if (t.columns.some(c => String(c).trim() === key)) return t; const i = t.rows.findIndex(r => r.some(c => String(c).trim() === key)); return i < 0 ? t : { name: t.name, columns: t.rows[i].map(c => String(c).trim()), rows: t.rows.slice(i + 1) }; };
  const reg = tab("ثبت بنچ‌مارک", "رقیب / پزشک"), own = tab("ارزیابی کلینیک", "اسلیو مبنا"), market = tab("شاخص‌های بازار", "ماه");
  if (!reg) return null;
  const col = (t, name) => t.columns.findIndex(c => String(c).trim() === name);
  const rows = reg.rows.map(r => ({ who: r[col(reg, "رقیب / پزشک")], period: r[col(reg, "دوره")], sleeve: bnum(r[col(reg, "اسلیو مبنا")]), mini: bnum(r[col(reg, "مینی‌بای‌پس مبنا")]), ins: String(r[col(reg, "وضعیت بیمه")] || ""), inst: String(r[col(reg, "اقساط")] || ""), invoice: String(r[col(reg, "فاکتور")] || ""), hosp: String(r[col(reg, "نوع بیمارستان")] || ""), quality: bnum(r[col(reg, "امتیاز کل کیفی")]) })).filter(x => x.who);
  // آخرین ثبت هر رقیب
  const latest = [...rows.reduce((m, x) => m.set(x.who, x), new Map()).values()].filter(x => x.sleeve);
  const prices = latest.map(x => x.sleeve).sort((a, b) => a - b), q = p => prices[Math.min(prices.length - 1, Math.floor(p * prices.length))];
  const t1 = q(1 / 3), t2 = q(2 / 3), tier = v => v <= t1 ? "اقتصادی" : v <= t2 ? "متوسط" : "گران";
  let ours = null; if (own) { const last = own.rows.filter(r => bnum(r[col(own, "اسلیو مبنا")])).at(-1); if (last) ours = { sleeve: bnum(last[col(own, "اسلیو مبنا")]), quality: bnum(last[col(own, "امتیاز کل کیفی")]), ins: String(last[col(own, "وضعیت بیمه")] || ""), inst: String(last[col(own, "اقساط")] || "") }; }
  const has = s => ["دارد", "مشروط"].includes(String(s).trim());
  const groups = ["اقتصادی", "متوسط", "گران"].map(g => { const xs = latest.filter(x => tier(x.sleeve) === g); const avg = k => xs.filter(x => x[k] != null).reduce((a, x, _, arr) => a + x[k] / arr.length, 0); return { g, n: xs.length, sleeve: avg("sleeve"), quality: avg("quality"), ins: xs.filter(x => has(x.ins)).length, inst: xs.filter(x => has(x.inst)).length }; });
  const insights = [];
  if (ours?.sleeve) { const below = prices.filter(p => p < ours.sleeve).length; insights.push(`قیمت اسلیو ما در دستهٔ «${tier(ours.sleeve)}» است؛ ${faDigits(Math.round(below * 100 / prices.length))}٪ رقبا ارزان‌ترند.`); }
  if (!ours?.sleeve) insights.push("قیمت اسلیو خود کلینیک در تب «ارزیابی کلینیک» شیت بنچمارک ثبت نشده؛ جایگاه ما در بازار محاسبه نمی‌شود. آن را پر کنید.");
  const threats = latest.filter(x => ours?.sleeve && x.sleeve < ours.sleeve && (x.quality ?? 0) >= (ours.quality ?? 0)); if (threats.length) insights.push(`${faDigits(threats.length)} رقیب هم ارزان‌تر و هم با امتیاز کیفی برابر یا بالاتر از ما هستند (تهدید اصلی).`);
  const insShare = Math.round(latest.filter(x => has(x.ins)).length * 100 / Math.max(1, latest.length)), instShare = Math.round(latest.filter(x => has(x.inst)).length * 100 / Math.max(1, latest.length));
  insights.push(`${faDigits(insShare)}٪ رقبا بیمه و ${faDigits(instShare)}٪ اقساط دارند${ours ? `؛ ما: بیمه «${ours.ins || "—"}»، اقساط «${ours.inst || "—"}»` : ""}.`);
  if (instShare < 30) insights.push("اقساط در بازار کم است؛ اقساط می‌تواند مزیت رقابتی ما باشد.");
  let trend = null; if (market) { const mr = market.rows.filter(r => bnum(r[col(market, "میانگین اسلیو رقبا (میلیون تومان)")])); trend = mr.map(r => [String(r[col(market, "ماه")]), bnum(r[col(market, "میانگین اسلیو رقبا (میلیون تومان)")]), bnum(r[col(market, "معادل دلاری اسلیو رقبا ($)")])]); const lastT = trend.at(-1), firstT = trend[0]; if (trend.length > 1 && firstT[2] && lastT[2]) insights.push(`میانگین اسلیو رقبا به دلار از ${faDigits(Math.round(firstT[2]))} به ${faDigits(Math.round(lastT[2]))} دلار رسیده است${lastT[2] < firstT[2] ? " (قیمت واقعی بازار پایین آمده)" : ""}.`); }
  return { latest, groups, ours, insights, trend, tier };
}
function renderBenchmarkSummary(data) {
  const s = benchmarkSummary(data); if (!s) return;
  const host = byId("benchmark-tabs"); if (!host) return;
  const sec = el("section", undefined, "panel benchmark-summary"); sec.append(el("h3", "جمع‌بندی بنچمارک"));
  const ul = el("ul"); for (const t of s.insights) ul.append(el("li", t)); const ins = el("div", undefined, "report-insights"); ins.append(el("h3", "نتیجه‌گیری"), ul); sec.append(ins);
  const grid = el("div", undefined, "chart-grid");
  grid.append(barChart("قیمت اسلیو رقبا (میلیون تومان، آخرین ثبت)", s.latest.slice().sort((a, b) => a.sleeve - b.sleeve).map(x => [x.who, x.sleeve, s.tier(x.sleeve), s.ours?.sleeve && x.sleeve < s.ours.sleeve ? "bar-warn" : ""]), { mark: s.ours?.sleeve ? { label: "اسلیو ما", value: s.ours.sleeve } : null }));
  if (s.trend?.length) grid.append(barChart("روند میانگین اسلیو رقبا (میلیون تومان)", s.trend.map(([m, v, usd]) => [m, v, usd ? `${faDigits(Math.round(usd))} دلار` : ""])));
  sec.append(grid);
  const t = el("table", undefined, "bt-table"), head = el("tr"); for (const h of ["دستهٔ قیمت", "تعداد رقیب", "میانگین اسلیو", "میانگین امتیاز کیفی", "بیمه‌دار", "اقساط‌دار"]) head.append(el("th", h)); const th = el("thead"); th.append(head); t.append(th); const tb = el("tbody");
  for (const g of s.groups) { const tr = el("tr"); for (const c of [g.g, faDigits(g.n), faDigits(Math.round(g.sleeve)), faDigits(g.quality.toFixed(1)), faDigits(g.ins), faDigits(g.inst)]) tr.append(el("td", c)); tb.append(tr); }
  t.append(tb); const wrap = el("div", undefined, "list-table"); wrap.append(t); sec.append(wrap);
  host.prepend(sec);
}
{
  const base = renderBenchmark;
  renderBenchmark = function (data) { base(data); try { renderBenchmarkSummary(data); } catch (e) { console.warn("benchmark summary", e); } };
}
