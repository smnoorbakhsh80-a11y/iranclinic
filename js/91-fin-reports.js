"use strict";
// گزارش‌های جامع مالی (فاز F3، درخواست مدیر ۱۴۰۵/۰۹/۱۳؛ موارد ۵، ۶، ۷، ۸، ۹ و ۱۶).
// قاعده‌ها: دادهٔ ثبت‌نشده صفر نیست و «ثبت نشده» نوشته می‌شود؛ کنار هر عدد منبع و شمارهٔ سندش می‌آید؛
// پذیرش‌های تاریخی CRM و واریزی‌های شیت سند پنل ندارند و منبعشان جدا نوشته می‌شود. چیزی ثبت یا تغییر نمی‌شود.
// [کلید، عنوان، گروه]؛ گروه‌ها در یک ردیف عنوان‌دار کنار هم می‌آیند.
const FR_GROUPS = { ops: "گزارش‌های عملیاتی", acc: "حساب‌ها و خزانه", audit: "کنترل و حسابرسی" };
const FR_KINDS = [["reception", "پذیرش‌ها و دریافت‌ها", "ops"], ["surgery", "عمل‌ها: مصرف و مالی", "ops"], ["usage", "مصرف کالا", "ops"], ["cost", "بهای هر پرونده و هزینهٔ جاری", "ops"], ["parties", "گردش طرف حساب‌ها", "acc"], ["ledger", "مرور حساب", "acc"], ["overdue", "اقساط معوق", "acc"]];
const FR_ROOM_KINDS = ["surgery", "overdue"]; // اتاق قوتی (نقش room-fin)
const FR_SERVICE = { surgery: "جراحی", ampoule: "آمپول", beauty: "زیبایی", clinic: "کلینیک" };
const FR_MOVE_KIND = { "or-use": "مصرف عمل", "ampoule-dose": "تزریق آمپول", "factor-sale": "فروش به بیمار", "factor-preturn": "برگشت از خرید", "wh-transfer": "حوالهٔ بین انبار", count: "کسری انبارگردانی", manual: "خروج دستی", "or-record": "ثبت اتاق عمل (بدون سند انبار)" };
const frMoney = v => v === null || v === undefined || Number.isNaN(v) ? "ثبت نشده" : Number(v).toLocaleString("fa-IR");
const frNum = v => { const t = String(v ?? "").replace(/[۰-۹]/g, c => "۰۱۲۳۴۵۶۷۸۹".indexOf(c)).replace(/[٠-٩]/g, c => "٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/[,٬\s]/g, ""); return t !== "" && Number.isFinite(Number(t)) ? Number(t) : null; };
const frSum = (list, k) => list.reduce((n, r) => n + (r[k] || 0), 0);
// جمع ستونی که بعضی ردیف‌هایش «ثبت نشده» است، ناقص گفته می‌شود نه کامل.
const frTotal = (list, k) => { const missing = list.filter(r => r[k] === null || r[k] === undefined).length; return `${frMoney(frSum(list, k))}${missing ? ` (${faDigits(missing)} ردیف ثبت نشده)` : ""}`; };
const frVouchers = (kinds, id) => fin.data.vouchers.filter(v => v.status !== "void" && kinds.includes(v.source?.kind) && v.source.id === id);
const frVno = vs => vs.map(v => faDigits(v.fixedNo)).join("، ");
const frAllowed = () => finCanUse() ? FR_KINDS : FR_KINDS.filter(([k]) => FR_ROOM_KINDS.includes(k));
function frOpenPatient(personId, caseId) {
  const c = (caseId && demo.state.cases.find(x => x.id === caseId)) || demo.state.cases.find(x => x.personId === personId); if (!c) return;
  selectedCaseId = c.id; patientOverviewTab = "finance"; navigateToView("patientfiles");
}
const frWho = (personId, caseId) => personId ? action(person(personId), () => frOpenPatient(personId, caseId), "row-open") : "ثبت نشده";
function frCards(root, items) { const cards = el("div", undefined, "ov-cards fin-sm-cards"); for (const [t, v, sub] of items) { const c = el("article", undefined, "summary-card"); c.append(el("span", t, "card-label"), el("strong", v), el("small", sub, "card-foot")); cards.append(c); } root.append(cards); }
function frTable(root, title, head, rows, empty, onRow) {
  if (title) root.append(el("h3", title));
  const body = finTable(root, head, rows.map(r => r.cells), empty);
  if (onRow && rows.length) [...body.children].forEach((tr, i) => { tr.tabIndex = 0; tr.classList.add("fr-click"); tr.addEventListener("click", e => { if (!e.target.closest("button")) onRow(rows[i]); }); tr.addEventListener("keydown", e => { if (e.key === "Enter") onRow(rows[i]); }); });
  return body;
}

// ── ۵. پذیرش‌ها: هر صورتحساب با بیمار، تاریخ، خدمت، پزشک، ریز پرداخت، سند و قسط ─────────
function frReceptionRows(s) {
  const csv = new Map((demo.state.csvReceptionBills || []).map(b => [b.sourceId, b])), appts = new Map(demo.state.appointments.map(a => [a.id, a])), out = [];
  for (const b of fin.data.bills) {
    if (!inRange(b.date, s)) continue;
    const src = b.crmSource ? csv.get(b.crmSource) : null, f = src?.fields || {}, a = appts.get(b.appointmentId), n = k => frNum(f[k]);
    const methods = src ? [["نقدی", n("مبلغ نقدی")], ["کارتخوان", n("مبلغ کارتخوان")], ["کارت‌به‌کارت", n("مبلغ کارت به کارت")], ["درگاه", n("مبلغ درگاه")], ["طرف حساب", n("مبلغ واریزی به طرف حساب")], ["ودیعه", n("ودیعه")], ["کیف پول", n("مبلغ کیف پول")]]
      : (b.payments || []).map(p => [fin.methods[p.method] || p.method, Number(p.amount) || 0]);
    const inst = fin.data.installments.filter(i => i.source?.kind === "bill" && i.source.id === b.id), vs = frVouchers(["bill", "bill-payment"], b.id);
    out.push({ date: b.date, personId: b.patientId, caseId: a?.caseId, source: b.importedHistorical ? "CRM" : "صورتحساب پنل",
      service: (b.rows || []).map(r => r.service?.name).filter(Boolean).join("، ") || src?.service || "ثبت نشده", section: f["بخش"] || (b.rows || []).map(r => fin.sections.find(x => x.id === r.service?.sectionId)?.name).filter(Boolean)[0] || "ثبت نشده",
      doctor: f["پزشک"] || a?.provider || "ثبت نشده", payable: b.payable ?? null, discount: src ? n("مجموع تخفیفات") : (b.center || 0) + (b.fromDoctor || 0) + (b.festival || 0), paid: b.paid ?? null, remaining: b.remaining ?? null,
      paidBy: methods.filter(([, v]) => v).map(([k, v]) => `${k} ${frMoney(v)}`).join("؛ ") || "—",
      doc: b.crmSource ? (f["شماره ثابت سند"] ? `CRM ${faDigits(f["شماره ثابت سند"])}` : "CRM بدون شمارهٔ سند") : frVno(vs) || "بدون سند",
      inst: inst.length ? inst.reduce((t, i) => t + i.amount - i.paid, 0) : 0, instCount: inst.length });
  }
  // صورتحساب فرم پذیرش (بلوک مالی پذیرش)؛ اگر برای همان نوبت صورتحساب جدا هست، دوباره شمرده نمی‌شود (همان قاعدهٔ sync).
  for (const r of demo.state.receptions) {
    if (!r.invoice || r.importedHistorical || fin.data.bills.some(b => b.appointmentId && b.appointmentId === r.appointmentId)) continue;
    const day = String(r.at || "").slice(0, 10); if (!inRange(day, s)) continue;
    const inv = r.invoice, c = demo.state.cases.find(x => x.id === r.caseId), a = appts.get(r.appointmentId), vid = fin.data.synced[`reception-invoice:${r.id}`], v = fin.data.vouchers.find(x => x.id === vid);
    const methods = [["نقدی", inv.cash], ["کارتخوان", inv.card], ["طرف حساب", inv.counterpartyPayment], ["ودیعه", inv.deposit]];
    out.push({ date: day, personId: c?.personId, caseId: c?.id, source: "فرم پذیرش", service: inv.note || FR_SERVICE[c?.service] || "ثبت نشده", section: FR_SERVICE[c?.service] || "ثبت نشده", doctor: a?.provider || "ثبت نشده",
      payable: inv.payable ?? null, discount: (inv.centerDiscount || 0) + (inv.doctorDiscount || 0) + (inv.festivalDiscount || 0), paid: inv.paid ?? null, remaining: inv.remaining ?? null,
      paidBy: methods.filter(([, x]) => x).map(([k, x]) => `${k} ${frMoney(x)}`).join("؛ ") || "—", doc: v ? faDigits(v.fixedNo) : "بدون سند", inst: inv.installment || 0, instCount: inv.installment ? 1 : 0 });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
// علت ماندهٔ صفر (درخواست مالی ۱۴۰۵/۰۹/۲۱): مبلغ هست ولی پرداخت و مانده صفر؛ از ریز پرداخت علت را می‌گوید، وگرنه «نامشخص».
function frZeroWhy(r) {
  if (!(r.payable > 0) || r.paid || r.remaining) return "";
  const t = r.paidBy || ""; if (/طرف حساب/.test(t)) return "واریز به طرف حساب"; if (/ودیعه/.test(t)) return "تسویه از ودیعه"; if (/کیف پول/.test(t)) return "کیف پول باشگاه";
  if (r.discount >= r.payable) return "تخفیف کامل"; return "نامشخص؛ دادهٔ ناقص (پرداخت ثبت نشده)";
}
function renderFrReception(root, s, bar) {
  const all = frReceptionRows(s), sections = [...new Set(all.map(r => r.section))].sort(), doctors = [...new Set(all.map(r => r.doctor))].sort();
  bar.append(selectFilter("بخش", [["", `همه (${faDigits(all.length)})`], ...sections.map(x => [x, `${x} (${faDigits(all.filter(r => r.section === x).length)})`])], s.section || "", v => { s.section = v; rerenderFin(); }),
    selectFilter("پزشک", [["", "همه"], ...doctors.map(x => [x, x])], s.doctor || "", v => { s.doctor = v; rerenderFin(); }));
  const rows = all.filter(r => (!s.section || r.section === s.section) && (!s.doctor || r.doctor === s.doctor));
  const head = ["تاریخ", "بیمار", "بخش", "خدمت", "پزشک", "مبلغ صورتحساب", "تخفیف", "پرداختی", "ریز پرداخت", "مانده", "علت ماندهٔ صفر", "اقساط باز", "شمارهٔ سند", "منبع"];
  const raw = r => [sheetDate(r.date), person(r.personId), r.section, r.service, r.doctor, r.payable, r.discount, r.paid, r.paidBy, frZeroWhy(r) ? "" : r.remaining, frZeroWhy(r), r.inst, r.doc, r.source];
  bar.append(action("خروجی اکسل", () => finDownload("گزارش-پذیرش", [{ name: "پذیرش‌ها", headers: head, rows: rows.map(raw) }])));
  frCards(root, [["پذیرش در بازه", faDigits(rows.length), `${faDigits(new Set(rows.map(r => r.personId)).size)} بیمار`], ["مبلغ صورتحساب", frTotal(rows, "payable"), "ریال"], ["پرداختی", frTotal(rows, "paid"), "ریال"], ["مانده", frTotal(rows, "remaining"), `ریال · ${faDigits(rows.filter(r => r.remaining > 0).length)} بدهکار`]]);
  frTable(root, "", head, rows.map(r => ({ r, cells: [jalaliText(r.date), frWho(r.personId, r.caseId), r.section, r.service, r.doctor, frMoney(r.payable), frMoney(r.discount), frMoney(r.paid), r.paidBy, frZeroWhy(r).startsWith("نامشخص") ? "نامشخص" : frMoney(r.remaining), frZeroWhy(r) || "—", r.instCount ? `${frMoney(r.inst)} (${faDigits(r.instCount)})` : "—", r.doc, r.source] })), "پذیرشی در این بازه نیست.");
}

// ── ۶. عمل‌ها: قیمت، دریافتی، اتاق عمل، بهای اقلام، حاشیهٔ مستقیم ─────────
function frSurgeryRows(s) {
  const out = [], withOp = new Set(demo.state.surgeries.map(x => x.caseId)), sheetOf = id => (demo.state.surgeryFinance || []).find(f => f.caseId === id) || null;
  for (const x of demo.state.surgeries) {
    if (x.status === "cancelled") continue; const date = x.actualDate || x.date; if (!inRange(date, s)) continue;
    const c = demo.state.cases.find(k => k.id === x.caseId) || {}, room = c.room || {}, f = x.finance, imp = f ? null : sheetOf(c.id);
    const price = frNum(String(room["قیمت"] || "").replace(/\D/g, "")) || null, items = x.doctorRecord?.items || [];
    const moves = fin.data.moves.filter(m => m.source?.kind === "or-use" && m.source.id === x.id);
    const itemCost = !items.length ? 0 : moves.length >= items.length ? moves.reduce((n, m) => n + (m.cost || 0), 0) : null;
    const orCost = f ? (f.roomPayments || []).reduce((n, r) => n + (Number(r.amount) || 0), 0) : imp ? imp.payments.filter(p => p.kind === "اتاق عمل").reduce((n, p) => n + (p.amount || 0), 0) : null;
    const received = f ? (f.totals?.equipment || 0) + (f.totals?.room || 0) + (f.totals?.cheques || 0) + (f.totals?.bank || 0) : imp ? imp.sum : null;
    const docs = frVouchers(["surgery-finance", "surgery-revenue", "surgery-receipt"], x.id);
    out.push({ date, personId: c.personId, caseId: c.id, type: x.type || room["نوع عمل"] || "ثبت نشده", hospital: x.location || room["بیمارستان"] || "ثبت نشده", status: x.status === "completed" ? "انجام‌شده" : "رزرو",
      items: items.map(i => `${i.name} ×${faDigits(i.quantity)}`).join("، ") || (x.doctorRecord ? "بدون اقلام" : "ثبت نشده"), price, received, orCost, itemCost,
      margin: price !== null && orCost !== null && itemCost !== null ? price - orCost - itemCost : null, balance: price !== null && received !== null ? price - received : null,
      finSource: f ? "ثبت پنل" : imp ? "شیت ثبت واریزی" : "ثبت نشده", doc: frVno(docs) || "بدون سند" });
  }
  // بیمارانی که فقط واریزی شیت دارند (رکورد عمل در پنل نیست): تاریخ اولین واریزی؛ تاریخ عمل نامعلوم است.
  for (const imp of demo.state.surgeryFinance || []) {
    if (withOp.has(imp.caseId)) continue; const date = imp.payments.map(p => p.date).filter(Boolean).sort()[0]; if (!date || !inRange(date, s)) continue;
    const orCost = imp.payments.filter(p => p.kind === "اتاق عمل").reduce((n, p) => n + (p.amount || 0), 0);
    out.push({ date, personId: imp.personId, caseId: imp.caseId, type: imp.type || "ثبت نشده", hospital: imp.hospital || "ثبت نشده", status: "از شیت واریزی", items: "ثبت نشده", price: null, received: imp.sum, orCost, itemCost: null, margin: null, balance: null, finSource: "شیت ثبت واریزی", doc: "بدون سند" });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
function renderFrSurgery(root, s, bar) {
  const all = frSurgeryRows(s), hospitals = [...new Set(all.map(r => r.hospital))].sort();
  bar.append(selectFilter("بیمارستان", [["", `همه (${faDigits(all.length)})`], ...hospitals.map(x => [x, `${x} (${faDigits(all.filter(r => r.hospital === x).length)})`])], s.hospital || "", v => { s.hospital = v; rerenderFin(); }),
    selectFilter("وضعیت", [["", "همه"], ["انجام‌شده", "انجام‌شده"], ["رزرو", "رزرو"], ["از شیت واریزی", "فقط واریزی شیت"]], s.status || "", v => { s.status = v; rerenderFin(); }));
  const rows = all.filter(r => (!s.hospital || r.hospital === s.hospital) && (!s.status || r.status === s.status));
  const head = ["تاریخ", "بیمار", "نوع عمل", "بیمارستان", "وضعیت", "اقلام مصرفی", "قیمت توافق", "دریافتی از بیمار", "هزینهٔ اتاق عمل", "بهای اقلام", "حاشیهٔ مستقیم", "مانده بیمار", "منبع مالی", "شمارهٔ سند"];
  const raw = r => [sheetDate(r.date), person(r.personId), r.type, r.hospital, r.status, r.items, r.price, r.received, r.orCost, r.itemCost, r.margin, r.balance, r.finSource, r.doc];
  bar.append(action("خروجی اکسل", () => finDownload("گزارش-عمل", [{ name: "عمل‌ها", headers: head, rows: rows.map(raw) }])));
  frCards(root, [["عمل در بازه", faDigits(rows.length), `${faDigits(rows.filter(r => r.status === "انجام‌شده").length)} انجام‌شده`], ["قیمت توافق", frTotal(rows, "price"), "ریال"], ["دریافتی از بیمار", frTotal(rows, "received"), "ریال"], ["حاشیهٔ مستقیم", frTotal(rows, "margin"), "قیمت منهای اتاق عمل و اقلام"]]);
  root.append(el("p", "حاشیهٔ مستقیم فقط وقتی حساب می‌شود که قیمت، هزینهٔ اتاق عمل و بهای همهٔ اقلام ثبت شده باشد؛ وگرنه «ثبت نشده» است، نه صفر.", "muted"));
  frTable(root, "", head, rows.map(r => ({ r, cells: [jalaliText(r.date), frWho(r.personId, r.caseId), r.type, r.hospital, r.status, r.items, frMoney(r.price), frMoney(r.received), frMoney(r.orCost), frMoney(r.itemCost), frMoney(r.margin), frMoney(r.balance), r.finSource, r.doc] })), "عملی در این بازه نیست.");
}

// ── ۷. مصرف کالا: هر خروج انبار با بیمار، محل (کلینیک، بیمارستان، اتاق عمل)، شمارهٔ سند و منبع ─────────
function frUsageRows(s) {
  const out = [], P = id => fin.products.find(p => p.id === id), W = id => fin.warehouses.find(w => w.id === id)?.name || "ثبت نشده";
  for (const m of fin.data.moves) {
    if (m.qty >= 0 || !inRange(m.date, s)) continue;
    const k = m.source?.kind, id = m.source?.id; let personId = null, caseId = null, ref = "", place = W(m.warehouseId), doc = frVno(frVouchers(["stock-use"], m.id));
    if (k === "or-use") { const x = demo.state.surgeries.find(y => y.id === id), c = x && demo.state.cases.find(y => y.id === x.caseId); personId = c?.personId; caseId = c?.id; ref = x ? `عمل ${jalaliText(x.actualDate || x.date)}` : "عمل"; if (x?.location) place = `${place} · ${x.location}`; }
    else if (k === "ampoule-dose") { const c = demo.state.cases.find(y => (y.doses || []).some(dd => dd.id === id)); personId = c?.personId; caseId = c?.id; ref = "تزریق"; }
    else if (k === "factor-sale" || k === "factor-preturn") { const f = fin.data.factors.find(y => y.id === id); try { personId = f && fin.party(f.partyId).type === "patient" ? f.partyId : null; } catch { personId = null; } ref = f ? `${fin.factorTypes[f.type] || "فاکتور"} ${faDigits(f.no)}` : "فاکتور"; doc ||= f?.voucherId ? frVno(fin.data.vouchers.filter(v => v.id === f.voucherId)) : ""; }
    else if (k === "count" || k === "wh-transfer") { const list = k === "count" ? fin.data.counts : fin.data.whTransfers, rec = list.find(y => y.id === id); ref = k === "count" ? "انبارگردانی" : "حواله"; doc ||= rec?.voucherId ? frVno(fin.data.vouchers.filter(v => v.id === rec.voucherId)) : ""; }
    out.push({ date: m.date, product: P(m.productId)?.name || "ثبت نشده", group: P(m.productId)?.group || "", warehouse: m.warehouseId, place, kind: FR_MOVE_KIND[k] || k || "ثبت نشده", qty: -m.qty, unit: m.unitCost ?? null, cost: m.cost ?? null, personId, caseId, ref, doc: doc || "بدون سند" });
  }
  // اقلام ثبت‌شده در اتاق عمل که سند انبار ندارند (عمل‌های واردشده): تعداد هست، بها ثبت نشده.
  for (const x of demo.state.surgeries) {
    const date = x.actualDate || x.date; if (x.status === "cancelled" || !x.doctorRecord?.items?.length || !inRange(date, s) || fin.data.moves.some(m => m.source?.kind === "or-use" && m.source.id === x.id)) continue;
    const c = demo.state.cases.find(y => y.id === x.caseId);
    for (const it of x.doctorRecord.items) out.push({ date, product: it.name, group: "", warehouse: "wh-or", place: `اتاق عمل${x.location ? ` · ${x.location}` : ""}`, kind: FR_MOVE_KIND["or-record"], qty: it.quantity || 0, unit: null, cost: null, personId: c?.personId, caseId: c?.id, ref: `عمل ${jalaliText(date)}`, doc: "بدون سند انبار" });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
function renderFrUsage(root, s, bar) {
  const all = frUsageRows(s), kinds = [...new Set(all.map(r => r.kind))];
  bar.append(selectFilter("انبار", [["", "همهٔ انبارها"], ...fin.warehouses.map(w => [w.id, w.name])], s.warehouse || "", v => { s.warehouse = v; rerenderFin(); }),
    selectFilter("نوع مصرف", [["", `همه (${faDigits(all.length)})`], ...kinds.map(x => [x, `${x} (${faDigits(all.filter(r => r.kind === x).length)})`])], s.usageKind || "", v => { s.usageKind = v; rerenderFin(); }));
  const rows = all.filter(r => (!s.warehouse || r.warehouse === s.warehouse) && (!s.usageKind || r.kind === s.usageKind));
  const head = ["تاریخ", "کالا", "محل مصرف", "نوع", "تعداد", "بهای واحد", "بهای کل", "بیمار", "مرجع (عمل، پذیرش، فاکتور)", "شمارهٔ سند"];
  const raw = r => [sheetDate(r.date), r.product, r.place, r.kind, r.qty, r.unit, r.cost, r.personId ? person(r.personId) : "", r.ref, r.doc];
  bar.append(action("خروجی اکسل", () => finDownload("گزارش-مصرف", [{ name: "مصرف", headers: head, rows: rows.map(raw) }, { name: "جمع هر کالا", headers: ["کالا", "تعداد", "بهای کل"], rows: frByProduct(rows).map(g => [g.product, g.qty, g.cost]) }])));
  frCards(root, [["ردیف مصرف", faDigits(rows.length), `${faDigits(new Set(rows.map(r => r.product)).size)} کالا`], ["بهای کل", frTotal(rows, "cost"), "ریال"], ["بدون سند", faDigits(rows.filter(r => /^بدون/.test(r.doc)).length), "ردیف بدون سند حسابداری"]]);
  frTable(root, "جمع هر کالا", ["کالا", "تعداد", "بهای کل"], frByProduct(rows).map(g => ({ cells: [g.product, faDigits(g.qty), g.missing ? `${frMoney(g.cost)} (ناقص)` : frMoney(g.cost)] })), "مصرفی نیست.");
  frTable(root, "ریز مصرف", head, rows.map(r => ({ cells: [jalaliText(r.date), r.product, r.place, r.kind, faDigits(r.qty), frMoney(r.unit), frMoney(r.cost), r.personId ? frWho(r.personId, r.caseId) : "—", r.ref || "—", r.doc] })), "مصرفی در این بازه نیست.");
}
function frByProduct(rows) { const m = new Map(); for (const r of rows) { const g = m.get(r.product) || { product: r.product, qty: 0, cost: 0, missing: false }; g.qty += r.qty; if (r.cost === null) g.missing = true; else g.cost += r.cost; m.set(r.product, g); } return [...m.values()].sort((a, b) => b.cost - a.cost); }

// ── ۸. بهای هر پرونده به تفکیک مرکز، پزشک و خدمت + هزینه‌های جاری کلینیک و زیبایی ─────────
const FR_RUNNING = ["cost", "manual"]; // هزینهٔ جاری: ثبت‌های هزینه و تنخواه و سند دستی؛ بقیه مستقیم (مصرف، عمل، پذیرش)
function frCenterOf(text) { const t = String(text || ""); const c = fin.costCenters.find(x => x.name === t || x.crm === t); return c ? c.id : /آمپول|تزریق/.test(t) ? "ampoule" : /زیبایی/.test(t) ? "beauty" : /جراحی|عمل/.test(t) ? "surgery" : "clinic"; }
function frCostRows(s) {
  const centers = new Map(), get = id => { const key = id || "none"; if (!centers.has(key)) centers.set(key, { id: key, name: fin.costCenters.find(c => c.id === key)?.name || "بدون مرکز هزینه", revenue: 0, crmRevenue: 0, direct: 0, running: 0, patients: new Set(), accounts: new Map() }); return centers.get(key); };
  for (const v of fin.data.vouchers) {
    if (v.status === "void" || !inRange(v.date, s) || !vtypeOk(v, s)) continue; const c = get(v.costCenter), running = FR_RUNNING.includes(v.source?.kind);
    for (const l of v.lines) { const g = l.moein.slice(0, 2), net = (l.debit || 0) - (l.credit || 0);
      if (g === "07" || g === "09") c.revenue -= net; else if (g === "12") c.revenue -= net;
      else if (["06", "13", "17"].includes(g)) { if (running) { c.running += net; const name = fin.accounts.find(a => a.code === l.moein)?.name || l.moein; c.accounts.set(name, (c.accounts.get(name) || 0) + net); } else c.direct += net; }
      if (l.tafsili?.startsWith("party:")) { try { if (fin.party(l.tafsili.slice(6)).type === "patient") c.patients.add(l.tafsili.slice(6)); } catch {} } }
  }
  // صورتحساب‌های CRM سند پنل ندارند؛ درآمدشان جدا و با منبع می‌آید تا با سند پنل جمع نشود.
  const csv = new Map((demo.state.csvReceptionBills || []).map(b => [b.sourceId, b]));
  for (const b of fin.data.bills) if (b.importedHistorical && inRange(b.date, s)) { const f = csv.get(b.crmSource)?.fields || {}, c = get(frCenterOf(f["مرکز هزینه"] || f["بخش"])); c.crmRevenue += b.payable || 0; if (b.patientId) c.patients.add(b.patientId); }
  for (const x of demo.state.surgeries) if (x.status === "completed" && inRange(x.actualDate || x.date, s)) { const c = demo.state.cases.find(k => k.id === x.caseId); if (c?.personId) get("surgery").patients.add(c.personId); }
  return [...centers.values()].map(c => { const cost = c.direct + c.running, n = c.patients.size; return { ...c, cases: n, cost, perCase: n ? Math.round(cost / n) : null, margin: c.revenue + c.crmRevenue - cost }; }).filter(c => c.revenue || c.crmRevenue || c.direct || c.running || c.cases).sort((a, b) => (b.revenue + b.crmRevenue) - (a.revenue + a.crmRevenue));
}
function renderFrCost(root, s, bar) {
  const rows = frCostRows(s), rec = frReceptionRows(s), surg = frSurgeryRows(s).filter(r => r.status === "انجام‌شده");
  const head = ["مرکز", "درآمد (سند پنل)", "درآمد پذیرش CRM", "هزینهٔ مستقیم", "هزینهٔ جاری", "تعداد بیمار", "بهای هر پرونده", "حاشیه"];
  const raw = r => [r.name, r.revenue, r.crmRevenue, r.direct, r.running, r.cases, r.perCase, r.margin];
  const docs = new Map(); for (const r of rec) { const k = `${r.doctor}|${r.section}`, g = docs.get(k) || { doctor: r.doctor, section: r.section, n: 0, payable: 0, discount: 0, remaining: 0 }; g.n++; g.payable += r.payable || 0; g.discount += r.discount || 0; g.remaining += r.remaining || 0; docs.set(k, g); }
  const types = new Map(); for (const r of surg) { const g = types.get(r.type) || { type: r.type, n: 0, price: [], margin: [] }; g.n++; if (r.price !== null) g.price.push(r.price); if (r.margin !== null) g.margin.push(r.margin); types.set(r.type, g); }
  const avg = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null;
  const running = rows.filter(r => r.id === "clinic" || r.id === "beauty").flatMap(r => [...r.accounts.entries()].map(([acc, amt]) => ({ center: r.name, acc, amt }))).sort((a, b) => b.amt - a.amt);
  bar.append(action("خروجی اکسل", () => finDownload("بهای-هر-پرونده", [{ name: "مراکز", headers: head, rows: rows.map(raw) }, { name: "پزشک و بخش", headers: ["پزشک", "بخش", "پذیرش", "مبلغ صورتحساب", "تخفیف", "مانده", "میانگین هر پذیرش"], rows: [...docs.values()].map(g => [g.doctor, g.section, g.n, g.payable, g.discount, g.remaining, Math.round(g.payable / g.n)]) }, { name: "نوع عمل", headers: ["نوع عمل", "تعداد", "میانگین قیمت", "میانگین حاشیهٔ مستقیم"], rows: [...types.values()].map(g => [g.type, g.n, avg(g.price), avg(g.margin)]) }, { name: "هزینهٔ جاری", headers: ["مرکز", "حساب", "مبلغ"], rows: running.map(x => [x.center, x.acc, x.amt]) }])));
  root.append(el("p", "بهای هر پرونده = (هزینهٔ مستقیم + هزینهٔ جاری همان مرکز) ÷ تعداد بیمارِ دارای گردش در بازه. هزینهٔ جاری یعنی ثبت‌های «هزینه و درآمد»، تنخواه و سند دستی؛ بقیهٔ هزینه‌ها (مصرف انبار، اتاق عمل، پذیرش) مستقیم است.", "muted"));
  frTable(root, "به تفکیک مرکز هزینه", head, rows.map(r => ({ cells: [r.name, frMoney(r.revenue), frMoney(r.crmRevenue), frMoney(r.direct), frMoney(r.running), faDigits(r.cases), frMoney(r.perCase), frMoney(r.margin)] })), "سندی در این بازه نیست.");
  frTable(root, "به تفکیک پزشک و بخش (پذیرش)", ["پزشک", "بخش", "پذیرش", "مبلغ صورتحساب", "تخفیف", "مانده", "میانگین هر پذیرش"], [...docs.values()].sort((a, b) => b.payable - a.payable).map(g => ({ cells: [g.doctor, g.section, faDigits(g.n), frMoney(g.payable), frMoney(g.discount), frMoney(g.remaining), frMoney(Math.round(g.payable / g.n))] })), "پذیرشی در این بازه نیست.");
  frTable(root, "به تفکیک نوع عمل", ["نوع عمل", "تعداد انجام‌شده", "میانگین قیمت", "میانگین حاشیهٔ مستقیم"], [...types.values()].map(g => ({ cells: [g.type, faDigits(g.n), frMoney(avg(g.price)), g.margin.length < g.n ? `${frMoney(avg(g.margin))} (${faDigits(g.margin.length)} از ${faDigits(g.n)})` : frMoney(avg(g.margin))] })), "عمل انجام‌شده‌ای در این بازه نیست.");
  frTable(root, "هزینه‌های جاری کلینیک و زیبایی", ["مرکز", "حساب هزینه", "مبلغ"], running.map(x => ({ cells: [x.center, x.acc, frMoney(x.amt)] })), "هزینهٔ جاری در این بازه ثبت نشده.");
}

// ── ۹. بدهکاران و بستانکاران: پرسنل، تأمین‌کننده، پزشک، بیمار و… با ریز گردش ─────────
function frPartyRows(s) {
  const m = new Map(), unmatched = new Map();
  for (const j of fin.journal()) {
    if ((s.to && j.voucher.date > s.to) || !j.tafsili || !vtypeOk(j.voucher, s)) continue;
    if (j.tafsili.startsWith("unmatched:")) { const u = unmatched.get(j.tafsili) || { name: j.tafsili.slice(10) || "بی‌نام", amount: 0, n: 0 }; u.amount += (j.debit || 0) - (j.credit || 0); u.n++; unmatched.set(j.tafsili, u); continue; }
    if (!j.tafsili.startsWith("party:")) continue;
    const x = m.get(j.tafsili) || { t: j.tafsili, id: j.tafsili.slice(6), dr: 0, cr: 0, last: "", moved: false }; x.dr += j.debit || 0; x.cr += j.credit || 0; if (j.voucher.date > x.last) x.last = j.voucher.date; if (inRange(j.voucher.date, s)) x.moved = true; m.set(j.tafsili, x);
  }
  for (const p of [...fin.parties, ...demo.people.map(p => ({id:p.id,type:"patient"}))]) if (!m.has(`party:${p.id}`)) m.set(`party:${p.id}`, { t:`party:${p.id}`, id:p.id, dr:0, cr:0, last:"", moved:false });
  const rows = [...m.values()].map(x => { let p = null; try { p = fin.party(x.id); } catch {} const type = p?.type || "person"; return { ...x, name: p?.name || "ثبت نشده", type, typeName: fin.partyTypes[type]?.[0] || type, balance: x.dr - x.cr }; });
  return { rows: rows.sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance)), unmatched: [...unmatched.values()] };
}
function renderFrParties(root, s, bar) {
  const { rows: all, unmatched } = frPartyRows(s), types = [...new Set(all.map(r => r.type))];
  bar.append(selectFilter("نوع طرف حساب", [["", "همه"], ...types.map(t => [t, `${fin.partyTypes[t]?.[0] || t} (${faDigits(all.filter(r => r.type === t).length)})`])], s.ptype || "", v => { s.ptype = v; s.open = null; rerenderFin(); }),
    selectFilter("مانده", [["open", "فقط دارای مانده"], ["debtor", "بدهکاران"], ["creditor", "بستانکاران"], ["all", "همه"]], s.pstate || "open", v => { s.pstate = v; rerenderFin(); }));
  const text = textInput(s.partyQuery || "", 75); text.type = "search"; text.addEventListener("change", () => { s.partyQuery = text.value; rerenderFin(); }); bar.append(labelled("نام طرف حساب یا شرح", text));
  const q = finSearchKey(s.partyQuery), matching = q ? new Set(fin.journal().filter(j => inRange(j.voucher.date, s) && finSearchKey(`${j.desc || ""} ${j.voucher.desc || ""}`).includes(q)).map(j => j.tafsili)) : null;
  const st = s.pstate || "open", rows = all.filter(r => (!q || finSearchKey(r.name).includes(q) || matching.has(r.t)) && (!s.ptype || r.type === s.ptype) && (st === "all" || (st === "open" ? r.balance !== 0 : st === "debtor" ? r.balance > 0 : r.balance < 0)));
  const head = ["طرف حساب", "نوع", "گردش بدهکار", "گردش بستانکار", "مانده", "وضعیت", "آخرین گردش"];
  const label = b => b > 0 ? "بدهکار (طلب کلینیک)" : b < 0 ? "بستانکار (بدهی کلینیک)" : "تسویه";
  bar.append(action("خروجی اکسل", () => finDownload("بدهکاران-بستانکاران", [{ name: "طرف حساب‌ها", headers: head, rows: rows.map(r => [r.name, r.typeName, r.dr, r.cr, r.balance, label(r.balance), sheetDate(r.last)]) }])));
  const deb = rows.filter(r => r.balance > 0), cre = rows.filter(r => r.balance < 0);
  frCards(root, [["بدهکاران", faDigits(deb.length), `${frMoney(frSum(deb, "balance"))} ریال طلب کلینیک`], ["بستانکاران", faDigits(cre.length), `${frMoney(-frSum(cre, "balance"))} ریال بدهی کلینیک`], ["واریزی به حساب ناشناخته", faDigits(unmatched.length), unmatched.length ? `${frMoney(unmatched.reduce((n, u) => n + u.amount, 0))} ریال؛ در «تعاریف پایه» تطبیق دهید` : "موردی نیست"]]);
  root.append(el("p", "مانده تا پایان بازه است (از ابتدای دفتر). روی هر ردیف بزنید تا ریز گردش همان طرف حساب باز شود.", "muted"));
  const body = frTable(root, "", head, rows.map(r => ({ r, cells: [r.type === "patient" ? frWho(r.id) : r.name, r.typeName, frMoney(r.dr), frMoney(r.cr), frMoney(Math.abs(r.balance)), label(r.balance), jalaliText(r.last)] })), "طرف حسابی با این فیلتر نیست.", row => { s.open = s.open === row.r.t ? null : row.r.t; rerenderFin(); });
  if (s.open) { const i = rows.findIndex(r => r.t === s.open); if (i >= 0) { body.children[i].setAttribute("aria-expanded", "true"); let run = 0;
    const lines = fin.journal().filter(j => j.tafsili === s.open && (!s.to || j.voucher.date <= s.to)).sort((a, b) => a.voucher.date.localeCompare(b.voucher.date) || a.voucher.fixedNo - b.voucher.fixedNo);
    const tr = el("tr", undefined, "fr-drill"), td = el("td"); td.colSpan = head.length; tr.append(td); body.children[i].after(tr);
    frTable(td, `ریز گردش ${rows[i].name}`, ["تاریخ", "سند", "شرح", "حساب", "بدهکار", "بستانکار", "مانده"], lines.flatMap(j => { run += (j.debit || 0) - (j.credit || 0); if (!inRange(j.voucher.date, s) || (q && !finSearchKey(rows[i].name).includes(q) && !finSearchKey(`${j.desc || ""} ${j.voucher.desc || ""}`).includes(q))) return []; return [{ cells: [jalaliText(j.voucher.date), faDigits(j.voucher.fixedNo), j.desc || j.voucher.desc, fin.accounts.find(a => a.code === j.moein)?.name || j.moein, frMoney(j.debit || 0), frMoney(j.credit || 0), frMoney(run)] }]; }), "گردشی نیست."); } }
  if (unmatched.length) frTable(root, "واریزی به حساب ناشناخته (بحرانی)", ["عنوان حساب در ثبت", "تعداد ردیف", "مبلغ"], unmatched.map(u => ({ cells: [u.name, faDigits(u.n), frMoney(u.amount)] })), "");
}

// ── ۱۶. اقساط معوق با هشدار: بیش از ۳۰ روز بحرانی، تا ۳۰ روز بااهمیت ─────────
function frOverdueRows(asOf) {
  return fin.data.installments.filter(i => i.status !== "paid" && i.dueDate && i.dueDate < asOf && i.amount > (i.paid || 0)).map(i => {
    const days = Math.round((Date.parse(asOf) - Date.parse(i.dueDate)) / 864e5); let p = null; try { p = fin.party(i.partyId); } catch {}
    return { ...i, days, rest: i.amount - (i.paid || 0), name: p?.name || "ثبت نشده", ptype: p?.type, level: days > 30 ? "بحرانی" : "بااهمیت", bucket: days <= 30 ? "۱ تا ۳۰ روز" : days <= 60 ? "۳۱ تا ۶۰ روز" : days <= 90 ? "۶۱ تا ۹۰ روز" : "بیش از ۹۰ روز" };
  }).sort((a, b) => b.days - a.days);
}
// برنامهٔ قسطی اتاق قوتی که هنوز قسط سررسیددار در مالی ندارد (پس معوق شدنش دیده نمی‌شود).
const frUnscheduled = () => demo.state.cases.filter(c => c.room?.["نحوهٔ پرداخت"] === "قسطی" && !fin.data.installments.some(i => i.partyId === c.personId));
function renderFrOverdue(root, s, bar) {
  const all = frOverdueRows(todayISO), buckets = ["۱ تا ۳۰ روز", "۳۱ تا ۶۰ روز", "۶۱ تا ۹۰ روز", "بیش از ۹۰ روز"];
  bar.replaceChildren(el("p", `تا امروز ${jalaliText(todayISO)}`, "muted"));
  bar.append(selectFilter("مدت تأخیر", [["", `همه (${faDigits(all.length)})`], ...buckets.map(b => [b, `${b} (${faDigits(all.filter(r => r.bucket === b).length)})`])], s.bucket || "", v => { s.bucket = v; rerenderFin(); }));
  const rows = all.filter(r => !s.bucket || r.bucket === s.bucket), soon = fin.data.installments.filter(i => i.status !== "paid" && i.dueDate >= todayISO && i.dueDate <= new Date(Date.parse(`${todayISO}T12:00:00Z`) + 7 * 864e5).toISOString().slice(0, 10)), un = frUnscheduled();
  const head = ["سطح", "طرف حساب", "سررسید", "روز تأخیر", "مبلغ قسط", "پرداخت‌شده", "مانده", "منبع"];
  const src = i => ({ bill: "صورتحساب پذیرش", factor: "فاکتور", manual: "دستی" })[i.source?.kind] || i.source?.kind || "—";
  bar.append(action("خروجی اکسل", () => finDownload("اقساط-معوق", [{ name: "معوق", headers: head, rows: rows.map(r => [r.level, r.name, sheetDate(r.dueDate), r.days, r.amount, r.paid || 0, r.rest, src(r)]) }, { name: "قسطی بدون سررسید", headers: ["بیمار", "بودجهٔ اولیه", "تعداد قسط", "مبلغ هر قسط"], rows: un.map(c => [person(c.personId), frNum(c.room["بودجهٔ اولیه"]), frNum(c.room["تعداد قسط"]), frNum(c.room["مبلغ هر قسط"])]) }])));
  frCards(root, [["قسط معوق", faDigits(all.length), `${frMoney(frSum(all, "rest"))} ریال`], ["بحرانی (بیش از ۳۰ روز)", faDigits(all.filter(r => r.level === "بحرانی").length), `${frMoney(frSum(all.filter(r => r.level === "بحرانی"), "rest"))} ریال`], ["سررسید ۷ روز آینده", faDigits(soon.length), `${frMoney(soon.reduce((n, i) => n + i.amount - (i.paid || 0), 0))} ریال`], ["قسطی بدون سررسید", faDigits(un.length), "برنامهٔ اتاق قوتی بدون قسط در مالی"]]);
  frTable(root, "", head, rows.map(r => ({ cells: [tagOf([r.level, r.level === "بحرانی" ? "cc-tag-due" : "cc-tag-follow"]), r.ptype === "patient" ? frWho(r.partyId) : r.name, jalaliText(r.dueDate), faDigits(r.days), frMoney(r.amount), frMoney(r.paid || 0), frMoney(r.rest), src(r)] })), "قسط معوقی نیست.");
  if (un.length) frTable(root, "برنامهٔ قسطی بدون سررسید (کنترل)", ["بیمار", "بودجهٔ اولیه", "تعداد قسط", "مبلغ هر قسط"], un.map(c => ({ cells: [frWho(c.personId, c.id), frMoney(frNum(c.room["بودجهٔ اولیه"])), faDigits(c.room["تعداد قسط"] || "—"), frMoney(frNum(c.room["مبلغ هر قسط"]))] })), "");
}

function renderFrLedger(root, s, bar) {
  bar.append(action("باز کردن مرور حساب‌ها و اسناد", () => {
    Object.assign(finS("fin-review",{tab:"trial",level:"4"}), { tab:"trial", preset:s.preset, from:s.from, to:s.to });
    navigateToView("fin-review");
  }));
}
// برگه‌ها گسترش‌پذیرند: فایل‌های بعدی (کنترل اسناد، تطبیق، خزانه…) به FR_KINDS و FR_RENDER اضافه می‌کنند.
const FR_RENDER = { reception: renderFrReception, surgery: renderFrSurgery, usage: renderFrUsage, cost: renderFrCost, parties: renderFrParties, ledger: renderFrLedger, overdue: renderFrOverdue };
function renderFinReports(root) {
  const s = finS("fin-reports", { kind: "reception", preset: "all", from: "", to: "" }), allowed = frAllowed();
  if (!allowed.some(([k]) => k === s.kind)) s.kind = allowed[0][0];
  const nav = el("nav", undefined, "fr-tabs"); nav.setAttribute("aria-label", "گزارش‌ها");
  for (const [g, gname] of Object.entries(FR_GROUPS)) { const list = allowed.filter(x => x[2] === g); if (!list.length) continue; const row = el("div", undefined, "bt-tab-row fr-tab-group"); row.append(el("span", gname, "fr-tab-label"));
    for (const [k, t] of list) { const b = action(t, () => { s.kind = k; s.open = null; rerenderFin(); }, "bt-tab"); b.setAttribute("aria-selected", String(s.kind === k)); row.append(b); } nav.append(row); }
  root.append(nav);
  const bar = el("div", undefined, "panel list-filters"); bar.append(dateRangeControl(s, rerenderFin, s.kind === "parties" ? "تاریخ (مانده تا پایان بازه)" : "تاریخ")); root.append(bar);
  if (["cost", "parties", "partyledger", "controls"].includes(s.kind)) bar.append(selectFilter("نوع سند", VTYPES, s.vtype || "all", v => { s.vtype = v; rerenderFin(); }));
  FR_RENDER[s.kind](root, s, bar);
}
finRenderers["fin-reports"] = renderFinReports; internalRenderers["fin-reports"] = rerenderFin;

// ── کاردکس کالا و گزارش جامع انبار (درخواست مالی ۱۴۰۵/۰۹/۲۴، مورد ۶) ─────────
// مقدار و بها از گردش انبار (همان لایه‌های بهای تمام‌شده)؛ شمارهٔ سند از سند همان حرکت. چیزی ثبت یا تغییر نمی‌شود.
const FR_IN_KIND = { opening: "موجودی اول دوره", purchase: "خرید", saleReturn: "برگشت از فروش", "wh-transfer": "حوالهٔ ورود", count: "اضافهٔ انبارگردانی" };
const FR_OUT_KIND = { ...FR_MOVE_KIND, issue: "حوالهٔ مصرف", "wh-transfer": "حوالهٔ خروج", count: "کسری انبارگردانی" };
const frMoveValue = m => m.qty > 0 ? (m.cost ?? m.qty * (m.unitCost || 0)) : -(m.cost ?? -m.qty * (m.unitCost || 0));
const frWh = id => fin.warehouses.find(w => w.id === fin.warehouseKey(id))?.name || id || "ثبت نشده";
function frMoveDocs() {
  const F = fin.data, by = new Map(), put = (id, vid) => { const v = vid && F.vouchers.find(x => x.id === vid); if (v) by.set(id, voucherNo(v.id)); };
  for (const v of F.vouchers) if (v.source?.kind === "stock-use") by.set(v.source.id, voucherNo(v.id));
  for (const f of F.factors) put(f.id, f.voucherId); for (const t of F.issues || []) put(t.id, t.voucherId); for (const c of F.counts) put(c.id, c.voucherId);
  const opening = F.vouchers.find(v => v.source?.kind === "opening" && v.lines.some(l => l.moein === "010501")); if (opening) by.set("opening", voucherNo(opening.id));
  return m => by.get(m.id) || by.get(m.source?.kind === "opening" ? "opening" : m.source?.id) || (m.source?.kind === "wh-transfer" ? "حواله بدون سند" : "بدون سند");
}
function frMoveRef(m) {
  const k = m.source?.kind, id = m.source?.id, F = fin.data, kind = (m.qty > 0 ? FR_IN_KIND : FR_OUT_KIND)[k] || k || "ثبت نشده";
  if (["purchase", "saleReturn", "factor-sale", "factor-preturn"].includes(k)) { const f = F.factors.find(x => x.id === id); return f ? `${kind} ${faDigits(f.no)}` : kind; }
  if (k === "wh-transfer") { const t = F.whTransfers.find(x => x.id === id); return t ? `${kind} ${faDigits(t.no)} · ${m.qty > 0 ? `از ${frWh(t.from)}` : `به ${frWh(t.to)}`}` : kind; }
  if (k === "issue") { const t = (F.issues || []).find(x => x.id === id); return t ? `${kind} ${faDigits(t.no)}` : kind; }
  if (k === "or-use") { const x = demo.state.surgeries.find(y => y.id === id); return x ? `${kind} ${jalaliText(x.actualDate || x.date)}${x.location ? ` · ${x.location}` : ""}` : kind; }
  return kind;
}
const frMovesOf = (pid, wid) => fin.data.moves.map((m, i) => ({ m, i })).filter(({ m }) => m.productId === pid && (!wid || fin.warehouseKey(m.warehouseId) === wid)).sort((a, b) => a.m.date.localeCompare(b.m.date) || a.i - b.i).map(x => x.m);
function renderFrKardex(root, s, bar) {
  const products = fin.products.slice().sort((a, b) => a.name.localeCompare(b.name, "fa"));
  if (!s.product || !products.some(p => p.id === s.product)) s.product = (products.find(p => fin.data.moves.some(m => m.productId === p.id)) || products[0])?.id || "";
  const pick = finSel(products.map(p => [p.id, `${p.name} (${p.unit})`]), s.product); pick.dataset.searchable = "1"; pick.addEventListener("change", () => { s.product = pick.value; rerenderFin(); });
  bar.append(labelled("کالا", pick), selectFilter("انبار", [["", "همهٔ انبارها"], ...fin.warehouses.map(w => [w.id, w.name])], s.warehouse || "", v => { s.warehouse = v; rerenderFin(); }));
  const p = fin.products.find(x => x.id === s.product); if (!p) { root.append(el("p", "کالایی تعریف نشده است.", "panel demo-empty")); return; }
  const doc = frMoveDocs(), all = frMovesOf(p.id, s.warehouse || ""), before = all.filter(m => s.from && m.date < s.from), list = all.filter(m => inRange(m.date, s));
  let qty = before.reduce((n, m) => n + m.qty, 0), value = before.reduce((n, m) => n + frMoveValue(m), 0); const q0 = qty, v0 = value;
  const rows = list.map(m => { qty += m.qty; value += frMoveValue(m); const v = Math.abs(frMoveValue(m)); return { m, date: m.date, ref: frMoveRef(m), wh: frWh(m.warehouseId), inQ: m.qty > 0 ? m.qty : 0, inV: m.qty > 0 ? v : 0, outQ: m.qty < 0 ? -m.qty : 0, outV: m.qty < 0 ? v : 0, unit: m.unitCost ?? null, qty, value, doc: doc(m) }; });
  const sum = k => rows.reduce((n, r) => n + r[k], 0), r3 = n => Math.round(n * 1000) / 1000;
  const head = ["تاریخ", "شرح", "انبار", "وارده (تعداد)", "وارده (بها)", "صادره (تعداد)", "صادره (بها)", "بهای واحد", "مانده (تعداد)", "مانده (ارزش)", "شمارهٔ سند"];
  bar.append(action("خروجی اکسل کاردکس", () => finDownload(`کاردکس-${p.name}`, [{ name: "کاردکس", headers: head, rows: [[s.from ? sheetDate(s.from) : "", "موجودی اول بازه", "", "", "", "", "", "", r3(q0), v0, ""], ...rows.map(r => [sheetDate(r.date), r.ref, r.wh, r.inQ, r.inV, r.outQ, r.outV, r.unit, r3(r.qty), r.value, r.doc])] }]), "text-button"));
  frCards(root, [["اول بازه", `${faDigits(r3(q0))} ${p.unit}`, frMoney(v0)], ["وارده", `${faDigits(r3(sum("inQ")))} ${p.unit}`, frMoney(sum("inV"))], ["صادره", `${faDigits(r3(sum("outQ")))} ${p.unit}`, frMoney(sum("outV"))], ["پایان بازه", `${faDigits(r3(qty))} ${p.unit}`, `${frMoney(value)} ریال${qty < 0 ? " · موجودی منفی" : ""}`]]);
  root.append(el("p", `کاردکس ${p.name} · ${s.warehouse ? frWh(s.warehouse) : "همهٔ انبارها (حوالهٔ بین انبارها هم ورود و هم خروج دارد)"} · روش ارزش‌گذاری: ${({ average: "میانگین موزون", fifo: "اولین صادره از اولین وارده", lifo: "اولین صادره از آخرین وارده" })[fin.settings.inventoryMethod] || fin.settings.inventoryMethod}`, "muted"));
  const body = frTable(root, "", head, [{ cells: [s.from ? jalaliText(s.from) : "—", "موجودی اول بازه", "", "", "", "", "", "", faDigits(r3(q0)), frMoney(v0), ""] }, ...rows.map(r => ({ cells: [jalaliText(r.date), r.ref, r.wh, r.inQ ? faDigits(r.inQ) : "", r.inV ? frMoney(r.inV) : "", r.outQ ? faDigits(r.outQ) : "", r.outV ? frMoney(r.outV) : "", frMoney(r.unit), faDigits(r3(r.qty)), frMoney(r.value), r.doc] }))], "گردشی نیست.");
  rows.forEach((r, i) => { if (r.qty < 0) body.children[i + 1]?.classList.add("late"); });
}
function frStockRows(s) {
  const out = [], wid = s.warehouse || "";
  for (const p of fin.products) for (const w of wid ? fin.warehouses.filter(x => x.id === wid) : fin.warehouses) {
    const moves = frMovesOf(p.id, w.id); if (!moves.length) continue;
    const pre = moves.filter(m => s.from && m.date < s.from), inR = moves.filter(m => inRange(m.date, s)), upTo = moves.filter(m => !s.to || m.date <= s.to);
    const q = list => list.reduce((n, m) => n + m.qty, 0), r3 = n => Math.round(n * 1000) / 1000, close = r3(q(upTo)), value = upTo.reduce((n, m) => n + frMoveValue(m), 0);
    const inQ = r3(inR.filter(m => m.qty > 0).reduce((n, m) => n + m.qty, 0)), outQ = r3(-inR.filter(m => m.qty < 0).reduce((n, m) => n + m.qty, 0));
    out.push({ p, w, open: r3(q(pre)), inQ, outQ, close, value, avg: close > 0 ? Math.round(value / close) : null, min: p.minStock || 0,
      state: close < 0 ? "منفی (مصرف بی‌خرید)" : close === 0 ? "تمام‌شده" : close < (p.minStock || 0) ? "زیر حداقل" : !inQ && !outQ ? "بی‌گردش در بازه" : "عادی" });
  }
  return out.sort((a, b) => a.p.name.localeCompare(b.p.name, "fa") || a.w.name.localeCompare(b.w.name, "fa"));
}
function renderFrStock(root, s, bar) {
  const all = frStockRows(s), states = [...new Set(all.map(r => r.state))], groups = [...new Set(all.map(r => r.p.group).filter(Boolean))].sort();
  bar.append(selectFilter("انبار", [["", "همهٔ انبارها"], ...fin.warehouses.map(w => [w.id, w.name])], s.warehouse || "", v => { s.warehouse = v; rerenderFin(); }),
    selectFilter("گروه کالا", [["", "همه"], ...groups.map(g => [g, g])], s.group || "", v => { s.group = v; rerenderFin(); }),
    selectFilter("وضعیت", [["", `همه (${faDigits(all.length)})`], ...states.map(x => [x, `${x} (${faDigits(all.filter(r => r.state === x).length)})`])], s.stockState || "", v => { s.stockState = v; rerenderFin(); }));
  const rows = all.filter(r => (!s.group || r.p.group === s.group) && (!s.stockState || r.state === s.stockState));
  const book = s.warehouse ? null : fin.journal().filter(j => j.moein === "010501" && (!s.to || j.voucher.date <= s.to)).reduce((n, j) => n + j.debit - j.credit, 0), stockValue = all.reduce((n, r) => n + r.value, 0);
  const head = ["کالا", "گروه", "انبار", "واحد", "اول بازه", "وارده", "صادره", "موجودی پایان", "حداقل", "بهای میانگین", "ارزش موجودی", "وضعیت"];
  const raw = r => [r.p.name, r.p.group || "", r.w.name, r.p.unit, r.open, r.inQ, r.outQ, r.close, r.min, r.avg, r.value, r.state];
  bar.append(action("خروجی اکسل", () => finDownload("گزارش-جامع-انبار", [{ name: "موجودی", headers: head, rows: rows.map(raw) }]), "text-button"));
  frCards(root, [["ارزش موجودی (گردش انبار)", frMoney(stockValue), s.to ? `تا ${jalaliText(s.to)}` : "تا امروز"], ...(book === null ? [] : [["ماندهٔ دفتری حساب موجودی", frMoney(book), book === stockValue ? "با گردش انبار برابر است" : `اختلاف ${frMoney(book - stockValue)} ریال؛ بررسی شود`]]),
    ["زیر حداقل یا تمام‌شده", faDigits(all.filter(r => ["زیر حداقل", "تمام‌شده"].includes(r.state)).length), "ردیف کالا و انبار"], ["موجودی منفی", faDigits(all.filter(r => r.close < 0).length), "مصرف ثبت‌شده بدون خرید یا حواله"]]);
  root.append(el("p", "برای دیدن کاردکس هر ردیف روی آن کلیک کنید.", "muted"));
  const body = frTable(root, "", head, rows.map(r => ({ r, cells: [r.p.name, r.p.group || "—", r.w.name, r.p.unit, faDigits(r.open), faDigits(r.inQ), faDigits(r.outQ), faDigits(r.close), faDigits(r.min), r.avg === null ? "—" : frMoney(r.avg), frMoney(r.value), r.state] })), "کالایی با گردش در این انبار نیست.",
    x => { s.kind = "kardex"; s.product = x.r.p.id; s.warehouse = x.r.w.id; rerenderFin(); });
  rows.forEach((r, i) => { if (r.close < 0 || r.state === "زیر حداقل") body.children[i]?.classList.add("late"); });
}
FR_KINDS.push(["stock", "گزارش جامع انبار", "ops"], ["kardex", "کاردکس کالا", "ops"]);
Object.assign(FR_RENDER, { stock: renderFrStock, kardex: renderFrKardex });
if (!ROOM_FIN_VIEWS.includes("fin-reports")) ROOM_FIN_VIEWS.push("fin-reports");

// هشدار اقساط معوق در زنگ اعلان برای مالی و اتاق قوتی؛ یک اعلان در روز، با شمار بحرانی جدا.
myNotifications = (orig => function () {
  const out = orig();
  try {
    if (typeof fin === "object" && (finCanUse() || (typeof can === "function" && can("room-fin")))) {
      const od = frOverdueRows(todayISO), crit = od.filter(x => x.level === "بحرانی");
      if (od.length) out.unshift({ id: `inst-od:${todayISO}:${od.length}`, at: `${todayISO}T00:00:00Z`, text: `${crit.length ? "بحرانی · " : ""}${faDigits(od.length)} قسط معوق، جمع ${frMoney(frSum(od, "rest"))} ریال${crit.length ? `؛ ${faDigits(crit.length)} قسط بیش از ۳۰ روز` : ""}`, go: () => { finS("fin-reports", {}).kind = "overdue"; navigateToView("fin-reports"); } });
    }
  } catch {}
  return out;
})(myNotifications);
