"use strict";
// برنامهٔ استراتژی دی تا اسفند ۱۴۰۵ در پنل (فاز D بریف ۱۴۰۵/۰۹/۲۸، بند ۲۰): قیف معکوس، بودجه و بازده هر کانال،
// شاخص هفتگی هر لاین، برنامهٔ محتوای ماه و کارت معرف. عددها از سند v2.5؛ مبلغ‌های سند میلیون تومان‌اند.
// سؤال‌های قرمز سند (بخش ۱۴) حدس زده نمی‌شوند: هدیهٔ کارت معرف تا تصمیم سؤال ۴ فقط «منتظر تصمیم» است.

const SP_RATES = { visitToSurgery: 0.65, attend: 0.55, leadToAppt: 0.175 };
// بودجهٔ جراحی چاقی هر کانال (دی، بهمن، اسفند؛ میلیون تومان) و روش‌های متناظر در «تبلیغات»
const SP_CHANNELS = [
  ["ارجاع و باشگاه مشتریان", [35, 35, 40], ["ارجاع بیماران و پزشکان"]], ["پیامک و واتساپ", [5, 5, 5], ["پیامک", "واتساپ و تلگرام"]],
  ["دایرکتوری‌ها", [40, 40, 40], ["دایرکتوری"]], ["وبینار", [15, 15, 15], ["رویداد و همایش"]], ["سئو و مقالات", [90, 90, 90], ["سئو و وب‌سایت"]],
  ["رپورتاژ و بک‌لینک", [15, 15, 15], []], ["گوگل ادز و تبلیغات سایت", [70, 85, 110], ["گوگل ادز"]], ["اینفلوئنسر", [100, 300, 100], ["اینفلوئنسر"]], ["ذخیرهٔ پلن ب", [40, 40, 40], []],
];
const SP_MONTHS = ["1405/10", "1405/11", "1405/12"];
const SP_CAC_CAP = 35e7; // سقف هزینهٔ هر عمل از کانال پولی: ۳۵ میلیون تومان
// ستون‌های محتوای جراحی چاقی (تعداد پست دی، بهمن، اسفند)
const SP_CONTENT = [
  ["تغذیه و کنترل وزن", [4, 4, 3]], ["روایت تحول بیمار و رضایت پس از عمل", [3, 4, 3]], ["رفع ترس و اعتراض", [3, 2, 3]], ["آموزش تخصصی دکتر با قالب «عدد بفرست»", [2, 1, 1]],
  ["روایت جلسهٔ مشاورهٔ پیش از جراحی", [1, 1, 1]], ["آمپول برای شاخص زیر ۳۲", [1, 1, 1]], ["بیمه، اقساط و شرایط پرداخت", [0, 1, 1]], ["وبینار و کمپین", [2, 2, 3]], ["کولب و اینفلوئنسر", [0, 2, 1]],
];
const spState = { month: "" };

{
  const rep = ALL_HUBS.find(h => h.id === "reports");
  if (rep && !rep.v.includes("strategyplan")) { rep.v.splice(rep.v.indexOf("targets") + 1, 0, "strategyplan"); for (const g of rep.g || []) if (g[1].includes("targets")) g[1].splice(g[1].indexOf("targets") + 1, 0, "strategyplan"); }
  TAB_LABEL.strategyplan = "برنامهٔ استراتژی"; titles.strategyplan = "برنامهٔ استراتژی"; permViews.strategyplan = ["reports", "marketing"];
  if (typeof SUB_ICON === "object") SUB_ICON.strategyplan = "megaphone";
}
const spPlan = () => demo.state.strategyPlan ||= { content: {}, gifts: {} };
const spInMonth = (iso, month) => !!iso && sheetDate(String(iso).slice(0, 10)).slice(0, 7) === month;
const spMil = rial => `${faDigits(Math.round(rial / 1e7))} میلیون تومان`;
function spTable(head, rows, cls) { return hrTable(head, rows, cls); }
function spObesityTarget(month) { const t = demo.targetFor(month, "کلینیک", "تعداد عمل چاقی"); return t ? { v: t.value, from: t.status } : PERF_STRATEGY[month] ? { v: PERF_STRATEGY[month]["کلینیک|تعداد عمل چاقی"], from: "سند" } : null; }

