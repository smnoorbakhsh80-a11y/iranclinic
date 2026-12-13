"use strict";
// سناریوهای آزمون: ده‌ها بیمار ساختگی با همان تابع‌های واقعی پنل از همهٔ مسیرها رد می‌شوند (لید، نوبت، حضور/عدم حضور، پذیرش،
// صندوق، رزرو و انجام عمل با مالی و اقلام، پیگیری‌ها، آمپول، زیبایی، مدارک سایت، پیام، باشگاه، هزینه‌ها).
// هر خطای قاعده به تفکیک مرحله ثبت می‌شود تا عارضه‌یابی شود. فقط دادهٔ ساختگی؛ با بازخوانی صفحه پاک می‌شود.

// BEGIN SCENARIO MODEL
function runScenarios(x, { n = 60, days = 150, seed = 11 } = {}) {
  const { d, fin, club, beauty, pa, intake, inbox, reports } = x, today = x.today();
  let r = seed; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)], chance = p => rnd() < p;
  const addDays = (iso, k) => { const t = new Date(`${iso}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); };
  const out = { people: 0, leads: 0, booked: 0, arrived: 0, noShow: 0, bills: 0, surgeries: 0, completed: 0, ampoule: 0, doses: 0, beautySales: 0, beautyCalls: 0, docs: 0, messages: 0, costs: 0, errors: {} };
  const step = (name, fn) => { try { return fn(); } catch (e) { (out.errors[name] ||= []).push(e.message); return null; } };
  d.state.financeWorkflow = true;
  const sources = ["دایرکت اینستا", "تماس مستقیم ۰۹۲۰", "تماس مستقیم ۰۹۲۱ (سایت)", "فرم سایت", "ارجاع", "بله", "باکس اینستا", "ورودی مطب (ووایپ)"];
  const types = ["اسلیو", "اسلیو", "اسلیو", "اسلیو", "مینی بای‌پس", "اسلیوپلاس", "اسلیو/کیسه صفرا", "فتق", "کیسه صفرا"];
  const visitSvc = { surgery: "sv-visit-body", ampoule: "sv-spartina-25", beauty: "sv-rf" };
  for (let i = 1; i <= n; i++) {
    const p = step("ثبت بیمار", () => d.registerPerson({ name: `بیمار آزمون ${i}`, phone: `0912999${String(10000 + i).slice(1)}` })); if (!p) continue; out.people++;
    const service = rnd() < 0.6 ? "surgery" : rnd() < 0.65 ? "ampoule" : "beauty", src = pick(sources), start = addDays(today, -Math.floor(rnd() * days));
    const lead = step("ثبت لید", () => d.createLead(p.id, src, pick(d.owners), service)); if (!lead) continue; out.leads++;
    lead.receivedDate = start; lead.history[0].at = `${start}T07:00:00Z`;
    if (!chance(0.75)) continue; // لید بدون نوبت
    const vdate = addDays(start, Math.floor(rnd() * 8)); if (vdate > today) continue;
    const a = step("نوبت", () => { for (const t of d.slotTimes) { try { return d.book({ personId: p.id, source: src, owner: lead.owner, service, date: vdate, time: t, leadId: lead.id }); } catch (e) { if (!/پر|ظرفیت|رزرو|نوبت دارد/.test(e.message)) throw e; } } throw new Error("ساعت خالی نبود."); }); if (!a) continue; out.booked++;
    const roll = rnd();
    if (roll < 0.17) { step("عدم حضور", () => d.setStatus(a.id, "no_show", "بی‌پاسخ")); out.noShow++; continue; }
    if (roll < 0.23) { step("لغو نوبت", () => d.setStatus(a.id, "cancelled", "زمان؛ انصراف بیمار")); continue; }
    step("حضور", () => d.setStatus(a.id, "arrived")); out.arrived++;
    step("پذیرش", () => d.admit(a.id, "اولین مراجعه", "ثبت نشده", "ثبت نشده"));
    if (chance(0.85)) step("صورتحساب صندوق", () => { const svc = fin.services.find(s => s.id === visitSvc[service]); fin.saveBill({ date: vdate, patientId: p.id, appointmentId: a.id, lines: [{ serviceId: svc.id, qty: 1 }], discounts: { center: 0, doctor: 0 }, payments: chance(0.8) ? [{ method: "pos", posId: "pos-1", amount: svc.priceFree }] : [], acceptDebt: true }); out.bills++; });
    const c = d.state.cases.find(k => k.id === a.caseId);
    if (service === "surgery" && chance(0.6)) {
      const sdate = addDays(vdate, 7 + Math.floor(rnd() * 25)), type = pick(types);
      if (chance(0.92)) step("قیمت اتاق قوتی", () => d.saveRoom(c.id, { "قیمت": String(1_200_000_000 + Math.floor(rnd() * 6) * 50_000_000) }));
      const s = step("رزرو عمل", () => { if (d.state.surgeryScheduleEnabled && !d.state.surgeryDays.includes(sdate)) d.setSurgeryDay(sdate, true); d.planSurgery(c.id, sdate, pick(d.surgeryLocations), type, pick(d.supportOwners)); return d.state.surgeries.filter(z => z.caseId === c.id).at(-1); }); if (!s) continue; out.surgeries++;
      if (chance(0.08)) { step("لغو عمل", () => d.cancelSurgery(s.id)); continue; }
      const full = chance(0.85);
      if (full || sdate <= today) step("مالی عمل", () => d.saveSurgeryFinance(s.id, { equipmentPayments: [{ amount: "450000000", account: chance(0.95) ? pick(fin.receivingAccounts()).label : "حساب ناشناس", counterparty: fin.parties.find(z => z.id === "supplier-1").name, taxAmount: "0" }], roomPayments: [{ amount: "200000000", settlement: "واریز بانکی", counterparty: "کادر اتاق عمل (جمعی)" }], cheques: [], receipts: (() => { const price = Number(c.room?.["قیمت"] || 0), rest = price - 650_000_000; return rest > 0 && chance(0.85) ? [{ amount: String(rest), bank: pick(fin.banks).name, reference: `S${i}`, date: sdate <= today ? sdate : today }] : []; })(), hospitalDebt: "0", hospitalTax: "0", companyShare: "0", recordedBy: "مسئول مالی" }));
      for (const [k, done] of Object.entries(c.mizitoChecklist || [])) if (!done && chance(0.7) && /اسلیو|بای/.test(type)) step("چک‌لیست قبل عمل", () => d.setMizitoTask(c.id, Number(k), true));
      if (sdate <= today && s.finance) {
        if (chance(0.9)) step("کادر و اقلام", () => d.recordDoctor(s.id, { members: d.doctorCatalog.members.slice(0, 3), items: /فتق|کیسه/.test(type) ? [{ name: "لیگاشور", quantity: 1 }] : [{ name: "کارتریج آبی", quantity: 3 + Math.floor(rnd() * 3) }, { name: "کارتریج طلایی", quantity: 1 }, { name: "لیگاشور", quantity: 1 }] }));
        if (s.doctorRecord && step("تأیید انجام عمل", () => d.completeSurgery(s.id, sdate))) {
          out.completed++;
          for (const f of d.state.followups.filter(f => f.surgeryId === s.id && f.dueDate <= today)) if (chance(0.78)) f.status = "done";
          if (chance(0.4)) step("خرید پودر در پشتیبانی", () => pa.addPurchase(c.id, { product: "پودر پروتئین", quantity: 1 + Math.floor(rnd() * 2), date: addDays(sdate, 20) > today ? today : addDays(sdate, 20), owner: s.supportOwner }));
          if (chance(0.25)) step("ارجاع به زیبایی", () => d.refer(p.id, "beauty", "پشتیبانی", "علاقه به خدمات پوست"));
        }
      } else if (s.status === "planned") {
        const l = step("لینک مدارک", () => intake.createLink(c.id, `scenario${String(i).padStart(4, "0")}${"x".repeat(20)}`));
        if (l) for (const t of ["blood", "sono", "endoscopy"]) if (chance(0.6)) { const doc = step("رسیدن مدرک", () => intake.receive({ token: l.token, docType: t, fileName: `${t}.pdf`, mime: "application/pdf", size: 200000 })); if (doc) { out.docs++; if (chance(0.6)) step("بررسی مدرک", () => intake.review(doc.id, { decision: chance(0.85) ? "approve" : "reject", note: "ناخوانا", by: "پذیرش" })); } }
      }
    }
    if (service === "ampoule") {
      out.ampoule++; let dd = vdate; const total = 1 + Math.floor(rnd() * 10);
      for (let k = 0; k < total && dd <= today; k++) { step("تزریق آمپول", () => d.saveAmpouleDose(c.id, { date: dd, medicine: pick(["اسپارتینا", "مونجارو"]), dose: pick([2.5, 2.5, 3.75, 5]), unit: "میلی‌گرم", provider: "پذیرش" })); out.doses++; dd = addDays(dd, 6 + Math.floor(rnd() * (k > 3 ? 30 : 8))); }
    }
    if (chance(0.15)) step("پیام بیمار", () => { inbox.receive({ channel: pick(["instagram", "bale", "whatsapp"]), externalId: `scn-${i}`, name: p.name, phone: p.phone, text: "سلام، سؤال داشتم دربارهٔ نوبت بعدی", at: `${addDays(today, -Math.floor(rnd() * 2))}T0${3 + Math.floor(rnd() * 5)}:00:00Z` }); out.messages++; });
  }
  // زیبایی: لیدهای خودکار بعد از عمل و ارجاع‌ها پیگیری می‌شوند؛ بخشی رزرو و خرید.
  beauty.sync();
  for (const call of beauty.data.calls.filter(k => k.auto).slice()) {
    if (!chance(0.7)) continue;
    const booked = chance(0.35), cdate = call.nextDate && call.nextDate <= today ? call.nextDate : today;
    const res = step("تماس زیبایی", () => beauty.saveCall({ personId: call.personId, seller: call.seller, callDate: cdate, callStatus: chance(0.75) ? "پاسخ داد" : "پاسخ نداد", need: pick(beauty.lists.needs.slice(0, 6)), offered: "پکیج مو ۳ ماهه (PRP و مزو)", result: booked ? "نوبت رزرو شد" : "در حال تصمیم‌گیری", nextDate: booked ? "" : addDays(today, 3), bookedService: booked ? "PRP / PRF" : "", bookedDate: booked ? addDays(cdate, 2) > today ? today : addDays(cdate, 2) : "" }));
    if (res) out.beautyCalls++;
    if (res && booked && chance(0.7)) step("فروش زیبایی", () => { const item = pick(beauty.catalog); beauty.saveSale({ personId: call.personId, date: res.bookedDate, seller: call.seller, payStatus: "پرداخت شده", lines: [{ serviceId: item.id }], payments: chance(0.85) ? [{ method: "pos", posId: "pos-2", amount: item.price }] : [] }); out.beautySales++; });
  }
  // خرید ماهانهٔ اقلام اتاق عمل (شیت «خریدهای بیمارستانی») با فاکتور خرید
  for (let m = Math.ceil(days / 30); m >= 0; m--) step("فاکتور خرید اقلام عمل", () => fin.saveFactor({ type: "purchase", date: addDays(today, -m * 30), partyId: "supplier-1", costCenter: "surgery", lines: [["p-cart-blue", 25], ["p-cart-gold", 6], ["p-ligasure", 6]].map(([productId, qty]) => ({ productId, qty, warehouseId: "wh-or" })), tax: false }));
  // هزینه‌های جاری و تبلیغات ماه‌ها (برای گزارش مالی و هزینهٔ هر لید)
  for (let m = 0; m < Math.ceil(days / 30); m++) {
    const date = addDays(today, -m * 30);
    for (const [name, amount, center] of [["اجاره", 900_000_000, "clinic"], ["مارکتینگ", 700_000_000, "marketing"], ["پذیرایی", 40_000_000, "clinic"], ["کالای پزشکی کلینیک", 120_000_000, "clinic"]]) step("ثبت هزینه", () => { const acc = fin.accounts.find(a => a.name === name); fin.saveCost({ kind: "cost", date, costCenter: center, moein: acc.code, payments: [{ method: "card", bankId: "bank-b", ref: `S${m}`, amount }] }); out.costs++; });
    if (reports) { const key = date.slice(0, 7); reports.costs[key] = { "دایرکت اینستا": 1_500_000_000, "تماس مستقیم ۰۹۲۱ (سایت)": 900_000_000, "باکس اینستا": 600_000_000 }; }
  }
  // تغذیه: بخشی هماهنگ، پرداخت و ویزیت می‌شود.
  pa.sync();
  for (const v of (d.state.nutritionVisits || []).filter(v => v.status === "open")) { if (!chance(0.6)) continue; step("ویزیت تغذیه", () => { pa.scheduleNutrition(v.id, v.dueDate <= today ? v.dueDate : today, { past: v.dueDate < today }); pa.setNutritionPayment(v.id, v.group === "preop" || v.group === "postop" ? "package" : "paid"); if (v.dueDate <= today) pa.visitNutrition(v.id, "ویزیت انجام شد"); }); }
  // کیف پول باشگاه در خرید زیبایی
  club.sync();
  for (const m of Object.values(club.data.members).filter(m => club.balance(m.personId) >= 1350).slice(0, 5)) step("خرید زیبایی با کیف پول", () => { const laser = beauty.catalog.find(z => z.name === "فول بادی"); beauty.saveSale({ personId: m.personId, date: today, seller: "قاسمی", payStatus: "پرداخت شده", lines: [{ serviceId: laser.id }], payments: [{ method: "wallet", amount: laser.price }] }); out.beautySales++; });
  club.sync(); fin.sync(); beauty.sync();
  for (const m of Object.keys(club.data.members)) if (chance(0.08)) step("نظرسنجی", () => club.recordNps(m, Math.floor(rnd() * 11)));
  return out;
}
// END SCENARIO MODEL

// ── صفحهٔ «سناریوهای آزمون» (تمرین و طراحی، فقط مدیر) ─────────────────
const scenarioState = { result: null };
function renderScenarios() {
  const root = byId("scenarios-root"); if (!root) return; root.replaceChildren();
  root.append(el("p", "ده‌ها بیمار ساختگی با همان قواعد واقعی از همهٔ مسیرها رد می‌شوند تا همهٔ صفحه‌ها، اتوماسیون‌ها و گزارش‌ها با حجم واقعی‌نما آزمایش شوند. هر قاعده‌ای که مسیر را متوقف کند پایین فهرست می‌شود. با بازخوانی صفحه همه پاک می‌شود.", "data-message"));
  const f = el("form", undefined, "panel bt-form checklist-add"), n = textInput("60", 3); n.setAttribute("aria-label", "تعداد بیمار"); f.append(el("span", "تعداد بیمار:"), n, submitButton("اجرای سناریوها"));
  f.addEventListener("submit", e => { e.preventDefault(); guarded("scenarios-status", () => { if (internal.me !== "manager") throw new Error("فقط مدیر."); const k = Math.min(200, Math.max(5, Number(normalizeDigits(n.value)) || 60)); scenarioState.result = runScenarios({ d: demo, fin, club, beauty, pa, intake, inbox, reports, today: () => todayISO }, { n: k }); renderAll?.(); renderScenarios(); message("scenarios-status", "سناریوها اجرا شد؛ میز کار، گزارش‌ها و همهٔ صفحه‌ها را ببینید."); }); });
  root.append(f);
  const x = scenarioState.result; if (!x) return;
  repCards(root, [["بیمار", x.people], ["لید", x.leads], ["نوبت", x.booked, `حاضر ${faDigits(x.arrived)} · غایب ${faDigits(x.noShow)}`], ["صورتحساب", x.bills], ["رزرو عمل", x.surgeries, `انجام ${faDigits(x.completed)}`], ["آمپول", x.ampoule, `${faDigits(x.doses)} تزریق`], ["زیبایی", x.beautyCalls, `${faDigits(x.beautySales)} فروش`], ["مدرک سایت", x.docs], ["پیام", x.messages]]);
  const errs = Object.entries(x.errors);
  root.append(el("h3", errs.length ? "قاعده‌هایی که مسیر را متوقف کردند (عارضه‌یابی)" : "هیچ مرحله‌ای متوقف نشد."));
  if (errs.length) finTable(root, ["مرحله", "تعداد", "پیام‌ها"], errs.map(([k, v]) => [k, faDigits(v.length), [...new Set(v)].slice(0, 3).join(" · ")]), "");
  root.append(action("رفتن به گزارش بخش‌ها", () => navigateToView("reportsmgmt"), "text-button"), action("رفتن به کارهای امروز من", () => navigateToView("mydesk"), "text-button"));
}
document.addEventListener("clinic:view", e => { if (e.detail === "scenarios") renderScenarios(); });
if (location.hash === "#scenarios") renderScenarios();
