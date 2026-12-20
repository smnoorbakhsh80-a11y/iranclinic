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

// ───── پایش هفتگی خودکار (درخواست مدیر ۱۴۰۵/۰۹/۲۸): هر شنبه پنل خودش قیف را با هدف ماه می‌سنجد،
// درصد پیشرفت هر مرحله را می‌گوید و هر جای قیف که عقب افتاده (سهم هدف یا نرخ تبدیل سند) هشدار می‌دهد.
// گزارش یک بار در هفته ساخته و ذخیره می‌شود؛ هشدار به مدیر و بازاریابی در «امروز من» می‌رود. فقط شمارش، بدون نام بیمار.
const SP_STAGES = [["leads", "لید جراحی"], ["appts", "نوبت مطب"], ["came", "حضور در مطب"], ["done", "عمل چاقی"]];
const SP_CONV = [["appts", "leads", SP_RATES.leadToAppt, "نوبت از لید"], ["came", "past", SP_RATES.attend, "حضور از نوبت"], ["done", "came", SP_RATES.visitToSurgery, "عمل از ویزیت"]];
function spCounts(from, to) {
  const st = demo.state, inR = d => !!d && d >= from && d <= to;
  const A = st.appointments.filter(a => inR(a.date) && a.status !== "cancelled" && (a.service || "surgery") === "surgery");
  return {
    leads: st.leads.filter(l => inR(String(l.receivedDate || "").slice(0, 10)) && (l.service || "surgery") === "surgery").length,
    appts: A.length, past: A.filter(a => a.date < todayISO).length, came: A.filter(a => a.status === "arrived").length,
    done: st.surgeries.filter(s => s.status === "completed" && PERF_OBESITY.includes(s.type) && inR(s.actualDate || s.date)).length,
  };
}
const spWeekStart = iso => addDays(iso, -persianWeekday(iso));
function spWeekReport(today = todayISO) {
  const month = sheetDate(today).slice(0, 7), mStart = jalaliMonthStart(today), wEnd = addDays(spWeekStart(today), -1), wStart = addDays(wEnd, -6);
  const t = spObesityTarget(month), need = t ? { done: t.v, came: Math.round(t.v / SP_RATES.visitToSurgery), appts: Math.round(t.v / SP_RATES.visitToSurgery / SP_RATES.attend) } : null;
  if (need) need.leads = Math.round(need.appts / SP_RATES.leadToAppt);
  const mtd = spCounts(mStart, addDays(today, -1)), week = spCounts(wStart, wEnd), mDays = jalaliMonthDays(mStart).length;
  const stages = SP_STAGES.map(([k, name]) => {
    const goal = need?.[k] || 0, p = goal ? targetPace(month, mtd[k], goal) : null, ratio = p ? (p.share ? mtd[k] / p.share : 1) : null, wGoal = goal ? goal * 7 / mDays : 0;
    return { k, name, goal, done: mtd[k], pct: goal ? Math.round(100 * mtd[k] / goal) : null, ratio, band: perfBand(ratio), week: week[k], weekGoal: wGoal ? Math.round(wGoal * 10) / 10 : null, weekBand: wGoal ? perfBand(week[k] / wGoal) : "" };
  });
  const conv = SP_CONV.map(([a, b, target, name]) => { const base = mtd[b], rate = base >= PERF_MIN_N ? mtd[a] / base : null; return { name, target, rate, band: rate == null ? "" : perfBand(rate / target), n: base }; });
  const alerts = [];
  for (const x of stages) if (x.band === "red" || x.band === "amber") alerts.push({ band: x.band, text: `${x.name}: ${faDigits(x.done)} از ${faDigits(x.goal)} (${faDigits(x.pct)}٪ هدف ماه)؛ ${x.band === "red" ? "زیر ۷۰٪" : "۷۰ تا ۸۰٪"} سهم تا امروز` });
  for (const c of conv) if (c.band === "red" || c.band === "amber") alerts.push({ band: c.band, text: `نرخ ${c.name}: ${faDigits(Math.round(100 * c.rate))}٪؛ هدف سند ${faDigits(Math.round(100 * c.target * 10) / 10).replace(".", "٫")}٪` });
  // گلوگاه: مرحله‌ای از قیف که نرخ تبدیلش بیشترین فاصله را با سند دارد
  const worst = conv.filter(c => c.rate != null).sort((a, b) => a.rate / a.target - b.rate / b.target)[0];
  const bottleneck = worst && worst.rate / worst.target < PERF_BAND.green ? worst.name : "";
  const overall = stages.find(x => x.k === "done");
  return { id: wStart, month, from: wStart, to: wEnd, at: new Date().toISOString(), hasTarget: !!t, progress: overall.pct, band: overall.band, stages, conv, alerts, bottleneck };
}
// ───── تحلیل هفتگی: از عددها به نتیجه‌گیری و تصمیم (درخواست مدیر ۱۴۰۵/۰۹/۲۹: گزارش نباید فقط عدد و نمودار باشد)
// هر تصمیم: سطح (فوری، مهم، پیشنهاد، خوب)، عنوان، چرا (شاهد با چند عدد)، اقدام پیشنهادی و مسئول.
function spChannelStats(month) {
  const mi = SP_MONTHS.indexOf(month); if (mi < 0 || typeof ads !== "object") return [];
  const camps = ads.data.list.filter(a => a.goal === "جراحی" && a.costRial > 0);
  const spend = a => { let n = 0, inside = 0; for (let d = a.start; d <= a.end; d = addDays(d, 1)) { n++; if (spInMonth(d, month)) inside++; } return n ? a.costRial * inside / n : 0; };
  return SP_CHANNELS.filter(([, , methods]) => methods.length).map(([name, budget, methods]) => {
    const mine = camps.filter(a => methods.includes(a.method)).map(a => ({ a, s: spend(a) })).filter(x => x.s > 0), s = mine.reduce((t, x) => t + x.s, 0);
    const perf = mine.map(x => ads.performance(x.a, demo.state)), leads = perf.reduce((t, p) => t + p.leads, 0), surg = perf.reduce((t, p) => t + p.surgery, 0);
    return { name, budget: budget[mi] * 1e7, spend: s, leads, surg, cac: surg ? s / surg : null };
  });
}
const SP_OWNER = { leads: "بازاریابی", appts: "سرپرست کال‌سنتر", came: "پذیرش و کال‌سنتر", done: "هماهنگی عمل و پزشک" };
const SP_FIX = {
  "نوبت از لید": ["لید به نوبت تبدیل نمی‌شود", "سرپرست کال‌سنتر", "سه کار این هفته: تماس اول همهٔ لیدهای تازه تا ۲۴ ساعت، شنیدن ده تماس بی‌نتیجه برای پیدا کردن اعتراض تکراری، و بازنویسی همان بخش اسکریپت. اگر کیفیت لید یک منبع پایین است، بودجه‌اش را به منبع بهتر ببرید."],
  "حضور از نوبت": ["نوبت‌ها به حضور نمی‌رسد", "پذیرش و کال‌سنتر", "تماس تأیید یک روز پیش از نوبت را اجباری کنید و نوبت را حداکثر تا سه روز بعد بدهید. پیامک یادآوری ۲۴ و ۲ ساعته آماده است اما هنوز آزمایشی است؛ روشن کردنش تصمیم شماست."],
  "عمل از ویزیت": ["ویزیت به عمل تبدیل نمی‌شود", "هماهنگی عمل و پزشک", "هر ویزیتِ بدون تصمیم تا ۴۸ ساعت پیگیری شود و دلیل نه گفتن ثبت شود. اگر هزینه دلیل اصلی است، شرایط پرداخت روشن‌تر گفته شود؛ اگر ترس است، محتوای رفع ترس و روایت بیماران پیش از ویزیت فرستاده شود."],
};
function spAnalyze(r, month = r.month) {
  const out = [], add = (level, title, why, act, owner) => out.push({ level, title, why, act, owner });
  const done = r.stages.find(x => x.k === "done"), leads = r.stages.find(x => x.k === "leads");
  let summary;
  if (!r.hasTarget) {
    summary = "برای این ماه هدف عمل چاقی ثبت نشده است؛ بدون هدف نمی‌شود گفت قیف جلو است یا عقب. فقط نرخ‌های تبدیل با سند سنجیده شد.";
    add("high", "هدف عمل این ماه ثبت نشده است", "پایش پیشرفت، پیش‌بینی پایان ماه و هشدار عقب‌ماندگی همه به هدف ماه وابسته‌اند.", "در صفحهٔ «هدف‌ها» هدف عمل چاقی این ماه را ثبت کنید؛ برای دی تا اسفند عددهای سند آماده است.", "مدیر");
  } else {
    const p = targetPace(month, done.done, done.goal), fc = p?.forecast ?? done.done, gap = done.goal - fc;
    const weeksLeft = p ? Math.max(1, Math.ceil((p.total - p.passed) / 6)) : 1;
    summary = `تا امروز ${faDigits(done.pct ?? 0)}٪ هدف عمل ماه انجام شده است و با همین روند، ماه با حدود ${faDigits(fc)} عمل بسته می‌شود؛ هدف ${faDigits(done.goal)} است.`;
    if (gap > 0) {
      const extraLeads = Math.ceil(gap / (SP_RATES.leadToAppt * SP_RATES.attend * SP_RATES.visitToSurgery) / weeksLeft);
      summary += ` برای جبران ${faDigits(gap)} عمل کسری، با نرخ‌های سند در هر هفتهٔ باقی‌مانده حدود ${faDigits(extraLeads)} لید جراحی بیشتر لازم است، یا باید نرخ گلوگاه بالا برود.`;
      if (done.band === "red" || done.band === "amber") add(done.band === "red" ? "high" : "mid", "هدف عمل ماه در خطر است", `پیش‌بینی پایان ماه ${faDigits(fc)} عمل در برابر هدف ${faDigits(done.goal)}؛ کسری ${faDigits(gap)} عمل.`, r.bottleneck ? `اول گلوگاه «${r.bottleneck}» را درست کنید؛ هر درصد بهبود در آن، بدون خرج تبلیغ بیشتر، عمل اضافه می‌دهد. اگر تا پایان هفتهٔ بعد بهتر نشد، بودجهٔ ذخیرهٔ پلن ب را باز کنید.` : `هفته‌ای حدود ${faDigits(extraLeads)} لید بیشتر لازم است؛ بودجهٔ ذخیرهٔ پلن ب را روی کانالی که کمترین هزینهٔ هر عمل را دارد خرج کنید.`, "مدیر و بازاریابی");
    } else summary += " اگر روند حفظ شود، هدف ماه می‌رسد.";
  }
  // گلوگاه نرخ تبدیل
  for (const c of r.conv) if (c.band === "red" || c.band === "amber") {
    const [title, owner, act] = SP_FIX[c.name] || [`نرخ ${c.name} پایین است`, "مدیر", "دلیل را با مسئول همان مرحله بررسی کنید."];
    add(c.band === "red" ? "high" : "mid", title, `نرخ ${c.name} این ماه ${faDigits(Math.round(100 * c.rate))}٪ است؛ سند ${faDigits(String(Math.round(c.target * 1000) / 10).replace(".", "٫"))}٪ فرض کرده است${r.bottleneck === c.name ? " و این بزرگ‌ترین فاصلهٔ قیف است" : ""}.`, act, owner);
  }
  // حجم لید: لید کم اما تبدیل سالم
  const leadConv = r.conv.find(c => c.name === "نوبت از لید");
  if (leads && (leads.band === "red" || leads.band === "amber") && !(leadConv && (leadConv.band === "red" || leadConv.band === "amber")))
    add(leads.band === "red" ? "high" : "mid", "حجم لید کم است، نه کیفیت تبدیل", `لید جراحی ${faDigits(leads.done)} از ${faDigits(leads.goal)} (${faDigits(leads.pct ?? 0)}٪ هدف ماه)، اما تبدیل لید به نوبت در محدودهٔ سند است.`, "مشکل از ورودی قیف است: بودجهٔ ذخیرهٔ پلن ب، وبینار و یادآوری کد معرف به بیماران عمل‌شده را همین هفته فعال کنید. خرج روی کانال‌هایی که لیدشان نوبت نمی‌گیرد را کم کنید.", "بازاریابی");
  // کانال‌ها
  const ch = spChannelStats(month), elapsed = targetPace(month, 1, 1)?.passed || 0;
  for (const c of ch) {
    if (c.cac && c.cac > SP_CAC_CAP) add("high", `هزینهٔ هر عمل «${c.name}» بالای سقف است`, `هر عمل از این کانال ${spMil(c.cac)} تمام شده؛ سقف سند ${spMil(SP_CAC_CAP)} است.`, `بودجهٔ باقی‌ماندهٔ «${c.name}» را نصف کنید و به کانالی با هزینهٔ کمتر ببرید تا دلیلش روشن شود.`, "بازاریابی");
    else if (c.spend > c.budget * 1.1) add("mid", `خرج «${c.name}» از بودجه گذشته است`, `خرج ${spMil(c.spend)} در برابر بودجهٔ ${spMil(c.budget)}.`, "تا پایان ماه کمپین تازه روی این کانال باز نشود، مگر با تأیید شما.", "بازاریابی");
    else if (c.spend && !c.surg && elapsed > 10) add("mid", `«${c.name}» خرج کرده اما عملی نداده است`, `${spMil(c.spend)} خرج و ${faDigits(c.leads)} لید، بدون عمل.`, "لیدهای این کانال را با کال‌سنتر مرور کنید؛ اگر تا دو هفتهٔ دیگر نوبتی نگرفتند، کانال را متوقف کنید.", "بازاریابی");
  }
  const best = ch.filter(c => c.cac).sort((a, b) => a.cac - b.cac)[0];
  if (best && out.some(x => x.level === "high")) add("low", `ارزان‌ترین کانال عمل: «${best.name}»`, `هر عمل از این کانال ${spMil(best.cac)} تمام شده است.`, "اگر پول اضافه خرج می‌کنید، اول همین کانال را تقویت کنید.", "بازاریابی");
  // محتوا
  const mi = SP_MONTHS.indexOf(month);
  if (mi >= 0 && elapsed > 7) {
    const planned = SP_CONTENT.reduce((t, [, pl]) => t + pl[mi], 0), published = Object.values(spPlan().content?.[month] || {}).reduce((t, v) => t + (v || 0), 0), share = planned * (targetPace(month, 1, 1)?.passed || 0) / (targetPace(month, 1, 1)?.total || 1);
    if (share >= 3 && published < share * 0.7) add("mid", "برنامهٔ محتوا عقب است", `${faDigits(published)} پست منتشر شده؛ تا امروز باید حدود ${faDigits(Math.round(share))} پست از ${faDigits(planned)} پست ماه منتشر می‌شد.`, "ستون «رفع ترس و اعتراض» و «روایت تحول بیمار» را جلو بیندازید؛ این دو مستقیم به تبدیل ویزیت به عمل کمک می‌کنند.", "تیم محتوا");
  }
  if (!out.some(x => x.level === "high" || x.level === "mid")) add("good", "قیف در مسیر هدف است", "هیچ مرحله‌ای زیر ۸۰٪ سهم امروز یا نرخ سند نیست.", "روال فعلی را نگه دارید و بودجهٔ ذخیره را دست نزنید.", "مدیر");
  const order = { high: 0, mid: 1, low: 2, good: 3 };
  out.sort((a, b) => order[a.level] - order[b.level]);
  const urgent = out.filter(x => x.level === "high").length;
  if (urgent) summary += ` ${faDigits(urgent)} تصمیم فوری این هفته لازم است.`;
  return { summary, decisions: out };
}
function spDecisionList(list) {
  const ol = el("ol", undefined, "hr-insight-list sp-decisions");
  for (const x of list) {
    const [band, label] = HR_LEVEL[x.level], li = el("li", undefined, `lvl-${x.level}`), head = el("div", undefined, "hr-insight-head");
    head.append(perfFlag(band, label), el("strong", x.title)); if (x.owner) head.append(el("span", `مسئول: ${x.owner}`, "sp-owner"));
    li.append(head, el("p", x.why, "hr-insight-why")); const a = el("p", undefined, "hr-insight-act"); a.append(el("b", "تصمیم پیشنهادی: "), document.createTextNode(x.act)); li.append(a); ol.append(li);
  }
  return ol;
}