function spFunnel(month) {
  const box = hrSectionBox("sp-funnel", "قیف معکوس جراحی چاقی", "از هدف عمل به عقب: ویزیت = عمل ÷ ۶۵٪، نوبت = ویزیت ÷ ۵۵٪ حضور، لید = نوبت ÷ ۱۷٫۵٪.");
  const t = spObesityTarget(month); if (!t) { box.append(el("p", "برای این ماه هدف عمل چاقی ثبت نشده است.", "muted")); return box; }
  const st = demo.state, visits = Math.round(t.v / SP_RATES.visitToSurgery), appts = Math.round(t.v / SP_RATES.visitToSurgery / SP_RATES.attend), leads = Math.round(appts / SP_RATES.leadToAppt); // گرد کردن مثل سند (۴۵ ← ۶۹ ← ۱۲۶ ← ۷۲۰)
  const L = st.leads.filter(l => spInMonth(l.receivedDate, month) && (l.service || "surgery") === "surgery"), A = st.appointments.filter(a => spInMonth(a.date, month) && a.status !== "cancelled" && (a.service || "surgery") === "surgery");
  const came = A.filter(a => a.status === "arrived").length, past = A.filter(a => a.date < todayISO).length, done = st.surgeries.filter(s => s.status === "completed" && PERF_OBESITY.includes(s.type) && spInMonth(s.actualDate || s.date, month)).length;
  const pct = (a, b) => b ? `${faDigits(Math.round(100 * a / b))}٪` : "—", labels = ["مرحله", "لازم برای هدف", "انجام تا امروز", "نرخ هدف", "نرخ واقعی", "وضعیت"];
  const row = (name, need, got, rateT, rateA) => { const p = targetPace(month, got, need), r = p ? (p.share ? got / p.share : 1) : null, b = perfBand(r);
    return hrRow([name, faDigits(need), faDigits(got), rateT, rateA, b ? perfFlag(b, LIVE_BAND_TEXT[b]) : perfFlag("", month > hrMonthNow() ? "ماه شروع نشده" : "—")], labels, b ? `band-${b}` : ""); };
  box.append(spTable(labels, [row("لید یکتا", leads, L.length, "—", "—"), row("نوبت مطب", appts, A.length, "۱۷٫۵٪ از لید", pct(A.length, L.length)), row("حضور در مطب", visits, came, "۵۵٪ از نوبت", pct(came, past)), row("عمل چاقی", t.v, done, "۶۵٪ از ویزیت", pct(done, came))], "sp-funnel"));
  box.append(el("p", `هدف عمل: ${faDigits(t.v)} (${t.from === "سند" ? "از سند؛ هنوز در هدف‌ها ثبت نشده" : `هدف ${t.from}`}).`, "muted"));
  return box;
}

