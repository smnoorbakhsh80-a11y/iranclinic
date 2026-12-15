"use strict";
// گزارش‌های مدیریتی از دادهٔ خود پنل (نه شیت): هر بخش شاخص‌های تصمیم‌ساز + «نتیجه‌گیری» خودکار با آستانه‌ها.
// شاخص‌ها از گزارش‌های شیت‌ها و KPIها آمده: نرخ تبدیل منبع تا عمل، CPL/CAC (با هزینهٔ تبلیغات ماه)، حضور در نوبت،
// آمادگی قبل عمل، پایبندی پیگیری‌ها، رسیدن به تزریق چهارم، قیف و سود زیبایی، درآمد و هزینهٔ مراکز، مطالبات، باشگاه و تماس.
// هستهٔ بدون DOM بین BEGIN/END؛ آزمون: reports.test.cjs.

// BEGIN REPORTS MODEL
function createReports(src, today) {
  const { d } = src, st = d.state;
  const inR = (iso, r) => !!iso && (!r.from || iso >= r.from) && (!r.to || iso <= r.to);
  const day = x => String(x || "").slice(0, 10);
  const pct = (a, b) => b ? Math.round(a * 100 / b) : 0;
  const diffDays = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
  const isOb = t => /اسلیو|بای‌?پس|بایپس/.test(t || "");
  const costs = st.adCosts ||= {}; // {"1405-08": {"اینستاگرام": 123}} ریال
  // ۱. فروش و کال‌سنتر: هر منبع/مسئول تا عمل
  function sales(r) {
    const leads = st.leads.filter(l => inR(day(l.receivedDate || l.history?.[0]?.at), r));
    const booked = new Set(), arrived = new Set(), operated = new Set(), planned = new Set();
    const peopleByCase = new Map(st.cases.map(c => [c.id, c.personId]));
    for (const a of st.appointments) {
      booked.add(a.personId);
      if (a.status === "arrived") arrived.add(a.personId);
    }
    for (const s of st.surgeries) {
      if (!peopleByCase.has(s.caseId)) continue;
      const pid = peopleByCase.get(s.caseId);
      if (s.status !== "cancelled") planned.add(pid);
      if (s.status === "completed") operated.add(pid);
    }
    const row = list => {
      const people = [...new Set(list.map(l => l.personId))];
      const n = set => people.filter(id => set.has(id)).length;
      const books = n(booked), came = n(arrived), surgery = n(operated);
      return { leads: list.length, booked: books, came, planned: n(planned), surgery,
        conv: pct(surgery, list.length), bookRate: pct(books, list.length), showRate: pct(came, books) };
    };
    const by = key => Object.entries(leads.reduce((m, l) => ((m[l[key] || "نامشخص"] ||= []).push(l), m), {})).map(([k, v]) => ({ key: k, ...row(v) })).sort((a, b) => b.leads - a.leads);
    const ad = Object.entries(costs).filter(([m]) => !r.from || m >= r.from.slice(0, 7)).reduce((m, [, v]) => { for (const [k, x] of Object.entries(v)) m[k] = (m[k] || 0) + x; return m; }, {});
    const bySource = by("source").map(x => ({ ...x, cost: ad[x.key] || 0, cpl: ad[x.key] && x.leads ? Math.round(ad[x.key] / x.leads) : 0, cac: ad[x.key] && x.surgery ? Math.round(ad[x.key] / x.surgery) : 0 }));
    const followOverdue = st.salesFollowups.filter(f => f.status === "open" && day(f.dueAt) < today()).length;
    const total = row(leads), insights = [];
    if (leads.length && total.bookRate < 30) insights.push(["warn", `فقط ${total.bookRate}٪ لیدها نوبت گرفته‌اند؛ اسکریپت تماس اول و سرعت تماس را بررسی کنید.`]);
    if (total.booked && total.showRate < 60) insights.push(["warn", `حضور در نوبت ${total.showRate}٪ است؛ یادآور پیامکی روز قبل و تماس تأیید لازم است.`]);
    const best = bySource.filter(x => x.leads >= 3).sort((a, b) => b.conv - a.conv)[0], worst = bySource.filter(x => x.leads >= 3).sort((a, b) => a.conv - b.conv)[0];
    if (best && worst && best.key !== worst.key) insights.push(["info", `بهترین منبع: «${best.key}» با ${best.conv}٪ تبدیل تا عمل؛ ضعیف‌ترین: «${worst.key}» با ${worst.conv}٪.`]);
    const pricey = bySource.filter(x => x.cac).sort((a, b) => b.cac - a.cac)[0]; if (pricey) insights.push(["info", `گران‌ترین جذب: «${pricey.key}» هر عمل ${Math.round(pricey.cac / 10).toLocaleString("fa-IR")} تومان.`]);
    if (followOverdue) insights.push(["warn", `${followOverdue} پیگیری فروش از موعد گذشته است.`]);
    return { total, bySource, byOwner: by("owner"), followOverdue, insights };
  }
  // ۲. نوبت و پذیرش
  function booking(r) {
    const ap = st.appointments.filter(a => inR(a.date, r) && a.date <= today()), n = s => ap.filter(a => a.status === s).length;
    const bySvc = Object.entries(ap.reduce((m, a) => ((m[a.service] ||= []).push(a), m), {})).map(([k, v]) => ({ key: k, total: v.length, came: v.filter(a => a.status === "arrived").length, noShow: v.filter(a => a.status === "no_show").length }));
    const arrived = ap.filter(a => a.status === "arrived"), admitted = arrived.filter(a => st.receptions.some(x => x.appointmentId === a.id)), billed = arrived.filter(a => src.fin?.data.bills.some(b => b.appointmentId === a.id));
    const res = { total: ap.length, arrived: n("arrived"), noShow: n("no_show"), cancelled: n("cancelled"), open: n("booked"), showRate: pct(n("arrived"), ap.length - n("cancelled")), admitted: admitted.length, billed: billed.length, bySvc, insights: [] };
    if (res.total && res.showRate < 70) res.insights.push(["warn", `عدم حضور ${pct(res.noShow, res.total)}٪؛ نوبت‌های بدون تأیید روز قبل را پیامک و تماس کنید.`]);
    if (res.open) res.insights.push(["warn", `${res.open} نوبت گذشته هنوز تعیین وضعیت نشده (حضور یا عدم حضور).`]);
    if (arrived.length && billed.length < admitted.length) res.insights.push(["warn", `${admitted.length - billed.length} پذیرش بدون صورتحساب صندوق.`]);
    return res;
  }
  // ۳. عمل و قبل از عمل
  function surgery(r) {
    const s = st.surgeries.filter(x => inR(x.actualDate || x.date, r)), done = s.filter(x => x.status === "completed"), cancel = s.filter(x => x.status === "cancelled");
    const group = k => Object.entries(done.reduce((m, x) => (m[x[k] || "نامشخص"] = (m[x[k] || "نامشخص"] || 0) + 1, m), {})).map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n);
    const lead = done.map(x => { const pid = st.cases.find(c => c.id === x.caseId)?.personId, first = st.appointments.filter(a => a.personId === pid && a.status === "arrived").map(a => a.date).sort()[0]; return first ? diffDays(first, x.actualDate || x.date) : null; }).filter(x => x !== null && x >= 0);
    const ctl = src.fin ? src.fin.surgeryControl().filter(x => inR(x.surgery.actualDate || x.surgery.date, r)) : [];
    const late = src.pa ? src.pa.diagnose().filter(x => x.code === "PREOP-LATE").length : 0;
    const res = { planned: s.filter(x => x.status === "planned").length, done: done.length, obesity: done.filter(x => isOb(x.type)).length, therapeutic: done.filter(x => !isOb(x.type)).length, cancel: cancel.length, cancelRate: pct(cancel.length, s.length), byType: group("type"), byHospital: group("location"), daysToSurgery: lead.length ? Math.round(lead.reduce((a, b) => a + b, 0) / lead.length) : null, finance: { checked: ctl.length, complete: ctl.filter(x => !x.issues.length).length, issues: ctl.filter(x => x.issues.length).length }, preopLate: late, insights: [] };
    if (res.cancelRate > 15) res.insights.push(["warn", `لغو عمل ${res.cancelRate}٪؛ علت‌ها را در مشاورهٔ مالی و آمادگی قبل عمل بررسی کنید.`]);
    if (res.finance.issues) res.insights.push(["warn", `${res.finance.issues} عمل گذشته در کنترل ایراد دارد (تأیید انجام، مالی، اقلام یا حساب ناشناخته).`]);
    if (late) res.insights.push(["warn", `${late} بیمار نزدیک عمل، چک‌لیست قبل عمل ناقص دارد.`]);
    if (res.daysToSurgery !== null) res.insights.push(["info", `میانگین فاصلهٔ اولین ویزیت تا عمل: ${res.daysToSurgery} روز.`]);
    return res;
  }
  // ۴. پشتیبانی بعد از عمل
  function support(r) {
    const due = st.followups.filter(f => inR(f.dueDate, r) && f.dueDate <= today()), done = due.filter(f => f.status === "done");
    const owners = Object.entries(due.reduce((m, f) => ((m[f.owner] ||= []).push(f), m), {})).map(([k, v]) => ({ key: k, due: v.length, done: v.filter(f => f.status === "done").length, rate: pct(v.filter(f => f.status === "done").length, v.length) }));
    const stages = Object.entries(due.reduce((m, f) => ((m[f.label] ||= []).push(f), m), {})).map(([k, v]) => ({ key: k, due: v.length, rate: pct(v.filter(f => f.status === "done").length, v.length) }));
    const refs = st.referrals.filter(x => inR(day(x.at), r)), buys = (st.productPurchases || []).filter(p => inR(p.date, r));
    const nps = (src.club?.data.nps || []).filter(x => inR(x.date, r)), npsScore = nps.length ? pct(nps.filter(x => x.score >= 9).length, nps.length) - pct(nps.filter(x => x.score <= 6).length, nps.length) : null;
    const res = { due: due.length, done: done.length, rate: pct(done.length, due.length), owners, stages, referrals: refs.length, toBeauty: refs.filter(x => x.to === "beauty").length, purchases: buys.reduce((a, p) => a + (p.quantity || 1), 0), nps: npsScore, insights: [] };
    if (due.length && res.rate < 80) res.insights.push(["warn", `پایبندی پیگیری‌ها ${res.rate}٪ است (هدف ۸۰٪).`]);
    const weak = owners.filter(o => o.due >= 3).sort((a, b) => a.rate - b.rate)[0]; if (weak && weak.rate < 70) res.insights.push(["warn", `پیگیری‌های ${weak.key}: ${weak.rate}٪ انجام‌شده.`]);
    const st2 = stages.filter(x => x.due >= 3).sort((a, b) => a.rate - b.rate)[0]; if (st2) res.insights.push(["info", `کم‌حضورترین مرحله: ${st2.key} (${st2.rate}٪).`]);
    if (npsScore !== null) res.insights.push([npsScore >= 50 ? "good" : "warn", `شاخص توصیهٔ کلینیک (NPS): ${npsScore} از ۱۰۰ (درصد مروج‌ها منهای درصد منتقدها؛ بالای ۵۰ خوب است).`]);
    return res;
  }
  // ۵. آمپول و تغذیه
  function ampoule(r) {
    const cs = st.cases.filter(c => c.doses?.length), per = cs.map(c => { const ds = c.doses.slice().sort((a, b) => a.date.localeCompare(b.date)), last = ds.at(-1).date, gap = diffDays(last, today()); let renew = 0, chances = 0; for (let i = 1; i < ds.length; i++) { chances++; if (diffDays(ds[i - 1].date, ds[i].date) <= 35) renew++; } return { n: ds.length, gap, renew, chances, newIn: inR(ds[0].date, r) }; });
    const nut = (st.nutritionVisits || []).filter(v => inR(v.dueDate || day(v.createdAt), r));
    const res = { patients: per.length, newPatients: per.filter(p => p.newIn).length, active: per.filter(p => p.gap <= 14).length, risk: per.filter(p => p.gap > 14 && p.gap <= 30).length, lost: per.filter(p => p.gap > 30 && p.gap <= 150).length, oneDose: pct(per.filter(p => p.n === 1).length, per.length), fourth: pct(per.filter(p => p.n >= 4).length, per.length), renew35: pct(per.reduce((a, p) => a + p.renew, 0), per.reduce((a, p) => a + p.chances, 0)), avgDoses: per.length ? Math.round(per.reduce((a, p) => a + p.n, 0) * 10 / per.length) / 10 : 0, nutrition: { total: nut.length, done: nut.filter(v => v.status === "visited" || v.status === "done").length, unpaid: nut.filter(v => v.status === "open" && v.payment === "unpaid").length }, insights: [] };
    if (per.length && res.fourth < 41) res.insights.push(["warn", `فقط ${res.fourth}٪ بیماران آمپول به تزریق چهارم رسیده‌اند (مبنای باشگاه ۴۱٪).`]);
    if (res.risk) res.insights.push(["warn", `${res.risk} بیمار آمپول در خطر ریزش (۱۵ تا ۳۰ روز بی‌تزریق).`]);
    if (per.length) res.insights.push(["info", `تمدید ۳۵ روزه: ${res.renew35}٪ · میانگین ${res.avgDoses} تزریق.`]);
    return res;
  }
  // ۶. زیبایی
  function beauty(r) {
    const B = src.beauty; if (!B) return null;
    const sales = B.data.sales.filter(s => inR(s.date, r)), sum = k => sales.reduce((a, s) => a + s[k], 0);
    const bySource = Object.entries(sales.reduce((m, s) => { const x = m[s.source] ||= { n: 0, total: 0, profit: 0 }; x.n++; x.total += s.total; x.profit += s.profit; return m; }, {})).map(([key, v]) => ({ key, ...v })).sort((a, b) => b.total - a.total);
    const consults = B.data.consults.filter(x => inR(x.date, r)), conv = consults.filter(x => B.consultAuto(x).bought).length;
    const res = { sales: sales.length, people: new Set(sales.map(s => s.personId)).size, total: sum("total"), profit: sum("profit"), margin: pct(sum("profit"), sum("total")), debt: sum("debt"), bySource, funnel: { "قاسمی": B.funnel("قاسمی"), "درسا": B.funnel("درسا") }, consults: consults.length, consultConv: pct(conv, consults.length), postop: pct(sales.filter(s => s.source === "عمل شده").length, sales.length), insights: [] };
    for (const [k, f] of Object.entries(res.funnel)) if (f.contacted >= 5) res.insights.push([pct(f.bought, f.contacted) >= 15 ? "good" : "warn", `${k}: از ${f.contacted} تماس، ${f.bought} خرید (${pct(f.bought, f.contacted)}٪).`]);
    if (res.debt) res.insights.push(["warn", `ماندهٔ بدهی زیبایی: ${Math.round(res.debt / 10).toLocaleString("fa-IR")} تومان.`]);
    if (sales.length) res.insights.push(["info", `سهم بیماران عمل‌شده از فروش زیبایی: ${res.postop}٪.`]);
    return res;
  }
  // ۷. مالی (از اسناد)
  function finance(r) {
    const F = src.fin; if (!F) return null;
    const lines = F.journal().filter(l => inR(l.voucher.date, r) && l.voucher.status === "active" && !["void"].includes(l.voucher.source.kind));
    const sumBy = (pred, key) => lines.filter(pred).reduce((m, l) => { const k = key(l); m[k] = (m[k] || 0) + l.credit - l.debit; return m; }, {});
    const revenue = sumBy(l => l.moein.startsWith("07") || l.moein === "090101", l => l.moein === "070101" ? `پذیرش · ${F.tafsiliName(l.tafsili) || l.desc || "—"}` : F.accounts.find(a => a.code === l.moein)?.name);
    const expense = Object.entries(sumBy(l => l.moein.startsWith("06") || l.moein === "130101", l => F.accounts.find(a => a.code === l.moein)?.name)).map(([k, v]) => [k, -v]).sort((a, b) => b[1] - a[1]);
    const totalRev = Object.values(revenue).reduce((a, b) => a + b, 0), totalExp = expense.reduce((a, [, v]) => a + v, 0);
    const cash = F.boxes.map(b => [b.name, F.balance(b.kind === "petty" ? "010102" : "010101", `box:${b.id}`)]).concat(F.banks.map(b => [typeof bankLabel === "function" ? bankLabel(b) : b.name, F.balance("010201", `bank:${b.id}`)])).filter(([, v]) => v);
    const patientsDebt = d.people.reduce((a, p) => a + Math.max(0, F.balance("010303", `party:${p.id}`)), 0);
    const instOver = F.data.installments.filter(i => i.status !== "paid" && i.dueDate < today()), chqDue = F.dueCheques ? F.dueCheques(7) : [];
    const petty = F.data.costs.filter(c => c.approval?.status === "pending").length;
    const res = { revenue: Object.entries(revenue).sort((a, b) => b[1] - a[1]), expense, totalRev, totalExp, net: totalRev - totalExp, cash, patientsDebt, instOverdue: instOver.reduce((a, i) => a + i.amount - i.paid, 0), instOverdueCount: instOver.length, chequesDue: chqDue.length, petty, syncErrors: F.syncErrors().length, insights: [] };
    if (res.instOverdueCount) res.insights.push(["warn", `${res.instOverdueCount} قسط سررسیدگذشته (${Math.round(res.instOverdue / 10).toLocaleString("fa-IR")} تومان).`]);
    if (res.chequesDue) res.insights.push(["warn", `${res.chequesDue} چک تا ۷ روز آینده سررسید دارد.`]);
    if (res.petty) res.insights.push(["warn", `${res.petty} هزینهٔ تنخواه منتظر تأیید حسابدار.`]);
    if (res.syncErrors) res.insights.push(["warn", `${res.syncErrors} ثبت خودکار مالی انجام نشده.`]);
    for (const [k, v] of res.cash) if (v < 0) res.insights.push(["warn", `ماندهٔ «${k}» منفی است: موجودی اول دوره ثبت نشده یا پرداخت بیش از موجودی.`]);
    const neg = F.negativeStock ? F.negativeStock() : []; if (neg.length) res.insights.push(["warn", `کسری انبار در ${neg.length} قلم (مثل ${neg[0].product.name} در ${neg[0].warehouse.name}): مصرف ثبت شده ولی خرید ثبت نشده.`]);
    if (totalRev) res.insights.push([res.net >= 0 ? "good" : "warn", `حاشیهٔ عملیاتی بازه: ${pct(res.net, totalRev)}٪.`]);
    return res;
  }
  // ۸. باشگاه، پیامک، تماس و صندوق پیام
  function engagement(r) {
    const C = src.club, V = src.voip, I = src.inbox, res = { insights: [] };
    if (C) { const led = C.data.ledger.filter(l => inR(l.date, r)); res.club = { members: Object.keys(C.data.members).length, tiers: C.tiers.map(t => [t.name, Object.values(C.data.members).filter(m => m.tier === t.id).length]), issued: led.filter(l => l.points > 0).reduce((a, l) => a + l.points, 0), spent: -led.filter(l => l.kind === "spend").reduce((a, l) => a + l.points, 0), expired: -led.filter(l => l.kind === "expire").reduce((a, l) => a + l.points, 0), referrals: C.data.referrals.filter(x => x.status === "released").length };
      const sms = C.data.sms.filter(s => inR(day(s.scheduledAt), r)); res.sms = { total: sms.length, delivered: sms.filter(s => s.status === "delivered").length, blocked: sms.filter(s => s.status === "blocked").length, failed: sms.filter(s => s.status === "failed").length, credit: C.settings.credit };
      if (res.club.issued && pct(res.club.expired, res.club.issued) > 30) res.insights.push(["warn", `${pct(res.club.expired, res.club.issued)}٪ امتیازها منقضی شده؛ یادآور مصرف یا پیشنهاد زیبایی ضعیف است.`]);
      if (res.sms.credit < 5_000_000) res.insights.push(["warn", "اعتبار پنل پیامک کم است."]); }
    if (V) { const rep = V.report({ from: r.from, to: r.to }); res.calls = { total: rep.total, rate: pct(rep.answered, rep.total), callbacksOpen: rep.callbacksOpen, callbackMinutes: rep.callbackMinutes, byLine: rep.byLine.map(x => [x.line.name, x.total, x.rate]) }; if (rep.total && res.calls.rate < 80) res.insights.push(["warn", `پاسخ‌گویی تلفن ${res.calls.rate}٪ (هدف ۸۰٪).`]); if (rep.callbacksOpen) res.insights.push(["warn", `${rep.callbacksOpen} تماس بی‌پاسخ هنوز تماس برگشتی نخورده.`]); }
    if (I) { const th = I.data.threads; res.inbox = { open: th.filter(t => t.status !== "closed").length, late: th.filter(t => I.overdue(t)).length, byChannel: Object.entries(th.reduce((m, t) => (m[I.channels[t.channel].name] = (m[I.channels[t.channel].name] || 0) + 1, m), {})) }; if (res.inbox.late) res.insights.push(["warn", `${res.inbox.late} پیام بیمار بیش از ۲ ساعت بی‌پاسخ.`]); }
    return res;
  }
  // ۹. داخلی کلینیک
  function internalOps(x) {
    const T = x.tasks || [], I = x.internal; const open = T.filter(t => t.status !== "done").flatMap(t => (t.assignees?.length ? t.assignees : ["—"]).map(owner => ({ ...t, owner })));
    const byPerson = Object.entries(open.reduce((m, t) => { const k = t.owner || "بدون مسئول", v = m[k] ||= { open: 0, overdue: 0 }; v.open++; if (t.deadline && t.deadline < today()) v.overdue++; return m; }, {})).map(([k, v]) => ({ key: k, ...v })).sort((a, b) => b.overdue - a.overdue);
    const uniq = T.filter(t => t.status !== "done"); const res = { open: uniq.length, overdue: uniq.filter(t => t.deadline && t.deadline < today()).length, byPerson, lettersPending: I ? I.letters.filter(l => l.kind === "decision" && l.decision?.status === "pending").length : 0, reportsToday: I ? I.reports.filter(r => r.date === today()).length : 0, insights: [] };
    if (res.overdue) res.insights.push(["warn", `${res.overdue} کار داخلی از موعد گذشته.`]);
    if (res.lettersPending) res.insights.push(["warn", `${res.lettersPending} نامهٔ منتظر تصمیم.`]);
    return res;
  }
  return { sales, booking, surgery, support, ampoule, beauty, finance, engagement, internalOps, costs };
}
// END REPORTS MODEL

