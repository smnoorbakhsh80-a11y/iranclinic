"use strict";
// کارهای بیمار که در میزیتو پروژه بودند، در فضای «ارتباط با بیمار» (تصمیم‌های مدیر ۲۷ آبان ۱۴۰۵):
// مشاوره‌ها و پیگیری بیمار · ویزیت آنلاین تغذیه (آنلاین، آمپول، قبل عمل، بعد عمل) · آماده‌سازی قبل عمل · جلسات گروهی تغذیه
// · خرید محصول (پودر) و ارجاع در پشتیبانی. هستهٔ اتوماسیون بدون DOM است و با سناریوهای واقعی در patient-automation.test.cjs آزموده می‌شود.

// BEGIN PATIENT AUTOMATION
function createPatientAutomation(d, today) {
  const s = d.state;
  s.consults ||= []; s.nutritionVisits ||= []; s.productPurchases ||= []; s.groupSessions ||= {}; s.preopLog ||= {}; s.automationLog ||= [];
  const stamp = () => d.now();
  const plusDays = (iso, n) => new Date(new Date(`${iso}T12:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
  // عمل چاقی = هر عملی که اسلیو یا بای‌پس دارد؛ درمانی (فتق، کیسه صفرا) ویزیت تغذیه و جلسهٔ گروهی چاقی نمی‌گیرد.
  const isObesity = type => /اسلیو|بای‌?پس|بایپس/.test(String(type || ""));
  const personOfCase = id => s.cases.find(c => c.id === id)?.personId;
  const log = (rule, text, ref) => s.automationLog.push({ rule, text, ref, at: stamp() });
  const consultTypes = { surgeon: { name: "ویزیت آنلاین با دکتر", owner: "دکتر ایرانمنش" }, finance: { name: "مشاورهٔ مالی با آقای قوتی", owner: "قوتی" }, remote: { name: "مشاورهٔ غیرحضوری با آقای قوتی", owner: "قوتی" } };
  const consultOutcomes = { booking: "نوبت مطب می‌خواهد", follow: "نیاز به پیگیری", refer: "ارجاع به بخش دیگر", done: "انجام شد · اقدام بعدی ندارد", cancel: "انصراف",
    installments: "قسطی؛ ارجاع به بخش مالی و اقساط", priceok: "قیمت را پذیرفت؛ ارجاع به کارشناس فروش", toghouti: "بازگشت به آقای قوتی (مشاورهٔ مالی)", tosales: "ارجاع به کارشناس فروش" };
  // نتیجه‌های هر نوع مشاوره: مالی قوتی ← اقساط یا کارشناس فروش؛ ویزیت آنلاین دکتر ← قوتی یا کارشناس فروش.
  const outcomesFor = type => type === "finance" || type === "remote" ? ["installments", "priceok", "follow", "booking", "refer", "done", "cancel"] : type === "surgeon" ? ["tosales", "booking", "follow", "refer", "done", "cancel"] : Object.keys(consultOutcomes).filter(k => !["installments", "priceok", "toghouti", "tosales"].includes(k));
  // مشاوره‌های خود قوتی (مالی و غیرحضوری) مقصد ارجاعِ یکدیگر نیستند (درخواست مدیر ۱۴۰۵/۰۹/۲۱).
  const ghoutiTypes = ["finance", "remote"], referTargetsFor = type => Object.keys(referTargets).filter(k => k !== type && !(ghoutiTypes.includes(type) && ghoutiTypes.includes(k)));
  const referTargets = { support: "پشتیبانی", beauty: "زیبایی", nutrition: "ویزیت آنلاین تغذیه", finance: consultTypes.finance.name, remote: consultTypes.remote.name, surgeon: consultTypes.surgeon.name, sales: "کارشناس فروش (پیگیری)" };
  const nutritionGroups = { online: "تغذیهٔ آنلاین", ampoule: "آمپول", preop: "قبل عمل جراحی", postop: "بعد عمل جراحی" };
  const nutritionColumns = [["unpaid", "در انتظار ویزیت · پرداخت‌نشده"], ["paid", "در انتظار ویزیت · پرداخت‌شده"], ["visited", "ویزیت‌شده"], ["followup", "ویزیت ۶ ماهه"]];
  const payments = { unpaid: "پرداخت‌نشده", paid: "پرداخت‌شده", package: "داخل بستهٔ عمل" };
  const products = ["پودر پروتئین", "پودر وی", "مولتی‌ویتامین", "کلسیم و ویتامین D", "سایر مکمل"];
  const sessionStages = [[14, "۲ هفته"], [45, "۱.۵ ماه"], [90, "۳ ماه"], [180, "۶ ماه"], [270, "۹ ماه"]];
  const sessionChecklist = ["اطلاع‌رسانی جلسه", "بارگذاری آزمایشات", "ثبت عوارض", "نسخهٔ قرص و مکمل", "ارسال مکمل"];
  const callResultMap = { "ارجاع به قوتی": "remote", "ارجاع ویزیت آنلاین دکتر": "surgeon", "مشاوره انلاین جراحی": "surgeon", "مشاوره مالی": "finance", "مشاوره انلاین تغذیه": "nutrition" };

  // گروه تغذیهٔ هر بیمار از وضعیت واقعی خودش: برنامهٔ عمل باز ← قبل عمل؛ عمل‌شده ← بعد عمل؛ آمپول ← آمپول؛ بقیه آنلاین.
  function nutritionGroupFor(personId) {
    const cases = s.cases.filter(c => c.personId === personId).map(c => c.id), surg = s.surgeries.filter(x => cases.includes(x.caseId));
    if (surg.some(x => x.status === "planned")) return { group: "preop", surgery: surg.find(x => x.status === "planned") };
    if (surg.some(x => x.status === "completed")) return { group: "postop", surgery: surg.filter(x => x.status === "completed").at(-1) };
    if (s.cases.some(c => c.personId === personId && c.service === "ampoule") || s.leads.some(l => l.personId === personId && l.service === "ampoule")) return { group: "ampoule" };
    return { group: "online" };
  }
  function openConsult(personId, leadId, type, from, note = "", date = today()) {
    if (!consultTypes[type]) throw new Error("نوع مشاوره معتبر نیست.");
    if (!personId) throw new Error("بیمار را انتخاب کنید.");
    const open = s.consults.find(c => c.personId === personId && c.type === type && c.status === "open");
    if (open) { open.history.push({ at: stamp(), text: `درخواست دوباره از ${from}${note ? ` · ${note}` : ""}` }); return open; }
    const c = { id: `consult-${globalThis.clinicId ? globalThis.clinicId(() => s.consults.length + 1) : s.consults.length + 1}`, personId, leadId: leadId || s.leads.filter(l => l.personId === personId).at(-1)?.id || "", type, owner: consultTypes[type].owner, from, note, date, status: "open", createdAt: stamp(), history: [{ at: stamp(), text: `${consultTypes[type].name} از ${from} ثبت شد${note ? ` · ${note}` : ""}` }] };
    s.consults.push(c); return c;
  }
  function openNutrition(personId, group, { key = "", caseId = "", leadId = "", from = "", note = "", dueDate = today(), sixMonth = false } = {}) {
    if (!nutritionGroups[group]) throw new Error("گروه ویزیت تغذیه معتبر نیست.");
    if (key) { const k = s.nutritionVisits.find(v => v.key === key); if (k) return k; }
    const open = s.nutritionVisits.find(v => v.personId === personId && v.group === group && v.status === "open" && !!v.sixMonth === sixMonth);
    if (open) { open.history.push({ at: stamp(), text: `درخواست دوباره${from ? ` از ${from}` : ""}${note ? ` · ${note}` : ""}` }); if (key && !open.key) open.key = key; return open; }
    const v = { id: `nutrition-${globalThis.clinicId ? globalThis.clinicId(() => s.nutritionVisits.length + 1) : s.nutritionVisits.length + 1}`, key, personId, caseId, leadId: leadId || s.leads.filter(l => l.personId === personId).at(-1)?.id || "", group, from, note, dueDate, scheduled: false, payment: "unpaid", status: "open", sixMonth, createdAt: stamp(), history: [{ at: stamp(), text: `ویزیت آنلاین تغذیه (${nutritionGroups[group]}) از ${from || "سیستم"} ساخته شد${note ? ` · ${note}` : ""}` }] };
    s.nutritionVisits.push(v); return v;
  }
  // ستون: پرداخت (یا داخل بستهٔ عمل) کارت را به «پرداخت‌شده» می‌برد حتی اگر تاریخ هنوز هماهنگ نشده باشد.
  const nutritionColumn = v => v.status === "visited" ? "visited" : v.sixMonth ? "followup" : v.payment !== "unpaid" ? "paid" : "unpaid"; // ستون «برای انجام» حذف شد (مدیر ۱۴۰۵/۰۹/۱۱)
  // past = ثبت ویزیتی که انجام شده و دیر وارد می‌شود (فقط همراه «ویزیت انجام شد»).
  function scheduleNutrition(id, date, { past = false } = {}) {
    const v = s.nutritionVisits.find(x => x.id === id); if (v.status !== "open") throw new Error("این ویزیت بسته شده است.");
    if (!date) throw new Error("تاریخ ویزیت را وارد کنید."); if (date < today() && !past) throw new Error("تاریخ ویزیت نباید در گذشته باشد."); if (date > today() && past) throw new Error("ویزیت آینده هنوز انجام نشده است.");
    v.scheduled = true; v.dueDate = date; v.history.push({ at: stamp(), text: `ویزیت برای ${date} هماهنگ شد` });
  }
  function setNutritionPayment(id, payment) {
    const v = s.nutritionVisits.find(x => x.id === id); if (!payments[payment]) throw new Error("وضعیت پرداخت معتبر نیست.");
    if (payment === "package" && !["preop", "postop"].includes(v.group)) throw new Error("«داخل بستهٔ عمل» فقط برای بیمار جراحی است.");
    if (v.payment !== payment) { v.payment = payment; v.history.push({ at: stamp(), text: `پرداخت: ${payments[payment]}` }); }
  }
  function visitNutrition(id, note, { sixMonth = false } = {}) {
    const v = s.nutritionVisits.find(x => x.id === id);
    if (v.status !== "open") throw new Error("این ویزیت بسته شده است.");
    if (!v.scheduled) throw new Error("اول زمان ویزیت را هماهنگ کنید.");
    if (v.payment === "unpaid") throw new Error("ویزیت پرداخت‌نشده ثبت نمی‌شود؛ وضعیت پرداخت را به‌روز کنید.");
    if (!String(note || "").trim()) throw new Error("خلاصهٔ ویزیت و برنامهٔ غذایی را بنویسید.");
    v.status = "visited"; v.visitedAt = stamp(); v.result = note.trim(); v.history.push({ at: stamp(), text: `ویزیت انجام شد · ${note.trim()}` });
    if (v.group === "preop" && v.caseId) { const item = d.mizitoChecklist(v.caseId).find(i => i.label === "تغذیه"); if (item && !item.done) { d.setMizitoTask(v.caseId, item.index, true); s.preopLog[`${v.caseId}:${item.index}`] = stamp(); log("NUT-PREOP", "ویزیت تغذیهٔ قبل عمل، مورد «تغذیه» چک‌لیست را تیک زد", v.caseId); } }
    if (sixMonth) openNutrition(v.personId, v.group, { key: `${v.key || v.id}:6m`, caseId: v.caseId, leadId: v.leadId, from: "ویزیت تغذیه", dueDate: plusDays(today(), 182), sixMonth: true });
    return v;
  }
  function cancelNutrition(id, reason, rule = "") {
    const v = s.nutritionVisits.find(x => x.id === id); if (v.status !== "open") return v;
    if (!String(reason || "").trim()) throw new Error("علت لغو را بنویسید.");
    v.status = "cancelled"; v.history.push({ at: stamp(), text: `لغو شد · ${reason.trim()}` }); if (rule) log(rule, reason.trim(), v.id); return v;
  }
  function consultFromCallResult(lead, raw, note) {
    const type = callResultMap[String(raw || "").trim()]; if (!type) return null;
    if (type === "nutrition") return openNutrition(lead.personId, nutritionGroupFor(lead.personId).group, { leadId: lead.id, from: `کال‌سنتر · ${lead.owner}`, note });
    return openConsult(lead.personId, lead.id, type, `کال‌سنتر · ${lead.owner}`, note, today());
  }
  function referToNutrition(personId, from, note) { const g = nutritionGroupFor(personId); return openNutrition(personId, g.group, { key: g.group === "preop" ? `preop:${g.surgery.id}` : "", caseId: g.surgery?.caseId || "", from, note }); }
  function resolveConsult(id, outcome, { note = "", date = "", target = "" } = {}) {
    // مشاوره‌ای که از ویزیت آنلاین/قوتی آمده ممکن است leadId نداشته باشد: آخرین لید کال‌سنترِ همین بیمار.
    const c = s.consults.find(x => x.id === id), lead = s.leads.find(l => l.id === c.leadId) || s.leads.filter(l => l.personId === c.personId && l.owner && l.owner !== "مسئول آمپول").at(-1) || s.leads.filter(l => l.personId === c.personId).at(-1);
    if (lead && !c.leadId) c.leadId = lead.id;
    if (c.status !== "open") throw new Error("این مشاوره بسته شده است.");
    note = String(note).trim();
    if (!consultOutcomes[outcome]) throw new Error("نتیجهٔ مشاوره را انتخاب کنید.");
    if (outcome === "booking" && !lead) throw new Error("این بیمار لید کال‌سنتر ندارد؛ از نوبت‌دهی مستقیم ثبت کنید.");
    if (outcome === "follow" || (outcome === "refer" && target === "sales")) { if (!date) throw new Error("تاریخ پیگیری را وارد کنید."); if (date < today()) throw new Error("تاریخ پیگیری نباید در گذشته باشد."); }
    if (outcome === "refer") { if (!referTargetsFor(c.type).includes(target)) throw new Error("مقصد ارجاع را انتخاب کنید."); if (!note) throw new Error("یادداشت ارجاع لازم است."); }
    if (outcome === "cancel" && !note) throw new Error("علت انصراف را بنویسید.");
    if (outcome === "installments") { (s.financeRequests ||= []).push({ id: `finreq-${globalThis.clinicId ? globalThis.clinicId(() => s.financeRequests.length + 1) : s.financeRequests.length + 1}`, personId: c.personId, consultId: c.id, kind: "installment", note, status: "open", at: stamp() }); }
    // برگشت به فروش: لید با برچسب «ارجاع از …» در صف پیگیری همان کارشناس دیده می‌شود.
    const backToSales = tag => { if (!lead) return; lead.backTag = `${consultTypes[c.type]?.name || "مشاوره"}: ${tag}`; lead.backAt = stamp(); lead.history.push({ at: stamp(), text: `برگشت به فروش از ${consultTypes[c.type]?.name || "مشاوره"}: ${tag}${note ? ` · ${note}` : ""}` }); };
    if (outcome === "priceok" || outcome === "tosales") { if (lead) { try { d.setFollowupDate(lead.id, date && date >= today() ? date : today()); } catch {} backToSales(outcome === "tosales" ? "ارجاع به فروش" : "قیمت را پذیرفت"); } }
    if (outcome === "toghouti") openConsult(c.personId, c.leadId, "finance", consultTypes[c.type]?.name || "مشاوره", note, today());
    const from = consultTypes[c.type].name;
    if (outcome === "follow") { c.date = date; c.history.push({ at: stamp(), text: `پیگیری در ${date}${note ? ` · ${note}` : ""}` }); return { c }; }
    if (outcome === "refer") {
      if (target === "support" || target === "beauty") d.refer(c.personId, target, from, note, lead?.service || "surgery");
      else if (target === "sales") { if (!lead) throw new Error("این بیمار لید کال‌سنتر ندارد."); d.setFollowupDate(lead.id, date); backToSales("ارجاع به فروش"); }
      else if (target === "nutrition") referToNutrition(c.personId, from, note);
      else openConsult(c.personId, c.leadId, target, from, note, today());
    }
    c.status = outcome === "cancel" ? "cancelled" : "done"; c.outcome = outcome; c.resultNote = note; c.closedAt = stamp();
    c.history.push({ at: stamp(), text: `${consultOutcomes[outcome]}${outcome === "refer" ? ` · ${referTargets[target]}` : ""}${note ? ` · ${note}` : ""}` });
    return { c, lead };
  }
  function addPurchase(caseId, { product, quantity, date, owner, note = "" }) {
    if (!s.cases.some(c => c.id === caseId)) throw new Error("پرونده معتبر نیست.");
    if (!products.includes(product)) throw new Error("محصول را انتخاب کنید.");
    const q = Number(String(quantity).replace(/[۰-۹]/g, x => "۰۱۲۳۴۵۶۷۸۹".indexOf(x)));
    if (!Number.isInteger(q) || q <= 0 || q > 50) throw new Error("تعداد باید عدد صحیح بین ۱ و ۵۰ باشد.");
    if (!date || date > today()) throw new Error("تاریخ خرید معتبر نیست.");
    const p = { id: `purchase-${globalThis.clinicId ? globalThis.clinicId(() => s.productPurchases.length + 1) : s.productPurchases.length + 1}`, caseId, product, quantity: q, date, owner, note: String(note).trim(), at: stamp() };
    s.productPurchases.push(p); return p;
  }
  function groupSessions() {
    const map = new Map();
    for (const x of s.surgeries.filter(x => x.status === "completed" && isObesity(x.type))) {
      const done = x.actualDate || x.date, pid = personOfCase(x.caseId); if (!pid) continue;
      for (const [days, label] of sessionStages) {
        const due = plusDays(done, days), w = (new Date(`${due}T12:00:00Z`).getUTCDay() + 1) % 7, week = plusDays(due, -w), key = `${days}:${week}`;
        if (!map.has(key)) map.set(key, { key, days, label, week, members: [] });
        map.get(key).members.push({ caseId: x.caseId, personId: pid, surgery: done });
      }
    }
    return [...map.values()].map(g => ({ ...g, state: s.groupSessions[g.key] || { checks: sessionChecklist.map(() => false), held: false } }));
  }
  function toggleSession(key, index) { const g = s.groupSessions[key] ||= { checks: sessionChecklist.map(() => false), held: false }; if (g.held) throw new Error("جلسهٔ برگزارشده تغییر نمی‌کند."); g.checks[index] = !g.checks[index]; }
  function holdSession(key) { const g = s.groupSessions[key] ||= { checks: sessionChecklist.map(() => false), held: false }; if (g.checks.some(x => !x)) throw new Error("پیش از «برگزار شد» همهٔ موارد چک‌لیست جلسه را تیک بزنید."); g.held = true; g.heldAt = stamp(); }

  // همگام‌سازی خودکار از وضعیت واقعی پرونده‌ها (تکرار آن چیزی را دوبار نمی‌سازد).
  function sync() {
    const before = s.automationLog.length;
    for (const x of s.surgeries) {
      if (x.importedHistorical) continue;
      const pid = personOfCase(x.caseId); if (!pid) continue;
      const pre = s.nutritionVisits.find(v => v.key === `preop:${x.id}`);
      if (!isObesity(x.type)) continue;
      if (x.status === "planned" && !pre) { openNutrition(pid, "preop", { key: `preop:${x.id}`, caseId: x.caseId, from: "اتاق قوتی · برنامهٔ عمل", dueDate: [today(), plusDays(x.date, -3)].sort()[1] }); log("NUT-PREOP", `ویزیت تغذیهٔ قبل عمل برای عمل ${x.date} ساخته شد`, x.id); }
      if (x.status === "cancelled" && pre?.status === "open") cancelNutrition(pre.id, "برنامهٔ عمل لغو شد", "NUT-CANCEL");
      if (x.status === "completed") {
        if (pre?.status === "open") cancelNutrition(pre.id, "عمل پیش از ویزیت تغذیهٔ قبل عمل انجام شد", "NUT-MISSED");
        if (!s.nutritionVisits.some(v => v.key === `postop:${x.id}`)) { openNutrition(pid, "postop", { key: `postop:${x.id}`, caseId: x.caseId, from: "تأیید انجام عمل", dueDate: plusDays(x.actualDate || x.date, 14) }); log("NUT-POSTOP", "ویزیت تغذیهٔ بعد عمل (۲ هفته) ساخته شد", x.id); }
      }
    }
    for (const c of s.cases.filter(c => c.service === "ampoule")) {
      if (s.receptions.filter(r => r.caseId === c.id).every(r => r.importedHistorical)) continue;
      const r = s.receptions.find(r => r.caseId === c.id); if (!r || s.nutritionVisits.some(v => v.key === `ampoule:${c.id}`)) continue;
      const a = s.appointments.find(a => a.id === r.appointmentId);
      openNutrition(c.personId, "ampoule", { key: `ampoule:${c.id}`, caseId: c.id, from: "پذیرش آمپول", dueDate: [today(), a?.date || today()].sort()[1] }); log("NUT-AMPOULE", "ویزیت تغذیهٔ آمپول بعد از پذیرش ساخته شد", c.id);
    }
    // مشاورهٔ آنلاین باز بیماری که حضوری آمد خودش بسته می‌شود.
    for (const c of s.consults.filter(c => c.status === "open")) {
      const came = s.appointments.find(a => a.personId === c.personId && a.status === "arrived" && (a.history?.at(-1)?.at || "") >= c.createdAt);
      if (came) { c.status = "done"; c.outcome = "arrived"; c.closedAt = stamp(); c.history.push({ at: stamp(), text: "بیمار حضوری مراجعه کرد؛ مشاوره خودکار بسته شد" }); log("CONSULT-ARRIVED", "مشاورهٔ باز با مراجعهٔ حضوری بسته شد", c.id); }
    }
    return s.automationLog.length - before;
  }
  // عارضه‌یابی: جاهایی که روند گیر کرده یا با قاعده نمی‌خواند.
  function diagnose() {
    const t = today(), out = [];
    for (const x of s.surgeries.filter(x => x.status === "planned" && isObesity(x.type))) {
      const items = d.mizitoChecklist(x.caseId).filter(i => i.index !== undefined), open = items.filter(i => !i.done).length;
      if (open && plusDays(x.date, -2) < t) out.push({ level: "high", code: "PREOP-LATE", text: `چک‌لیست قبل عمل ${open} مورد باز دارد و موعد دو روز قبل از عمل گذشته است`, ref: x.id });
      if (x.supportOwnerUnverified) out.push({ level: "medium", code: "SUPPORT-UNSET", text: "پشتیبان واقعی برای عمل برنامه‌ریزی‌شده تعیین نشده است", ref: x.id });
    }
    for (const x of s.surgeries.filter(x => x.status === "completed")) if (!s.followups.some(f => f.surgeryId === x.id)) out.push({ level: "high", code: "NO-FOLLOWUP", text: "عمل انجام‌شده برنامهٔ پیگیری پشتیبانی ندارد", ref: x.id });
    for (const f of s.followups.filter(f => f.status === "open" && plusDays(f.dueDate, 7) < t)) out.push({ level: "medium", code: "VISIT-OVERDUE", text: `${f.label} بیش از یک هفته از موعد گذشته و انجام نشده`, ref: f.id });
    for (const c of s.consults.filter(c => c.status === "open" && c.date < t)) out.push({ level: "low", code: "CONSULT-OVERDUE", text: `${consultTypes[c.type].name} از تاریخش گذشته`, ref: c.id });
    for (const v of s.nutritionVisits.filter(v => v.status === "open" && v.scheduled && v.dueDate < t)) out.push({ level: "medium", code: "NUT-OVERDUE", text: `ویزیت تغذیه (${nutritionGroups[v.group]}) از زمان هماهنگ‌شده گذشته و ثبت نشده`, ref: v.id });
    for (const a of s.appointments.filter(a => a.status === "booked" && a.date < t)) out.push({ level: "medium", code: "BOOKED-PAST", text: "نوبت گذشته بدون ثبت حضور یا عدم حضور", ref: a.id });
    for (const l of s.automationLog.filter(l => l.rule === "NUT-MISSED")) out.push({ level: "medium", code: "NUT-MISSED", text: l.text, ref: l.ref });
    return out;
  }
  return { isObesity, consultTypes, consultOutcomes, outcomesFor, referTargets, referTargetsFor, nutritionGroups, nutritionColumns, nutritionColumn, payments, products, sessionStages, sessionChecklist,
    nutritionGroupFor, openConsult, resolveConsult, consultFromCallResult, openNutrition, scheduleNutrition, setNutritionPayment, visitNutrition, cancelNutrition, referToNutrition,
    addPurchase, groupSessions, toggleSession, holdSession, sync, diagnose };
}
// END PATIENT AUTOMATION

const pa = createPatientAutomation(demo, () => todayISO);
function consultFromCallResult(lead, raw, note) { pa.consultFromCallResult(lead, raw, note); }
const consultStatus = { open: ["باز", "cc-tag-new"], done: ["انجام‌شده", "success"], cancelled: ["انصراف", "neutral"] };
const nutritionStatus = { open: ["باز", "cc-tag-new"], visited: ["ویزیت‌شده", "success"], cancelled: ["لغوشده", "neutral"] };

// ── دادهٔ نمونه ─────────────────────────────────────────────────────
(function seedPatientWork() {
  const leads = demo.state.leads.filter(l => l.service === "surgery"), amp = demo.state.leads.find(l => l.service === "ampoule");
  if (leads[0]) pa.openConsult(leads[0].personId, leads[0].id, "surgeon", `کال‌سنتر · ${leads[0].owner}`, "می‌خواهد قبل از مراجعه با دکتر صحبت کند.", todayISO);
  if (leads[1]) pa.openConsult(leads[1].personId, leads[1].id, "finance", `کال‌سنتر · ${leads[1].owner}`, "سؤال دربارهٔ اقساط.", addDays(todayISO, -1));
  if (leads[2]) pa.openNutrition(leads[2].personId, "online", { leadId: leads[2].id, from: `کال‌سنتر · ${leads[2].owner}`, note: "رژیم پیش از تصمیم برای عمل." });
  if (amp) { const v = pa.openNutrition(amp.personId, "ampoule", { leadId: amp.id, from: "کال‌سنتر · عبداللهی", note: "برنامهٔ غذایی همراه دورهٔ آمپول." }); pa.scheduleNutrition(v.id, addDays(todayISO, 2)); }
  pa.sync();
})();
const syncPatient = () => { try { pa.sync(); } catch (e) { console.warn("patient automation", e); } };

// ── مشاوره‌ها و پیگیری بیمار ───────────────────────────────────────
const consultsState = { preset: "month", from: "", to: "", status: "open", type: "all", open: null, ready: false };
function renderConsults() {
  const root = byId("consults-root"); if (!root) return; root.replaceChildren();
  if (!consultsState.ready) { consultsState.preset = "custom"; consultsState.from = jalaliMonthStart(todayISO); consultsState.to = addDays(todayISO, 7); consultsState.ready = true; }
  const back = action("بازگشت به فهرست", () => { consultsState.open = null; renderConsults(); }, "text-button cc-back");
  if (consultsState.open === "new") { root.append(back, consultNewForm()); return; }
  const current = consultsState.open && demo.state.consults.find(c => c.id === consultsState.open);
  if (current) { root.append(back, consultRecord(current)); return; }
  const count = t => demo.state.consults.filter(c => c.status === "open" && (t === "all" || c.type === t)).length;
  const body = listShell(root, [
    dateRangeControl(consultsState, renderConsults, "تاریخ مشاوره/پیگیری"),
    selectFilter("نوع", [["all", `همه (${faDigits(count("all"))} باز)`], ...Object.entries(pa.consultTypes).map(([k, v]) => [k, `${v.name} (${faDigits(count(k))})`])], consultsState.type, v => { consultsState.type = v; renderConsults(); }),
    selectFilter("وضعیت", [["open", "باز"], ["done", "انجام‌شده"], ["cancelled", "انصراف"], ["all", "همه"]], consultsState.status, v => { consultsState.status = v; renderConsults(); }),
    action("مشاورهٔ جدید", () => { consultsState.open = "new"; renderConsults(); }),
  ], ["نام", "نوع", "مسئول", "ارجاع از", "تاریخ", "وضعیت"]);
  const shown = demo.state.consults.filter(c => (consultsState.type === "all" || c.type === consultsState.type) && (consultsState.status === "all" || c.status === consultsState.status)
    && (c.status === "open" ? (!consultsState.to || c.date <= consultsState.to) : inRange(c.date, consultsState))).sort((a, b) => a.date.localeCompare(b.date));
  for (const c of shown) {
    const date = el("span", jalaliText(c.date)); if (c.status === "open" && c.date < todayISO) date.append(el("small", " · عقب‌افتاده", "late"));
    const tr = rowWith(body, person(c.personId), () => { consultsState.open = c.id; renderConsults(); }, [pa.consultTypes[c.type].name, c.owner, c.from, date, tagOf(consultStatus[c.status])]); tr.dataset.personId = c.personId;
  }
  if (!shown.length) emptyRow(body, "مشاوره‌ای با این فیلترها نیست. نتیجهٔ «مشاوره انلاین جراحی» یا «مشاوره مالی» در کال‌سنتر اینجا می‌آید.", 6);
}
function leadSummary(form, lead, extra = []) {
  const info = section(form, "اطلاعات بیمار", "از ورودی لید و کال‌سنتر؛ اینجا دوباره وارد نمی‌شود.");
  const out = (label, v) => field(info, label, el("output", v || "—"));
  out("خدمت", lead ? demo.services[lead.service] : ""); out("منبع", lead?.source); out("کارشناس فروش", lead?.owner); out("BMI", lead?.bmi ? faDigits(lead.bmi) : "");
  out("بیمه پایه", lead?.consultation?.insurance); out("بیمه تکمیلی", lead?.consultation?.supplementary);
  for (const [k, v, wide] of extra) field(info, k, el("output", v || "—"), wide);
}
function consultRecord(c) {
  const lead = demo.state.leads.find(l => l.id === c.leadId), form = el("form", undefined, "panel cc-record bt-form"); form.dataset.personId = c.personId; if (lead) form.dataset.leadId = lead.id;
  form.append(recordHead(person(c.personId), `${pa.consultTypes[c.type].name} · مسئول: ${c.owner} · از ${c.from}`, tagOf(consultStatus[c.status])));
  leadSummary(form, lead, [["تلفن بیمار", faDigits(demo.people.find(p => p.id === c.personId)?.phone || "—")], ["تاریخ", jalaliText(c.date)], ["یادداشت درخواست", c.note, true]]);
  if (typeof personDocsBox === "function") form.append(personDocsBox(c.personId));
  if (c.status === "open") {
    const g = section(form, "نتیجهٔ مشاوره", "«نوبت مطب» همین بیمار را به تقویم نوبت‌دهی می‌برد؛ رزرو عمل بعد از مراجعهٔ حضوری در اتاق قوتی است. با مراجعهٔ حضوری، مشاوره خودکار بسته می‌شود.");
    const outcome = field(g, "نتیجه", el("select")); options(outcome, [{ id: "", name: "انتخاب کنید" }, ...pa.outcomesFor(c.type).map(id => ({ id, name: pa.consultOutcomes[id] }))], "");
    const target = field(g, "مقصد ارجاع", el("select")); options(target, [{ id: "", name: "انتخاب کنید" }, ...pa.referTargetsFor(c.type).map(id => ({ id, name: pa.referTargets[id] }))], "");
    const date = field(g, "تاریخ پیگیری", dateInput(""));
    const note = field(g, "توضیح", el("textarea"), true); note.maxLength = 300;
    const sync = () => { target.closest(".bt-field").hidden = outcome.value !== "refer"; date.closest(".bt-field").hidden = !(outcome.value === "follow" || (outcome.value === "refer" && target.value === "sales")); };
    outcome.addEventListener("change", sync); target.addEventListener("change", sync); sync();
    actionsBar(form, submitButton("ثبت نتیجه"));
    form.addEventListener("submit", e => {
      e.preventDefault(); guarded("consults-status", () => {
        const r = pa.resolveConsult(c.id, outcome.value, { note: note.value, date: readDate(date), target: target.value });
        consultsState.open = null;
        if (outcome.value === "booking") { beginBooking(r.lead, r.lead.service === "ampoule" ? "ampoule" : "obesity"); message("demo-appointment-status", `مشاوره بسته شد؛ برای ${person(c.personId)} نوبت مطب را از تقویم انتخاب کنید.`); return; }
        renderConsults(); message("consults-status", `${person(c.personId)}: ${pa.consultOutcomes[outcome.value]}${outcome.value === "refer" ? ` · ${pa.referTargets[target.value]}` : ""}.`);
      });
    });
  } else field(section(form, "نتیجه"), pa.consultOutcomes[c.outcome] || (c.outcome === "arrived" ? "مراجعهٔ حضوری" : consultStatus[c.status][0]), el("output", c.resultNote || "—"), true);
  const hist = el("details", undefined, "auto-fields"); hist.open = true; hist.append(el("summary", "سابقه"), renderHistory(c.history)); form.append(hist);
  return form;
}
function patientChoices() { return demo.people.filter(p => demo.state.leads.some(l => l.personId === p.id) || demo.state.cases.some(c => c.personId === p.id)).map(p => ({ id: p.id, name: p.name })); }
function consultNewForm() {
  const form = el("form", undefined, "panel cc-record bt-form");
  form.append(recordHead("مشاورهٔ جدید", "برای بیمار ثبت‌شده؛ بیمار تازه از ورودی لید ثبت می‌شود."));
  const g = section(form, "درخواست");
  const who = field(g, "بیمار", el("select")); options(who, [{ id: "", name: "بیمار را انتخاب کنید" }, ...patientChoices()], "");
  const type = field(g, "نوع", el("select")); options(type, Object.entries(pa.consultTypes).map(([id, v]) => ({ id, name: v.name })), "surgeon");
  const from = field(g, "ارجاع از", el("select")); options(from, ["کال‌سنتر", "پذیرش", "اتاق قوتی", "پشتیبانی", "تغذیه", "پزشک"], "کال‌سنتر");
  const date = field(g, "تاریخ", dateInput(todayISO)), note = field(g, "یادداشت", el("textarea"), true); note.maxLength = 300;
  actionsBar(form, submitButton("ثبت"));
  form.addEventListener("submit", e => { e.preventDefault(); guarded("consults-status", () => { const c = pa.openConsult(who.value, "", type.value, from.value, note.value.trim(), readDate(date) || todayISO); consultsState.open = c.id; renderConsults(); message("consults-status", "مشاوره ثبت شد."); }); });
  return form;
}

// ── ویزیت آنلاین تغذیه (آنلاین، آمپول، قبل عمل، بعد عمل) ─────────────
const nutritionState = { preset: "custom", from: "", to: "", group: "all", status: "open", mode: "board", open: null, ready: false };
function renderNutrition() {
  syncPatient();
  const root = byId("nutrition-root"); if (!root) return; root.replaceChildren();
  if (!nutritionState.ready) { nutritionState.from = addDays(todayISO, -30); nutritionState.to = addDays(todayISO, 60); nutritionState.ready = true; }
  const back = action("بازگشت به فهرست", () => { nutritionState.open = null; renderNutrition(); }, "text-button cc-back");
  if (nutritionState.open === "new") { root.append(back, nutritionNewForm()); return; }
  const current = nutritionState.open && demo.state.nutritionVisits.find(v => v.id === nutritionState.open);
  if (current) { root.append(back, nutritionRecord(current)); return; }
  // دور ۶: تغذیهٔ قبل و بعد عمل جزو مسیر جراحی و پشتیبانی است؛ اینجا فقط رژیم اختصاصی (آنلاین و آمپول).
  const dedicated = v => !["preop", "postop"].includes(v.group); if (["preop", "postop"].includes(nutritionState.group)) nutritionState.group = "all";
  const count = g => demo.state.nutritionVisits.filter(v => v.status === "open" && dedicated(v) && (g === "all" || v.group === g)).length;
  const bar = el("div", undefined, "panel list-filters");
  bar.append(dateRangeControl(nutritionState, renderNutrition, "تاریخ ویزیت"),
    selectFilter("گروه بیمار", [["all", `همه (${faDigits(count("all"))} باز)`], ...Object.entries(pa.nutritionGroups).filter(([k]) => !["preop", "postop"].includes(k)).map(([k, v]) => [k, `${v} (${faDigits(count(k))})`])], nutritionState.group, v => { nutritionState.group = v; renderNutrition(); }),
    selectFilter("نمایش", [["board", "بورد"], ["list", "فهرست"]], nutritionState.mode, v => { nutritionState.mode = v; renderNutrition(); }),
    action("ویزیت جدید", () => { nutritionState.open = "new"; renderNutrition(); }));
  root.append(bar);
  const shown = demo.state.nutritionVisits.filter(v => v.status !== "cancelled" && dedicated(v) && (nutritionState.group === "all" || v.group === nutritionState.group) && (v.status === "open" ? (!nutritionState.to || v.dueDate <= nutritionState.to) : inRange(v.dueDate, nutritionState))).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const open = v => { nutritionState.open = v.id; renderNutrition(); };
  if (nutritionState.mode === "board") {
    const board = el("div", undefined, "board");
    // ستون‌های جدا برای «قبل عمل» و «بعد عمل» (بعد عمل: مرحلهٔ ویزیت از روز عمل تا موعد ویزیت)
    const g = nutritionState.group, stageOf = v => { const sg = demo.state.surgeries.filter(x => (x.caseId === v.caseId || demo.state.cases.find(c => c.id === x.caseId)?.personId === v.personId) && x.status === "completed").at(-1); if (!sg) return "s14"; const d = Math.round((Date.parse(v.dueDate) - Date.parse(sg.actualDate || sg.date)) / 864e5); return d < 30 ? "s14" : d < 70 ? "s45" : d < 135 ? "s90" : d < 225 ? "s180" : d < 315 ? "s270" : "s365"; };
    const cols = g === "postop" ? [["s14", "۲ هفته"], ["s45", "۱.۵ ماه"], ["s90", "۳ ماه"], ["s180", "۶ ماه"], ["s270", "۹ ماه"], ["s365", "یک سال"], ["visited", "ویزیت‌شده"]]
      : g === "preop" ? [["unpaid", "نوبت قبل عمل · پرداخت‌نشده"], ["paid", "نوبت قبل عمل · پرداخت‌شده یا داخل بستهٔ عمل"], ["visited", "ویزیت قبل عمل انجام شد"]] : pa.nutritionColumns;
    const colOf = v => g === "postop" ? (v.status === "visited" ? "visited" : stageOf(v)) : pa.nutritionColumn(v) === "followup" && g === "preop" ? "paid" : pa.nutritionColumn(v);
    for (const [col, label] of cols) {
      const items = shown.filter(v => colOf(v) === col), c = el("section", undefined, `board-col${col === "visited" ? " done" : ""}`), head = el("header");
      head.append(el("h4", label), el("span", faDigits(items.length), "tag neutral")); c.append(head);
      for (const v of items) { const card = el("article", undefined, `task-card${v.status === "open" && v.dueDate < todayISO ? " state-overdue" : ""}`); card.dataset.personId = v.personId; card.append(action(person(v.personId), () => open(v), "row-open"), el("p", `${pa.nutritionGroups[v.group]} · ${jalaliText(v.dueDate)}${v.scheduled ? "" : " (هماهنگ‌نشده)"}`, "muted")); if (v.payment !== "unpaid") card.append(el("span", pa.payments[v.payment], "tag success")); c.append(card); }
      if (!items.length) c.append(el("p", "—", "muted"));
      board.append(c);
    }
    root.append(board);
  } else {
    const wrap = el("div", undefined, "panel list-table"), table = el("table", undefined, "bt-table"), head = el("tr"), body = el("tbody");
    for (const h of ["نام", "گروه", "مرحله", "تاریخ", "پرداخت", "از"]) { const th = el("th", h); th.scope = "col"; head.append(th); }
    const thead = el("thead"); thead.append(head); table.append(thead, body); wrap.append(table); root.append(wrap);
    for (const v of shown) rowWith(body, person(v.personId), () => open(v), [pa.nutritionGroups[v.group], Object.fromEntries(pa.nutritionColumns)[pa.nutritionColumn(v)], jalaliText(v.dueDate), pa.payments[v.payment], v.from]).dataset.personId = v.personId;
    if (!shown.length) emptyRow(body, "ویزیتی با این فیلترها نیست.", 6);
  }
}
function nutritionRecord(v) {
  const lead = demo.state.leads.find(l => l.id === v.leadId), form = el("form", undefined, "panel cc-record bt-form"); form.dataset.personId = v.personId;
  form.append(recordHead(person(v.personId), `ویزیت آنلاین تغذیه · ${pa.nutritionGroups[v.group]} · از ${v.from || "سیستم"}`, tagOf(nutritionStatus[v.status])));
  const surg = v.caseId && demo.state.surgeries.filter(x => x.caseId === v.caseId).at(-1);
  leadSummary(form, lead, [["مرحله", Object.fromEntries(pa.nutritionColumns)[pa.nutritionColumn(v)]], ...(surg ? [["عمل", `${surg.type} · ${jalaliText(surg.actualDate || surg.date)}`]] : []), ["یادداشت درخواست", v.note, true]]);
  if (v.status === "open") {
    const g = section(form, "هماهنگی و پرداخت", v.group === "preop" ? "ثبت ویزیت، مورد «تغذیه» چک‌لیست قبل عمل را خودکار تیک می‌زند." : "");
    const date = field(g, "زمان ویزیت", dateInput(v.scheduled ? v.dueDate : ""));
    const pay = field(g, "پرداخت", el("select")); options(pay, Object.entries(pa.payments).filter(([k]) => k !== "package" || ["preop", "postop"].includes(v.group)).map(([id, name]) => ({ id, name })), v.payment);
    const vis = section(form, "ثبت ویزیت"), note = field(vis, "خلاصهٔ ویزیت و برنامهٔ غذایی", el("textarea"), true); note.maxLength = 600;
    const six = el("label", undefined, "check-chip"), sixBox = el("input"); sixBox.type = "checkbox"; six.append(sixBox, el("span", "ویزیت ۶ ماهه بعدی ساخته شود")); vis.append(six);
    const reason = textInput("", 200); reason.placeholder = "علت لغو";
    actionsBar(form,
      action("ذخیرهٔ هماهنگی", () => guarded("nutrition-status", () => { const dt = readDate(date); if (dt && (dt !== v.dueDate || !v.scheduled)) pa.scheduleNutrition(v.id, dt); pa.setNutritionPayment(v.id, pay.value); renderNutrition(); message("nutrition-status", "هماهنگی ویزیت ثبت شد."); })),
      action("ویزیت انجام شد", () => guarded("nutrition-status", () => { const dt = readDate(date) || todayISO; if (!v.scheduled || dt !== v.dueDate) pa.scheduleNutrition(v.id, dt, { past: true }); pa.setNutritionPayment(v.id, pay.value); pa.visitNutrition(v.id, note.value, { sixMonth: sixBox.checked }); nutritionState.open = null; renderNutrition(); message("nutrition-status", `ویزیت ${person(v.personId)} ثبت شد.`); }), "text-button"),
      reason, action("لغو", () => guarded("nutrition-status", () => { pa.cancelNutrition(v.id, reason.value); nutritionState.open = null; renderNutrition(); }), "text-button"));
  } else if (v.result) field(section(form, "نتیجه"), "خلاصهٔ ویزیت", el("output", v.result), true);
  const labBox = el("details", undefined, "bt-section"); labBox.append(el("summary", "آزمایش‌ها"));
  const readLabs = labResultFields(labBox, v.labResults);
  labBox.append(action("ذخیرهٔ آزمایش‌ها", () => guarded("nutrition-status", () => {
    v.labResults = Object.fromEntries(Object.entries(readLabs()).filter(([, value]) => value));
    storeSoon(); message("nutrition-status", "نتایج آزمایش ذخیره شد.");
  }))); form.append(labBox);
  const hist = el("details", undefined, "auto-fields"); hist.open = true; hist.append(el("summary", "سابقه"), renderHistory(v.history)); form.append(hist);
  return form;
}
function nutritionNewForm() {
  const form = el("form", undefined, "panel cc-record bt-form");
  form.append(recordHead("ویزیت آنلاین تغذیهٔ جدید", "گروه بیمار از وضعیت پرونده‌اش خودکار تعیین می‌شود (قبل عمل، بعد عمل، آمپول یا آنلاین)."));
  const g = section(form, "درخواست"), who = field(g, "بیمار", el("select")); options(who, [{ id: "", name: "بیمار را انتخاب کنید" }, ...patientChoices()], "");
  const from = field(g, "ارجاع از", el("select")); options(from, ["کال‌سنتر", "پذیرش", "اتاق قوتی", "پشتیبانی", "پزشک"], "کال‌سنتر");
  const note = field(g, "یادداشت", el("textarea"), true); note.maxLength = 300;
  actionsBar(form, submitButton("ثبت"));
  form.addEventListener("submit", e => { e.preventDefault(); guarded("nutrition-status", () => { if (!who.value) throw new Error("بیمار را انتخاب کنید."); const v = pa.referToNutrition(who.value, from.value, note.value.trim()); nutritionState.open = v.id; renderNutrition(); message("nutrition-status", `در گروه «${pa.nutritionGroups[v.group]}» ثبت شد.`); }); });
  return form;
}

// ── آماده‌سازی قبل عمل (بعد از ثبت قوتی) ───────────────────────────
const preopState = { preset: "custom", from: "", to: "", status: "open", hospital: "all", open: null, ready: false };
const preopItems = caseId => demo.mizitoChecklist(caseId).filter(i => i.index !== undefined);
// درمانی (فتق، کیسه صفرا) مرحلهٔ قبل عمل ندارد؛ فقط اتاق قوتی، مالی و توضیحات روز عمل (تصمیم مدیر ۲۷ آبان).
// «آمادگی عمل» (تصمیم مدیر ۱۴۰۵/۰۹/۲۸): مدارک و مالی یک‌جا؛ همهٔ عمل‌های رزروشده، درمانی هم (درمانی فقط مالی دارد).
const preopRows = () => demo.state.surgeries.filter(s => s.status === "planned").map(s => ({ s, c: demo.state.cases.find(c => c.id === s.caseId) })).filter(r => r.c);
const preopNeedsDocs = s => pa.isObesity(s.type);
const preopDocsDone = (s, c) => !preopNeedsDocs(s) || preopItems(c.id).every(i => i.done);
const preopFinanceDone = s => !demo.state.financeWorkflow || !!s.finance;
function renderPreop() {
  syncPatient();
  const root = byId("preopcheck-root"); if (!root) return; root.replaceChildren();
  if (!preopState.ready) { preopState.preset = "all"; preopState.from = ""; preopState.to = ""; preopState.ready = true; } // همهٔ عمل‌های رزروشده، هر تاریخی
  const current = preopState.open && preopRows().find(r => r.s.id === preopState.open);
  if (current) { root.append(action("بازگشت به فهرست", () => { preopState.open = null; renderPreop(); }, "text-button cc-back"), preopRecord(current)); return; }
  const hospitals = [...new Set(preopRows().map(r => r.s.location))];
  const body = listShell(root, [
    dateRangeControl(preopState, renderPreop, "تاریخ عمل"),
    selectFilter("وضعیت", [["open", "ناقص (مدارک یا مالی)"], ["docs", "مدارک ناقص"], ["fin", "مالی ثبت‌نشده"], ["done", "کامل"], ["all", "همه"]], preopState.status, v => { preopState.status = v; renderPreop(); }),
    selectFilter("بیمارستان", [["all", "همهٔ بیمارستان‌ها"], ...hospitals.map(h => [h, h])], preopState.hospital, v => { preopState.hospital = v; renderPreop(); }),
  ], ["نام", "تاریخ عمل", "نوع عمل", "بیمارستان", "مدارک", "مالی", "موعد تکمیل"]);
  const monthKey = iso => sheetDate(iso).slice(0, 7);
  const statusOk = (s, c) => { const d = preopDocsDone(s, c), f = preopFinanceDone(s); return { all: true, done: d && f, open: !d || !f, docs: !d, fin: !f }[preopState.status] ?? true; };
  const shown = preopRows().filter(({ s, c }) => inRange(s.date, preopState) && (preopState.hospital === "all" || s.location === preopState.hospital) && statusOk(s, c)).sort((a, b) => a.s.date.localeCompare(b.s.date));
  for (const { s, c } of shown) {
    const items = preopItems(c.id), n = items.filter(i => i.done).length, due = addDays(s.date, -2), late = n < items.length && due < todayISO;
    const dueCell = el("span", jalaliText(due)); if (late) dueCell.append(el("small", " · دارای تأخیر", "late"));
    const docsCell = preopNeedsDocs(s) ? el("span", `${faDigits(n)}/${faDigits(items.length)}`, `tag ${n === items.length ? "success" : late ? "cc-tag-due" : "cc-tag-follow"}`) : el("span", "لازم نیست", "tag neutral");
    const finCell = el("span", preopFinanceDone(s) ? "ثبت شد" : "ثبت نشده", `tag ${preopFinanceDone(s) ? "success" : "cc-tag-due"}`);
    const tr = rowWith(body, person(c.personId), () => { preopState.open = s.id; renderPreop(); }, [jalaliText(s.date), s.type, s.location, docsCell, finCell, preopNeedsDocs(s) ? dueCell : "—"]);
    tr.dataset.caseId = c.id; tr.dataset.personId = c.personId;
  }
  if (!shown.length) emptyRow(body, "عملی با این فیلترها برنامه‌ریزی نشده است. بعد از ثبت برنامهٔ عمل در اتاق قوتی، مدارک و مالی آن اینجا دیده می‌شود.", 7);
}
function preopRecord({ s, c }) {
  const rec = el("article", undefined, "panel cc-record bt-form"); rec.dataset.caseId = c.id; rec.dataset.personId = c.personId;
  const items = preopItems(c.id), n = items.filter(i => i.done).length;
  rec.append(recordHead(person(c.personId), `${s.type} · ${s.location} · ${jalaliText(s.date)} · پشتیبان ${s.supportOwner}`, el("span", `${faDigits(n)}/${faDigits(items.length)}`, `tag ${n === items.length ? "success" : "cc-tag-follow"}`)));
  rec.append(el("p", `موعد تکمیل: ${jalaliText(addDays(s.date, -2))} · یادآوری به بیمار: ${jalaliText(addDays(s.date, -1))} ساعت ۲۰:۳۰`, "data-message"));
  const set = el("fieldset", undefined, "bt-section preop-docs-fin"), ul = el("ul", undefined, "checklist"); set.append(el("legend", "مدارک و مالی"));
  // مالی عمل در همین بخش: وضعیت، جمع‌ها و دکمهٔ ثبت یا ویرایش (فرم مالی همان فرم «مالی عمل» است).
  const fin = el("div", undefined, "preop-fin"), fdone = preopFinanceDone(s);
  fin.append(el("strong", "مالی عمل: "), el("span", fdone ? "ثبت شد" : "ثبت نشده", `tag ${fdone ? "success" : "cc-tag-due"}`));
  if (s.finance?.totals) fin.append(el("small", ` دریافت بانکی ${formatNumber(s.finance.totals.bank || 0)} · چک ${formatNumber(s.finance.totals.cheques || 0)} (ریال)`, "muted"));
  if (typeof canView !== "function" || canView("patientfinance")) fin.append(action(fdone ? "ویرایش مالی عمل" : "ثبت مالی عمل", () => openPatientFinance(s.id), "text-button"));
  set.append(fin);
  set.append(el("h4", "مدارک قبل عمل", "preop-docs-h"));
  if (!preopNeedsDocs(s)) set.append(el("p", "عمل درمانی مدارک قبل عمل ندارد.", "muted"));
  const nut = demo.state.nutritionVisits.find(v => v.key === `preop:${s.id}`);
  for (const i of preopNeedsDocs(s) ? items : []) {
    const key = `${c.id}:${i.index}`, li = el("li", undefined, i.done ? "done" : ""), l = el("label"), box = el("input"); box.type = "checkbox"; box.checked = i.done;
    box.addEventListener("change", () => { demo.setMizitoTask(c.id, i.index, box.checked); demo.state.preopLog[key] = box.checked ? demo.now() : ""; renderPreop(); });
    l.append(box, el("span", i.label)); li.append(l);
    // مدرک همین مورد: از سایت (با موبایل و کد ملی) یا بارگذاری دستی؛ بارگذاری دستی تیک همین مورد را می‌زند.
    const dt = typeof intake === "object" ? intake.docTypes.find(x => x.check === i.index) : null;
    if (dt) { for (const d of intake.docsFor(c.id).filter(x => x.docType === dt.id)) { const url = d.fileId ? `/api/files/get?id=${encodeURIComponent(d.fileId)}` : d.remoteId ? `/api/integrations/site/file?id=${encodeURIComponent(d.remoteId)}` : ""; if (url) li.append(action(`مدرک (${intake.statusNames[d.status] || d.status})`, () => window.open(url, "_blank", "noopener"), "text-button preop-doc")); }
      const up = el("input"); up.type = "file"; up.accept = ".pdf,image/*"; up.className = "preop-upload"; up.setAttribute("aria-label", `بارگذاری ${i.label}`);
      up.addEventListener("change", async () => { const f = up.files[0]; if (!f) return; try { if (f.size > 10 * 1024 * 1024) throw Error("حجم فایل بیش از ۱۰ مگابایت است."); const b64 = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = no; r.readAsDataURL(f); });
        const res = await fetch("/api/files/upload", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fileName: f.name, mime: f.type, contentBase64: b64 }) }); const j = await res.json(); if (!res.ok) throw Error(j.error || "بارگذاری نشد.");
        intake.data.docs.push({ id: `doc-${globalThis.clinicId ? globalThis.clinicId(() => ++intake.data.seq) : ++intake.data.seq}`, remoteId: "", fileId: j.id, caseId: c.id, personId: c.personId, docType: dt.id, fileName: f.name.slice(0, 120), mime: f.type, size: f.size, receivedAt: demo.now(), status: "approved", by: staffName(internal.me), reviewedAt: demo.now(), source: "manual" });
        demo.setMizitoTask(c.id, i.index, true); demo.state.preopLog[key] = demo.now(); renderPreop(); if (typeof storeSoon === "function") storeSoon(); } catch (e) { message("preopcheck-status", e.message, true); } });
      const upl = el("label", undefined, "text-button preop-upload-label"); upl.append(document.createTextNode("بارگذاری مدرک"), up); li.append(upl); }
    if (i.label === "تغذیه") { // نوع خوردن (ریزه‌خواری / درشت‌خواری) و یادداشتش جلوی همین مورد؛ با فرم تغذیهٔ پزشک یکی است.
      const nd = c.doctor?.nutrition || {}, box2 = el("span", undefined, "preop-eating"), kind = el("select"), note = textInput(nd["یادداشت نوع خوردن"] || "", 60);
      options(kind, doctorForms.nutrition.groups[0][1]["نوع خوردن"], nd["نوع خوردن"] || "ثبت نشده"); kind.setAttribute("aria-label", "نوع خوردن"); note.placeholder = "یادداشت نوع خوردن"; note.setAttribute("aria-label", "یادداشت نوع خوردن");
      const save = () => { c.doctor = { ...(c.doctor || {}), nutrition: { ...(c.doctor?.nutrition || {}), "نوع خوردن": kind.value, "یادداشت نوع خوردن": note.value.trim().slice(0, 60) } }; if (typeof storeSoon === "function") storeSoon(); };
      kind.addEventListener("change", save); note.addEventListener("change", save); box2.append(kind, note); li.append(box2); }
    if (i.label === "تغذیه" && nut && nut.status === "open") li.append(action("ویزیت تغذیهٔ قبل عمل", () => { nutritionState.open = nut.id; navigateToView("nutrition"); }, "text-button"));
    if (i.done && demo.state.preopLog[key]) li.append(el("small", timestamp(demo.state.preopLog[key]), "muted")); ul.append(li);
  }
  set.append(ul); rec.append(set);
  const bar = el("div", undefined, "bt-actions cc-actions"); bar.append(action("پروندهٔ بیمار", () => openCase(c.id), "text-button"), action("اتاق قوتی", () => openUnifiedRoom(c.id), "text-button")); rec.append(bar);
  return rec;
}

// ── جلسات گروهی تغذیه ─────────────────────────────────────────────
const sessionsState = { preset: "custom", from: "", to: "", stage: "all", status: "open", open: null, ready: false };
function renderGroupSessions() {
  const root = byId("groupsessions-root"); if (!root) return; root.replaceChildren();
  if (!sessionsState.ready) { sessionsState.from = addDays(todayISO, -14); sessionsState.to = addDays(todayISO, 30); sessionsState.ready = true; }
  const current = sessionsState.open && pa.groupSessions().find(g => g.key === sessionsState.open);
  if (current) { root.append(action("بازگشت به فهرست", () => { sessionsState.open = null; renderGroupSessions(); }, "text-button cc-back"), sessionRecord(current)); return; }
  const body = listShell(root, [
    dateRangeControl(sessionsState, renderGroupSessions, "هفتهٔ جلسه"),
    selectFilter("مرحله", [["all", "همهٔ مرحله‌ها"], ...pa.sessionStages.map(([d, l]) => [String(d), l])], sessionsState.stage, v => { sessionsState.stage = v; renderGroupSessions(); }),
    selectFilter("وضعیت", [["open", "برگزارنشده"], ["held", "برگزار شده"], ["all", "همه"]], sessionsState.status, v => { sessionsState.status = v; renderGroupSessions(); }),
  ], ["جلسه", "زمان جلسه", "شرکت‌کنندگان", "چک‌لیست", "وضعیت"]);
  // زمان هر مرحله مثل جدول نوبت‌دهی: روز هفته، ساعت و نوع جلسه
  const times = (demo.state.groupSessionTimes ||= {}), tbox = el("details", undefined, "cc-auto-details"); tbox.append(el("summary", "زمان جلسات گروهی (روز و ساعت هر مرحله)"));
  const tg = el("div", undefined, "bt-grid"), ins = {};
  for (const [d, l] of pa.sessionStages) { const t = times[d] || {}, wd = el("select"), tm = el("input"), md = el("select"); options(wd, ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"].map((n, i) => ({ id: String(i), name: n })), String(t.weekday ?? 3)); tm.value = t.time || "18:00"; tm.inputMode = "numeric"; tm.maxLength = 5; options(md, ["آنلاین و حضوری", "آنلاین", "حضوری"], t.mode || "آنلاین و حضوری");
    for (const [x, n] of [[wd, "روز"], [tm, "ساعت"], [md, "نوع"]]) x.setAttribute("aria-label", `${n} جلسهٔ ${l}`);
    const row = el("div", undefined, "bt-field bt-wide gs-time"); row.append(el("span", `جلسهٔ ${l}`), wd, tm, md); tg.append(row); ins[d] = [wd, tm, md]; }
  tbox.append(tg, action("ذخیرهٔ زمان جلسات", () => { for (const [d, [wd, tm, md]] of Object.entries(ins)) { const t = normalizeDigits(tm.value).trim(); if (!/^\d{1,2}:\d{2}$/.test(t)) { message("groupsessions-status", "ساعت را مثل ۱۸:۰۰ بنویسید.", true); return; } times[d] = { weekday: Number(wd.value), time: t, mode: md.value }; } renderGroupSessions(); message("groupsessions-status", "زمان جلسات ذخیره شد."); if (typeof storeSoon === "function") storeSoon(); }, "refresh-button"));
  root.prepend(tbox);
  const sessionWhen = g => { const t = times[g.days]; if (!t) return `هفتهٔ ${jalaliText(g.week)}`; const d = addDays(g.week, (t.weekday - persianWeekday(g.week) + 7) % 7); return `${dayLabel(d)} · ${faDigits(t.time)} · ${t.mode}`; };
  const shown = pa.groupSessions().filter(g => inRange(g.week, sessionsState) && (sessionsState.stage === "all" || String(g.days) === sessionsState.stage) && (sessionsState.status === "all" || (sessionsState.status === "held") === g.state.held)).sort((a, b) => a.week.localeCompare(b.week) || a.days - b.days);
  for (const g of shown) rowWith(body, `جلسهٔ ${g.label}`, () => { sessionsState.open = g.key; renderGroupSessions(); }, [sessionWhen(g), faDigits(g.members.length), `${faDigits(g.state.checks.filter(Boolean).length)}/${faDigits(pa.sessionChecklist.length)}`, el("span", g.state.held ? "برگزار شده" : "برگزارنشده", `tag ${g.state.held ? "success" : "cc-tag-new"}`)]);
  if (!shown.length) emptyRow(body, "جلسه‌ای در این بازه نیست. جلسه‌ها از عمل‌های تأییدشده («عمل انجام شد») خودکار ساخته می‌شوند.", 5);
}
function sessionRecord(g) {
  const rec = el("article", undefined, "panel cc-record bt-form");
  rec.append(recordHead(`جلسهٔ ${g.label}`, `هفتهٔ ${jalaliText(g.week)} تا ${jalaliText(addDays(g.week, 6))} · ${faDigits(g.members.length)} بیمار`, el("span", g.state.held ? "برگزار شده" : "برگزارنشده", `tag ${g.state.held ? "success" : "cc-tag-new"}`)));
  const people = section(rec, "شرکت‌کنندگان", "بیمارانی که موعد این مرحله‌شان در همین هفته است.");
  // حضور هر بیمار: حضوری / آنلاین / شرکت نکرد. حضوری یا آنلاین ← ویزیت همین مرحله در «پیگیری ویزیت» انجام‌شده و بیمار به مرحلهٔ بعد می‌رود.
  const st = demo.state.groupSessions[g.key] ||= { checks: pa.sessionChecklist.map(() => false), held: false }; st.attendance ||= {};
  const stageLabel = { 14: "ویزیت دو هفته", 45: "ویزیت یک‌ونیم ماه", 90: "ویزیت سه ماه", 180: "ویزیت شش ماه", 270: "ویزیت نه ماه" }[g.days];
  const tbl = el("table", undefined, "bt-table"), tb = el("tbody"), hr = el("tr"); for (const h of ["بیمار", "تاریخ عمل", "حضور"]) hr.append(el("th", h)); const th = el("thead"); th.append(hr); tbl.append(th, tb);
  for (const m of g.members) { const tr = el("tr"), sel = el("select"); options(sel, [{ id: "", name: "ثبت نشده" }, { id: "inperson", name: "حضوری" }, { id: "online", name: "آنلاین" }, { id: "absent", name: "شرکت نکرد" }], st.attendance[m.personId] || "");
    sel.setAttribute("aria-label", `حضور ${person(m.personId)}`);
    sel.addEventListener("change", () => { st.attendance[m.personId] = sel.value;
      const f = demo.state.followups.find(x => x.caseId === m.caseId && x.label === stageLabel && x.status !== "done");
      if (f && (sel.value === "inperson" || sel.value === "online")) { f.status = "done"; f.missed = false; f.doneAt = demo.now(); f.result = `جلسهٔ گروهی ${g.label} · ${sel.value === "online" ? "آنلاین" : "حضوری"}`; demo.state.cases.find(c => c.id === m.caseId)?.history.push({ at: demo.now(), text: `${stageLabel}: ${f.result}` }); }
      // شرکت نکرد: بیمار باز هم به مرحلهٔ بعد می‌رود، ولی این ویزیت در چک‌لیست حضور قرمز می‌ماند.
      if (f && sel.value === "absent") { f.status = "done"; f.missed = true; f.doneAt = demo.now(); f.result = `جلسهٔ گروهی ${g.label} · شرکت نکرد`; demo.state.cases.find(c => c.id === m.caseId)?.history.push({ at: demo.now(), text: `${stageLabel}: شرکت نکرد` }); }
      message("groupsessions-status", sel.value === "absent" ? `${person(m.personId)} شرکت نکرد؛ به مرحلهٔ بعد رفت و این ویزیت در چک‌لیست حضور قرمز شد.` : `${person(m.personId)} ثبت شد${f ? "؛ ویزیت این مرحله انجام‌شده و بیمار به مرحلهٔ بعد رفت" : ""}.`);
      if (typeof storeSoon === "function") storeSoon(); });
    const nameCell = el("td"); nameCell.append(action(person(m.personId), () => openCase(m.caseId), "row-open")); const sc = el("td"); sc.append(sel); tr.append(nameCell, el("td", jalaliText(m.surgery)), sc); tb.append(tr); }
  if (!g.members.length) { const tr = el("tr"), td = el("td", "بیماری برای این مرحله در این هفته نیست.", "bt-empty"); td.colSpan = 3; tr.append(td); tb.append(tr); }
  const wrapT = el("div", undefined, "list-table"); wrapT.append(tbl); people.append(wrapT);
  const set = el("fieldset", undefined, "bt-section"), ul = el("ul", undefined, "checklist"); set.append(el("legend", "چک‌لیست جلسه"));
  pa.sessionChecklist.forEach((text, i) => { const li = el("li", undefined, g.state.checks[i] ? "done" : ""), l = el("label"), box = el("input"); box.type = "checkbox"; box.checked = g.state.checks[i]; box.disabled = g.state.held; box.addEventListener("change", () => guarded("groupsessions-status", () => { pa.toggleSession(g.key, i); renderGroupSessions(); })); l.append(box, el("span", text)); li.append(l); ul.append(li); });
  set.append(ul); rec.append(set);
  if (!g.state.held) { const bar = el("div", undefined, "bt-actions cc-actions"); bar.append(action("برگزار شد", () => guarded("groupsessions-status", () => { pa.holdSession(g.key); renderGroupSessions(); message("groupsessions-status", "جلسه برگزارشده ثبت شد."); }))); rec.append(bar); }
  return rec;
}

// ── پشتیبانی: فقط تماس‌ها، ویزیت‌های بعدی، خرید محصول و ارجاع (چک‌لیست جراحی اینجا نیست) ──
function supportExtras(c) {
  const box = el("div", undefined, "support-extras"), owner = demo.state.surgeries.filter(s => s.caseId === c.id && s.status === "completed").at(-1)?.supportOwner || "";
  const buys = demo.state.productPurchases.filter(p => p.caseId === c.id);
  const pset = el("details", undefined, "auto-fields"); pset.append(el("summary", `خرید محصولات (${faDigits(buys.length)})`));
  const ul = el("ul"); for (const p of buys) ul.append(el("li", `${p.product} · ${faDigits(p.quantity)} عدد · ${jalaliText(p.date)} · ${p.owner}`)); if (!buys.length) ul.append(el("li", "خریدی ثبت نشده است.", "muted")); pset.append(ul);
  const row = el("div", undefined, "checklist-add"), prod = el("select"), qty = el("input"), status = el("span", undefined, "data-message");
  options(prod, pa.products, pa.products[0]); prod.setAttribute("aria-label", "محصول"); qty.inputMode = "numeric"; qty.value = "1"; qty.setAttribute("aria-label", "تعداد"); qty.className = "qty-input";
  row.append(prod, qty, action("ثبت خرید", () => { try { pa.addPurchase(c.id, { product: prod.value, quantity: qty.value, date: todayISO, owner: owner || "پشتیبانی" }); renderSupport(); } catch (e) { status.textContent = e.message; status.classList.add("warning"); } }, "text-button"), status);
  pset.append(row); box.append(pset);
  const refs = demo.state.referrals.filter(r => r.personId === c.personId), rset = el("details", undefined, "auto-fields"); rset.append(el("summary", `ارجاع‌ها (${faDigits(refs.length)})`));
  const rl = el("ul"); for (const r of refs) rl.append(el("li", `${r.from} به ${demo.referralTargets[r.to]} · ${r.status === "open" ? "باز" : `رسیدگی شد${r.result ? `: ${r.result}` : ""}`}`)); for (const v of demo.state.nutritionVisits.filter(v => v.personId === c.personId)) rl.append(el("li", `ویزیت تغذیه (${pa.nutritionGroups[v.group]}) · ${nutritionStatus[v.status][0]}`)); if (!rl.children.length) rl.append(el("li", "ارجاعی ثبت نشده است.", "muted")); rset.append(rl);
  const rrow = el("div", undefined, "checklist-add"), note = textInput("", 300), rstatus = el("span", undefined, "data-message"); note.placeholder = "یادداشت ارجاع"; note.setAttribute("aria-label", "یادداشت ارجاع");
  const refer = (to) => { try { if (!note.value.trim()) throw new Error("یادداشت ارجاع لازم است."); if (to === "beauty") demo.refer(c.personId, "beauty", `پشتیبانی · ${owner || "پشتیبان"}`, note.value.trim(), c.service); else pa.referToNutrition(c.personId, `پشتیبانی · ${owner || "پشتیبان"}`, note.value.trim()); renderSupport(); } catch (e) { rstatus.textContent = e.message; rstatus.classList.add("warning"); } };
  rrow.append(note, action("ارجاع به زیبایی", () => refer("beauty"), "text-button"), action("ارجاع به ویزیت تغذیه", () => refer("nutrition"), "text-button"), rstatus);
  rset.append(rrow); box.append(rset);
  return box;
}

// نام سراسری در لحظهٔ اجرا خوانده می‌شود تا نسخه‌های بازنویسی‌شده (مثل تقویم جلسات در 86-calendars.js) اجرا شوند، نه نسخهٔ قدیمی.
const patientWorkRenderers = { consults: () => renderConsults(), nutrition: () => renderNutrition(), preopcheck: () => renderPreop(), groupsessions: () => renderGroupSessions() };
document.addEventListener("clinic:view", e => { syncPatient(); patientWorkRenderers[e.detail]?.(); });
patientWorkRenderers[location.hash.slice(1)]?.();