function spChannels(month) {
  const box = hrSectionBox("sp-channels", "بودجه و بازده هر کانال جراحی چاقی", "هزینهٔ واقعی از «تبلیغات» (کمپین‌های با هدف جراحی، به نسبت روز در ماه). عمل هر کانال از لیدهای همان منبع در بازهٔ کمپین تا ۱۴ روز بعد. هشدار: هزینهٔ هر عمل بالای ۳۵ میلیون تومان یا خرج بیش از ۱۱۰٪ بودجه.");
  const mi = SP_MONTHS.indexOf(month); if (mi < 0) { box.append(el("p", "بودجهٔ کانال‌ها در سند برای دی تا اسفند است؛ ماه دیگری را انتخاب کنید.", "muted")); return box; }
  const camps = (typeof ads === "object" ? ads.data.list : []).filter(a => a.goal === "جراحی" && a.costRial > 0);
  const spend = a => { let n = 0, inside = 0; for (let d = a.start; d <= a.end; d = addDays(d, 1)) { n++; if (spInMonth(d, month)) inside++; } return n ? a.costRial * inside / n : 0; };
  const labels = ["کانال", "بودجهٔ سند", "خرج واقعی", "لید", "عمل", "هزینهٔ هر عمل", "وضعیت"]; let totB = 0, totS = 0, totSurg = 0;
  const rows = SP_CHANNELS.map(([name, budget, methods]) => {
    const b = budget[mi] * 1e7, mine = camps.filter(a => methods.includes(a.method)).map(a => ({ a, s: spend(a) })).filter(x => x.s > 0);
    const s = mine.reduce((t, x) => t + x.s, 0), perf = mine.map(x => ads.performance(x.a, demo.state)), leads = perf.reduce((t, p) => t + p.leads, 0), surg = perf.reduce((t, p) => t + p.surgery, 0), cac = surg ? s / surg : null;
    totB += b; totS += s; totSurg += surg;
    const warn = !methods.length ? "" : cac && cac > SP_CAC_CAP ? "هزینهٔ هر عمل بالای سقف" : s > b * 1.1 ? "خرج بیش از بودجه" : s && !surg && targetPace(month, 1, 1)?.passed > 10 ? "خرج بدون عمل" : "";
    const flag = !methods.length ? perfFlag("", "در تبلیغات روش جدا ندارد") : warn ? perfFlag("amber", warn) : s ? perfFlag("green", "در محدوده") : perfFlag("", "خرجی ثبت نشده");
    return hrRow([name, spMil(b), s ? spMil(s) : "—", faDigits(leads), faDigits(surg), cac ? spMil(cac) : "—", flag], labels, warn ? "band-amber" : "");
  });
  rows.push(hrRow(["جمع", spMil(totB), spMil(totS), "—", faDigits(totSurg), totSurg ? spMil(totS / totSurg) : "—", ""], labels, "hr-year"));
  box.append(spTable(labels, rows, "sp-channels"), el("p", "انتظار سند از کانال‌های قابل‌سنجش در دی: ۱۷ تا ۲۸ عمل؛ بقیه تا ۴۵ از اینستاگرام رایگان، تماس مستقیم و پیگیری.", "muted"));
  return box;
}

function spWeekly() {
  const box = hrSectionBox("sp-weekly", "شاخص‌های هفتگی هر لاین", "شش هفتهٔ اخیر، شنبه تا جمعه. قاعدهٔ سند: زیر ۷۰ تا ۸۰٪ سهم هفتگی هدف، چراغ قرمز و پلن ب.");
  const st = demo.state, start0 = addDays(todayISO, -persianWeekday(todayISO)), weeks = Array.from({ length: 6 }, (_, i) => addDays(start0, -7 * i));
  const tgt = spObesityTarget(hrMonthNow()), weekGoal = tgt ? tgt.v * 7 / 30 : null;
  const obesityDone = new Set(st.surgeries.filter(s => s.status === "completed" && PERF_OBESITY.includes(s.type)).map(s => st.cases.find(c => c.id === s.caseId)?.personId).filter(Boolean));
  const labels = ["هفته", "لید جراحی", "نوبت / حضور", "عمل چاقی", "لغو", "عمل درمانی", "مراجعهٔ آمپول", "زیبایی: کل / ارجاعی از چاقی"];
  const rows = weeks.map(w => {
    const e = addDays(w, 6), inW = d => d && d >= w && d <= e;
    const leads = st.leads.filter(l => inW(l.receivedDate) && (l.service || "surgery") === "surgery").length;
    const ap = st.appointments.filter(a => inW(a.date)), sap = ap.filter(a => (a.service || "surgery") === "surgery" && a.status !== "cancelled");
    const obes = st.surgeries.filter(s => s.status === "completed" && PERF_OBESITY.includes(s.type) && inW(s.actualDate || s.date)).length;
    const ther = st.surgeries.filter(s => s.status === "completed" && PERF_THERAPY.includes(s.type) && inW(s.actualDate || s.date)).length;
    const cancel = ap.filter(a => a.status === "cancelled").length + st.surgeries.filter(s => s.status === "cancelled" && inW(s.date)).length;
    const amp = ap.filter(a => a.service === "ampoule" && a.status === "arrived").length, beautyA = ap.filter(a => a.service === "beauty" && a.status === "arrived"), ref = beautyA.filter(a => obesityDone.has(a.personId)).length;
    const passed = e <= todayISO, b = weekGoal && passed ? perfBand(obes / weekGoal) : "";
    return hrRow([`${dayLabel(w)} تا ${dayLabel(e)}`, faDigits(leads), `${faDigits(sap.length)} / ${faDigits(sap.filter(a => a.status === "arrived").length)}`, b ? perfFlag(b, faDigits(obes)) : faDigits(obes), faDigits(cancel), faDigits(ther), faDigits(amp), `${faDigits(beautyA.length)} / ${faDigits(ref)}`], labels, b ? `band-${b}` : "");
  });
  box.append(spTable(labels, rows, "sp-weekly"));
  box.append(el("p", "دوز آمپول هنوز جدا از نوبت ثبت نمی‌شود؛ ستون آمپول مراجعهٔ حاضرشده است، پس قاعدهٔ «زیر ۳۰ دوز در هفته» روی آن اجرا نمی‌شود. برای درمانی، لید با نوع خدمت جدا نیست و قاعدهٔ «زیر ۸ لید» هم اجرا نمی‌شود.", "muted"));
  return box;
}