function spWeekRun(force = false) {
  const plan = spPlan(); plan.weekly ||= {};
  const id = addDays(spWeekStart(todayISO), -7);
  if (plan.weekly[id] && !force) return plan.weekly[id];
  const r = spWeekReport(); Object.assign(r, spAnalyze(r)); plan.weekly[id] = r;
  const urgent = r.decisions.filter(x => x.level === "high").length, top = r.decisions[0];
  const title = r.hasTarget ? `تحلیل هفتگی استراتژی: ${faDigits(r.progress ?? 0)}٪ هدف عمل ماه${urgent ? ` · ${faDigits(urgent)} تصمیم فوری` : ""}` : "تحلیل هفتگی استراتژی: هدف عمل این ماه ثبت نشده";
  const sub = top ? `${top.title}؛ ${top.act}`.slice(0, 220) : "قیف در مسیر هدف است";
  for (const to of ["role:manager", "unit:marketing"]) {
    const aid = `sp-week-${id}-${to.split(":")[0]}`;
    internal.autoAlerts = internal.autoAlerts.filter(x => x.id !== aid);
    internal.autoAlerts.push({ id: aid, to, title, sub, view: "strategyplan", kind: "auto", job: "strategy_weekly", at: r.at, status: "open" });
  }
  if (typeof storeSoon === "function") storeSoon();
  return r;
}
// هر بار که مدیر یا بازاریابی پنل را باز می‌کند و گزارش این هفته ساخته نشده، ساخته می‌شود.
(function spWeekSchedule() {
  const ok = () => typeof storeState === "object" && storeState.ready && (targetsIsManager() || (typeof myUnit === "function" && myUnit() === "marketing"));
  let tries = 0; const t = setInterval(() => { if (++tries > 200) return clearInterval(t); if (!ok()) return; clearInterval(t); try { spWeekRun(); } catch { /* داده هنوز کامل نیست؛ با باز کردن صفحه دوباره ساخته می‌شود */ } }, 3000);
})();
function spWeekBox() {
  const box = hrSectionBox("sp-week", "تحلیل هفتگی خودکار", "هر شنبه پنل خودش قیف، کانال‌ها و محتوا را با هدف ماه و سند می‌سنجد، نتیجه می‌گیرد و تصمیم پیشنهاد می‌دهد. جمع‌بندی برای مدیر و بازاریابی در «امروز من» می‌آید.");
  const plan = spPlan(); plan.weekly ||= {};
  const r = spWeekRun(), pct = v => v == null ? "—" : `${faDigits(v)}٪`;
  if (!r.decisions) Object.assign(r, spAnalyze(r));
  box.append(el("p", `هفتهٔ ${dayLabel(r.from)} تا ${dayLabel(r.to)} · ماه ${faDigits(r.month)}`, "sp-week-head"));
  box.append(el("h4", "نتیجه‌گیری"), el("p", r.summary, "sp-summary"), el("h4", "تصمیم‌های پیشنهادی"), spDecisionList(r.decisions));
  const nums = el("details", undefined, "sp-numbers"); nums.append(el("summary", "عددهای پشتیبان این تحلیل")); box.append(nums);
  const labels = ["مرحله", "هدف ماه", "انجام تا امروز", "پیشرفت ماه", "وضعیت نسبت به سهم امروز", "هفتهٔ گذشته / لازم در هفته"];
  nums.append(spTable(labels, r.stages.map(x => hrRow([x.name, x.goal ? faDigits(x.goal) : "—", faDigits(x.done), pct(x.pct), x.band ? perfFlag(x.band, LIVE_BAND_TEXT[x.band]) : perfFlag("", r.hasTarget ? "—" : "بدون هدف"),
    `${faDigits(x.week)} / ${x.weekGoal == null ? "—" : faDigits(String(x.weekGoal).replace(".", "٫"))}`], labels, x.band ? `band-${x.band}` : "")), "sp-week"));
  const cl = ["نرخ تبدیل", "هدف سند", "واقعی این ماه", "وضعیت"];
  nums.append(spTable(cl, r.conv.map(c => hrRow([c.name, `${faDigits(String(Math.round(c.target * 1000) / 10).replace(".", "٫"))}٪`, c.rate == null ? `کمتر از ${faDigits(PERF_MIN_N)} مورد` : `${faDigits(Math.round(100 * c.rate))}٪`, c.band ? perfFlag(c.band, LIVE_BAND_TEXT[c.band]) : perfFlag("", "نمونه کم")], cl, c.band ? `band-${c.band}` : "")), "sp-conv"));
  const al = el("ul", undefined, "sp-alerts");
  if (r.bottleneck) { const li = el("li", undefined, "band-red"); li.append(el("strong", "گلوگاه قیف: "), el("span", `${r.bottleneck}؛ بیشترین فاصله با نرخ سند. پلن ب همین مرحله را اول اجرا کنید.`)); al.append(li); }
  for (const a of r.alerts) al.append(el("li", a.text, `band-${a.band}`));
  if (!al.children.length) al.append(el("li", r.hasTarget ? "همهٔ مرحله‌های قیف در مسیر هدف‌اند." : "برای سنجش پیشرفت، هدف عمل چاقی این ماه را در صفحهٔ هدف‌ها ثبت کنید.", "muted"));
  nums.append(al);
  const hist = Object.values(plan.weekly).sort((a, b) => b.from.localeCompare(a.from)).slice(0, 8), hl = ["هفته", "پیشرفت هدف عمل", "تصمیم اصلی آن هفته"];
  if (hist.length > 1) box.append(el("h4", "هفته‌های قبل"), spTable(hl, hist.map(h => hrRow([`${dayLabel(h.from)} تا ${dayLabel(h.to)}`, h.hasTarget ? pct(h.progress) : "بدون هدف", h.decisions?.[0]?.title || h.bottleneck || "—"], hl, h.band ? `band-${h.band}` : "")), "sp-week-history"));
  box.append(action("سنجش دوباره با دادهٔ امروز", () => { spWeekRun(true); renderStrategyPlan(); message("strategyplan-status", "پایش هفتگی دوباره سنجیده شد."); }, "text-button sp-week-rerun"));
  return box;
}

function renderStrategyPlan() {
  const root = byId("strategyplan-root"); if (!root) return; root.replaceChildren();
  const months = [...new Set([hrMonthNow(), ...SP_MONTHS])], month = spState.month = months.includes(spState.month) ? spState.month : months[0];
  const sel = el("select"); sel.id = "sp-month"; options(sel, months.map(m => ({ id: m, name: faDigits(m) })), month); sel.addEventListener("change", () => { spState.month = sel.value; renderStrategyPlan(); });
  const bar = el("div", undefined, "sp-bar"); bar.append(labelled("ماه", sel)); root.append(bar);
  try { root.append(spWeekBox()); } catch (e) { root.append(el("p", `پایش هفتگی ساخته نشد: ${e.message}`, "data-message warning")); }
  for (const f of [spFunnel, spChannels, spWeekly, spContent, spReferrals]) { try { root.append(f(month)); } catch (e) { root.append(el("p", `بخشی ساخته نشد: ${e.message}`, "data-message warning")); } }
}
document.addEventListener("clinic:view", e => { if (e.detail === "strategyplan") renderStrategyPlan(); });