// ── صفحهٔ «گزارش‌های مدیریتی» (داخلی کلینیک) ──────────────────────
const reports = createReports({ d: demo, fin, club, voip, inbox, beauty, pa: typeof pa === "object" ? pa : null }, () => todayISO);
const repState = { tab: "sales", preset: "month", from: jalaliMonthStart(todayISO), to: todayISO };
const repTabs = { sales: "فروش و کال‌سنتر", booking: "نوبت و پذیرش", surgery: "عمل و قبل عمل", support: "پشتیبانی", ampoule: "آمپول و تغذیه", beauty: "زیبایی", finance: "مالی", engagement: "باشگاه، پیامک، تماس", internal: "کارهای داخلی" };
function repCards(root, items) { const c = el("div", undefined, "demo-metrics"); for (const [l, v, f = ""] of items) { const x = el("article", undefined, "panel demo-metric"); x.append(el("span", l), el("strong", typeof v === "number" ? faDigits(v.toLocaleString("en")) .replace(/,/g, "٬") : v), el("small", f, "muted")); c.append(x); } root.append(c); }
function repInsights(root, list) { if (!list?.length) return; const box = el("div", undefined, "panel report-insights"); box.append(el("h3", "نتیجه‌گیری")); const ul = el("ul"); for (const [lvl, t] of list) { const li = el("li", faDigits(t)); li.className = `insight-${lvl}`; ul.append(li); } box.append(ul); root.append(box); }
const fpc = n => `${faDigits(n)}٪`;
function renderMgmtReports(root, allowedTabs = Object.keys(repTabs)) {
  const rial = toman; // درخواست مدیر: همهٔ مبلغ‌های گزارش به تومان
  if (!finCanUse() && repState.tab === "finance") repState.tab = "sales";
  const tabs = Object.fromEntries(Object.entries(repTabs).filter(([k]) => allowedTabs.includes(k) && (k !== "finance" || finCanUse())));
  if (!Object.hasOwn(tabs, repState.tab)) repState.tab = Object.keys(tabs)[0];
  if (!repState.tab) return;
  if (Object.keys(tabs).length > 1) clubTabs(root, tabs, repState.tab, k => { repState.tab = k; rerenderInternal(); });
  const bar = el("div", undefined, "panel list-filters"); bar.append(dateRangeControl(repState, rerenderInternal, "بازه")); root.append(bar);
  const r = { from: repState.preset === "all" ? "" : repState.from, to: repState.preset === "all" ? "" : repState.to }, t = repState.tab;
  if (t === "sales") {
    const x = reports.sales(r); repCards(root, [["لید", x.total.leads], ["نوبت گرفت", x.total.booked, fpc(x.total.bookRate)], ["حاضر شد", x.total.came, `حضور ${fpc(x.total.showRate)}`], ["عمل شد", x.total.surgery, `تبدیل ${fpc(x.total.conv)}`], ["پیگیری عقب‌افتاده", x.followOverdue]]); repInsights(root, x.insights);
    finTable(root, ["منبع", "لید", "نوبت", "حضور", "رزرو عمل", "عمل", "تبدیل تا عمل", "هزینهٔ تبلیغ", "هر لید", "هر عمل"], x.bySource.map(s => [s.key, faDigits(s.leads), faDigits(s.booked), faDigits(s.came), faDigits(s.planned), faDigits(s.surgery), fpc(s.conv), s.cost ? rial(s.cost) : "—", s.cpl ? rial(s.cpl) : "—", s.cac ? rial(s.cac) : "—"]), "لیدی در این بازه نیست.");
    finTable(root, ["مسئول فروش", "لید", "نوبت", "حضور", "عمل", "تبدیل"], x.byOwner.map(s => [s.key, faDigits(s.leads), faDigits(s.booked), faDigits(s.came), faDigits(s.surgery), fpc(s.conv)]), "");
    root.append(el("p", "هزینهٔ تبلیغات هر منبع از صفحهٔ «محتوا و تبلیغات ← تبلیغات (ثبت دستی)» می‌آید.", "muted"));
  }
  if (t === "booking") { const x = reports.booking(r); repCards(root, [["نوبت گذشته", x.total], ["حاضر", x.arrived, `حضور ${fpc(x.showRate)}`], ["عدم مراجعه", x.noShow], ["لغو", x.cancelled], ["بی‌وضعیت", x.open], ["پذیرش / صورتحساب", `${faDigits(x.admitted)} / ${faDigits(x.billed)}`]]); repInsights(root, x.insights); finTable(root, ["خدمت", "نوبت", "حضور", "عدم مراجعه"], x.bySvc.map(s => [demo.services[s.key] || s.key, faDigits(s.total), faDigits(s.came), faDigits(s.noShow)]), "نوبتی نیست."); }
  if (t === "surgery") { const x = reports.surgery(r); repCards(root, [["عمل انجام‌شده", x.done, `چاقی ${faDigits(x.obesity)} · درمانی ${faDigits(x.therapeutic)}`], ["رزرو باز", x.planned], ["لغو", x.cancel, fpc(x.cancelRate)], ["ویزیت تا عمل (روز)", x.daysToSurgery ?? "—"], ["کنترل مالی کامل", `${faDigits(x.finance.complete)} از ${faDigits(x.finance.checked)}`], ["قبل عمل عقب", x.preopLate]]); repInsights(root, x.insights); finTable(root, ["نوع عمل", "تعداد"], x.byType.map(s => [s.key, faDigits(s.n)]), "عملی نیست."); finTable(root, ["بیمارستان", "تعداد"], x.byHospital.map(s => [s.key, faDigits(s.n)]), ""); }
  if (t === "support") { const x = reports.support(r); repCards(root, [["پیگیری سررسید", x.due], ["انجام‌شده", x.done, fpc(x.rate)], ["ارجاع", x.referrals, `به زیبایی ${faDigits(x.toBeauty)}`], ["پودر فروخته‌شده", x.purchases], ["NPS", x.nps ?? "—"]]); repInsights(root, x.insights); finTable(root, ["پشتیبان", "سررسید", "انجام", "درصد"], x.owners.map(o => [o.key, faDigits(o.due), faDigits(o.done), fpc(o.rate)]), "پیگیری سررسیدی نیست."); finTable(root, ["مرحله", "سررسید", "درصد انجام"], x.stages.map(o => [o.key, faDigits(o.due), fpc(o.rate)]), ""); }
  if (t === "ampoule") { const x = reports.ampoule(r); repCards(root, [["بیمار آمپول", x.patients, `جدید در بازه ${faDigits(x.newPatients)}`], ["فعال", x.active], ["در خطر", x.risk], ["ریزش‌کرده", x.lost], ["رسیدن به تزریق ۴", fpc(x.fourth)], ["فقط یک تزریق", fpc(x.oneDose)], ["تمدید ۳۵ روزه", fpc(x.renew35)], ["ویزیت تغذیه", `${faDigits(x.nutrition.done)} از ${faDigits(x.nutrition.total)}`]]); repInsights(root, x.insights); }
  if (t === "beauty") { const x = reports.beauty(r); if (x) { repCards(root, [["فروش", rial(x.total), `${faDigits(x.sales)} خدمت · ${faDigits(x.people)} نفر`], ["سود", rial(x.profit), `حاشیه ${fpc(x.margin)}`], ["بدهی", rial(x.debt)], ["تبدیل مشاورهٔ حضوری", fpc(x.consultConv), `${faDigits(x.consults)} مشاوره`]]); repInsights(root, x.insights); finTable(root, ["منبع لید", "خدمت", "فروش", "سود"], x.bySource.map(s => [s.key, faDigits(s.n), rial(s.total), rial(s.profit)]), "فروشی نیست."); finTable(root, ["فروشنده", "تماس", "پاسخ", "رزرو", "انجام", "خرید"], Object.entries(x.funnel).map(([k, f]) => [k, faDigits(f.contacted), faDigits(f.answered), faDigits(f.booked), faDigits(f.done), faDigits(f.bought)]), ""); } }
  if (t === "finance") { const x = reports.finance(r); repCards(root, [["درآمد", rial(x.totalRev)], ["هزینه", rial(x.totalExp)], ["خالص", rial(x.net)], ["طلب از بیماران", rial(x.patientsDebt)], ["اقساط عقب", rial(x.instOverdue), `${faDigits(x.instOverdueCount)} قسط`], ["چک ۷ روز آینده", x.chequesDue]]); repInsights(root, x.insights); finTable(root, ["درآمد", "مبلغ"], x.revenue.map(([k, v]) => [k, rial(v)]), "درآمدی ثبت نشده."); finTable(root, ["هزینه", "مبلغ"], x.expense.slice(0, 12).map(([k, v]) => [k, rial(v)]), ""); finTable(root, ["صندوق و بانک", "مانده"], x.cash.map(([k, v]) => [k, rial(v)]), ""); }
  if (t === "engagement") { const x = reports.engagement(r); if (x.club) repCards(root, [["عضو باشگاه", x.club.members, x.club.tiers.map(([n, c]) => `${n} ${faDigits(c)}`).join(" · ")], ["امتیاز صادر/خرج/منقضی", `${faDigits(x.club.issued)} / ${faDigits(x.club.spent)} / ${faDigits(x.club.expired)}`], ["ارجاع موفق", x.club.referrals], ["پیامک تحویل‌شده", x.sms.delivered, `متوقف ${faDigits(x.sms.blocked)}`]]); if (x.calls) repCards(root, [["تماس ورودی", x.calls.total, `پاسخ ${fpc(x.calls.rate)}`], ["تماس برگشتی باز", x.calls.callbacksOpen, `میانگین ${faDigits(x.calls.callbackMinutes)} دقیقه`], ["پیام باز بیماران", x.inbox?.open ?? 0, `بی‌پاسخ ${faDigits(x.inbox?.late ?? 0)}`]]); repInsights(root, x.insights); if (x.calls) finTable(root, ["خط", "ورودی", "نرخ پاسخ"], x.calls.byLine.map(([n, a, b]) => [n, faDigits(a), fpc(b)]), ""); }
  if (t === "internal") { const x = reports.internalOps({ tasks, internal }); repCards(root, [["کار باز", x.open], ["عقب‌افتاده", x.overdue], ["نامهٔ منتظر تصمیم", x.lettersPending], ["گزارش واحد امروز", x.reportsToday]]); repInsights(root, x.insights); finTable(root, ["مسئول", "باز", "عقب‌افتاده"], x.byPerson.map(p => [staffName(p.key), faDigits(p.open), faDigits(p.overdue)]), "کاری باز نیست."); }
}
internalRenderers.reportsmgmt = () => { const root = byId("reportsmgmt-root"); if (!root) return; root.replaceChildren(); fin.sync(); club.sync(); beauty.sync(); renderMgmtReports(root); };