function spContent(month) {
  const box = hrSectionBox("sp-content", "برنامهٔ محتوای جراحی چاقی", "تعداد پست هر ستون محتوایی طبق سند؛ تیم محتوا تعداد منتشرشده را ثبت می‌کند. استوری: هر روز دست‌کم یک قاب با دعوت به ارسال قد و وزن، و استوری شاخص توده‌ی بدنی دست‌کم ۳ بار در هفته.");
  const mi = SP_MONTHS.indexOf(month); if (mi < 0) { box.append(el("p", "برنامهٔ محتوای سند برای دی تا اسفند است.", "muted")); return box; }
  const done = spPlan().content[month] ||= {}, labels = ["ستون محتوایی", "برنامه", "منتشرشده", "وضعیت"], inputs = [];
  const rows = SP_CONTENT.map(([name, plan]) => { const i = textInput(done[name] != null ? faDigits(done[name]) : "", 3); i.className = "qty-input"; i.dataset.pillar = name; i.setAttribute("aria-label", `منتشرشدهٔ ${name}`); inputs.push(i);
    const p = plan[mi], d = done[name] || 0, f = !p ? perfFlag("", "در این ماه برنامه ندارد") : d >= p ? perfFlag("green", "کامل") : perfFlag("", `${faDigits(p - d)} مانده`); return hrRow([name, faDigits(p), i, f], labels); });
  const total = SP_CONTENT.reduce((t, [, p]) => t + p[mi], 0), totalDone = SP_CONTENT.reduce((t, [n]) => t + (done[n] || 0), 0);
  rows.push(hrRow(["جمع", faDigits(total), faDigits(totalDone), ""], labels, "hr-year"));
  box.append(spTable(labels, rows, "sp-content"), action("ثبت تعداد منتشرشده", () => { try {
    for (const i of inputs) { const raw = normalizeDigits(i.value).trim(); if (raw === "") { delete done[i.dataset.pillar]; continue; } const n = Number(raw); if (!Number.isInteger(n) || n < 0 || n > 99) throw new Error("تعداد پست عدد صحیح ۰ تا ۹۹ است."); done[i.dataset.pillar] = n; }
    if (typeof storeSoon === "function") storeSoon(); renderStrategyPlan(); message("strategyplan-status", "برنامهٔ محتوا به‌روز شد."); } catch (e) { message("strategyplan-status", e.message, true); } }, "refresh-button sp-content-save"));
  return box;
}

// کارت معرف: کد = شمارهٔ پروندهٔ معرف که در فیلد «معرف» پذیرش یا کال‌سنتر نوشته می‌شود.
function spReferrals() {
  const st = demo.state, box = hrSectionBox("sp-referrals", "کارت معرف", "کد معرف همان شمارهٔ پروندهٔ معرف است که در فیلد «معرف» نوشته می‌شود. بعد از «عمل شده» فرد معرفی‌شده، هدیهٔ معرف آمادهٔ تأیید می‌شود.");
  const byFile = new Map(st.cases.filter(c => c.crmPatientId).map(c => [normalizeDigits(String(c.crmPatientId)), c]));
  const list = st.cases.filter(c => /\d{3,}/.test(normalizeDigits(String(c.emr?.identity?.referrer || "")))).map(c => {
    const code = normalizeDigits(String(c.emr.identity.referrer)).match(/\d{3,}/)[0], ref = byFile.get(code);
    const surg = st.surgeries.find(s => s.caseId === c.id && s.status === "completed"); return { c, code, ref, surg };
  });
  const gifts = spPlan().gifts, labels = ["معرفی‌شده", "کد معرف", "معرف", "عمل", "هدیه"];
  const rows = list.map(x => {
    const g = gifts[x.c.id]; let cell;
    if (!x.ref) cell = perfFlag("amber", "کد به پرونده‌ای نمی‌خورد");
    else if (!x.surg) cell = perfFlag("", "منتظر عمل");
    else if (g?.status === "approved") cell = perfFlag("green", `تأیید شد · ${g.by || ""}`);
    else cell = action("تأیید عمل برای هدیه", () => askThen({ title: "عمل فرد معرفی‌شده تأیید شود؟", body: "مبلغ و نوع هدیه هنوز تصمیم نشده است (سؤال ۴ سند). این تأیید فقط ثبت می‌کند که شرط هدیه برقرار شد؛ شارژ کیف پول دستی و بعد از تصمیم شماست.", ok: "تأیید", danger: false }, () => {
      gifts[x.c.id] = { status: "approved", referrerCase: x.ref.id, by: staffName(internal.me) || "مدیر", at: new Date().toISOString() }; if (typeof storeSoon === "function") storeSoon(); renderStrategyPlan(); }), "text-button");
    return hrRow([person(x.c.personId), faDigits(x.code), x.ref ? person(x.ref.personId) : "—", x.surg ? dayLabel(x.surg.actualDate || x.surg.date) : "—", cell], labels);
  });
  if (rows.length) box.append(spTable(labels, rows, "sp-referrals")); else box.append(el("p", "هنوز پرونده‌ای با کد معرف ثبت نشده است.", "muted"));
  box.append(el("p", "منتظر تصمیم شما (سؤال ۴ سند): چاپ ۱٬۰۰۰ کارت و هدیهٔ ۵ میلیون اعتبار برای معرف و ۲ جلسه مزوتراپی برای معرفی‌شده.", "data-message"));
  return box;
}

function renderStrategyPlan() {
  const root = byId("strategyplan-root"); if (!root) return; root.replaceChildren();
  const months = [...new Set([hrMonthNow(), ...SP_MONTHS])], month = spState.month = months.includes(spState.month) ? spState.month : months[0];
  const sel = el("select"); sel.id = "sp-month"; options(sel, months.map(m => ({ id: m, name: faDigits(m) })), month); sel.addEventListener("change", () => { spState.month = sel.value; renderStrategyPlan(); });
  const bar = el("div", undefined, "sp-bar"); bar.append(labelled("ماه", sel)); root.append(bar);
  for (const f of [spFunnel, spChannels, spWeekly, spContent, spReferrals]) { try { root.append(f(month)); } catch (e) { root.append(el("p", `بخشی ساخته نشد: ${e.message}`, "data-message warning")); } }
}
document.addEventListener("clinic:view", e => { if (e.detail === "strategyplan") renderStrategyPlan(); });
