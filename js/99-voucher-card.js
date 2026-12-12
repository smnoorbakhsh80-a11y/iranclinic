"use strict";
// کارت سند (درخواست مالی ۱۴۰۵/۰۹/۲۱، مورد ۷): از هر شمارهٔ سند در جدول‌های مالی به جزئیات می‌رسید —
// ردیف‌ها و تفصیلی، منبع با لینک به صفحه‌اش، پرداخت‌ها (بانک، پیگیری، چک)، گردش انبار مرتبط؛ شمارهٔ تکراری با منبع و شناسهٔ یکتا.
const VC_SOURCE = {
  manual: ["سند دستی", "fin-vouchers"], reception: ["پذیرش", "reception"], bill: ["صورتحساب صندوق", "billing"], "bill-payment": ["دریافت صورتحساب", "billing"],
  cost: ["هزینه / تنخواه", "fin-costs"], receipt: ["دریافت و پرداخت", "fin-receipts"], transfer: ["انتقال وجه", "fin-transfers"], factor: ["فاکتور", "inv-factors"],
  "stock-use": ["مصرف انبار", "inv-transfers"], issue: ["حوالهٔ مصرف", "inv-transfers"], count: ["انبارگردانی", "inv-count"], "wh-transfer": ["حوالهٔ انبار", "inv-transfers"],
  "surgery-finance": ["مالی عمل", "patientfinance"], "surgery-revenue": ["درآمد عمل", "patientfinance"], "surgery-receipt": ["دریافت عمل", "patientfinance"], "surgery-cheque": ["چک عمل", "fin-cheques"],
  deposit: ["ودیعه", "fin-deposits"], "deposit-refund": ["عودت ودیعه", "fin-deposits"], cheque: ["چک", "fin-cheques"], exchange: ["صرافی", "fin-treasury"],
  "company-invoice": ["فاکتور شرکت", "fin-treasury"], "company-settle": ["وصول فاکتور شرکت", "fin-treasury"], payroll: ["حقوق (جمعی)", "fin-payroll"], "payroll-person": ["حقوق نفر", "fin-payroll"], "payroll-pay": ["پرداخت حقوق", "fin-payroll"],
  "fixed-asset": ["دارایی ثابت", "inv-factors"], opening: ["افتتاحیه", "fin-vouchers"], void: ["ابطال", "fin-vouchers"],
};
function voucherCard(v) {
  const [srcName, view] = VC_SOURCE[v.source?.kind] || [v.source?.kind || "نامعلوم", "fin-vouchers"], box = el("div", undefined, "vc-card");
  const head = el("dl", undefined, "pd-card-grid");
  for (const [k, val] of [["شمارهٔ ثابت / عطف", `${faDigits(v.fixedNo)} / ${faDigits(v.refNo || "—")}`], ["تاریخ", jalaliText(v.date)], ["نوع و وضعیت", `${v.type === "temp" ? "موقت" : "قطعی"}${v.status === "void" ? " · باطل" : ""}`],
    ["منبع", `${srcName}${v.source?.id ? ` · ${v.source.id}` : ""}`], ["شناسهٔ یکتا", v.id], ["ثبت‌کننده", `${v.createdBy || "نامعلوم"} · ${v.at ? timestamp(v.at) : ""}`], ["مرکز هزینه", fin.costCenters.find(c => c.id === v.costCenter)?.name || "—"], ["شرح", v.desc || "—"]]) head.append(el("dt", k), el("dd", String(val)));
  box.append(head, dataTable(["حساب", "تفصیلی", "شرح ردیف", "بدهکار", "بستانکار"], v.lines.map(l => [`${faDigits(l.moein)} ${fin.accounts.find(a => a.code === l.moein)?.name || ""}`, fin.tafsiliName(l.tafsili) || "—", l.desc || "—", l.debit ? faNumber(l.debit) : "", l.credit ? faNumber(l.credit) : ""]), ""));
  // پرداخت‌ها: دریافت/پرداخت با روش، بانک و شمارهٔ پیگیری؛ چک‌های همین سند
  const src = v.source?.id, rec = fin.data.receipts.find(r => r.voucherId === v.id || r.id === src), cost = fin.data.costs.find(c => c.voucherId === v.id), fac = fin.data.factors.find(f => f.voucherId === v.id || f.id === src), bill = fin.data.bills.find(b => b.voucherId === v.id || b.id === src);
  const pays = (rec || cost || fac || bill)?.payments || [];
  if (pays.length) box.append(el("h4", "پرداخت‌ها"), dataTable(["روش", "حساب / صندوق", "پیگیری یا شمارهٔ چک", "مبلغ"], pays.map(p => [fin.methods[p.method] || p.method, p.bankId ? bankLabel(fin.banks.find(b => b.id === p.bankId)) : p.boxId ? fin.boxes.find(b => b.id === p.boxId)?.name : p.posId ? fin.posList.find(x => x.id === p.posId)?.name : p.partyId ? partyName(p.partyId) : "—", p.ref || p.chequeNo || "—", faNumber(p.amount)]), ""));
  const cheques = v.lines.filter(l => String(l.tafsili).startsWith("cheque:")).map(l => fin.data.cheques.find(c => c.id === l.tafsili.slice(7))).filter(Boolean);
  if (cheques.length) box.append(el("h4", "چک‌ها"), dataTable(["شماره", "بانک", "سررسید", "وضعیت", "مبلغ"], cheques.map(c => [faDigits(c.no), c.bank || "—", c.dueDate ? jalaliText(c.dueDate) : "—", fin.chequeStatus[c.status] || c.status, faNumber(c.amount)]), ""));
  // گردش انبار: حرکت‌هایی که همین منبع یا همین سند ساخته
  const moves = fin.data.moves.filter(m => (src && m.source?.id === src) || (v.source?.kind === "stock-use" && m.id === src));
  if (moves.length) box.append(el("h4", "گردش انبار"), dataTable(["کالا", "انبار", "مقدار", "بهای واحد", "بهای کل"], moves.map(m => [fin.products.find(p => p.id === m.productId)?.name || m.productId, fin.warehouses.find(w => w.id === fin.warehouseKey(m.warehouseId))?.name || m.warehouseId, faDigits(m.qty), faNumber(m.unitCost || 0), faNumber(m.qty > 0 ? m.qty * m.unitCost : m.cost || 0)]), ""));
  if (bill) box.append(el("p", `صورتحساب: قابل پرداخت ${faNumber(bill.payable || 0)} · پرداخت ${faNumber(bill.paid || 0)} · مانده ${faNumber(bill.remaining || 0)}`, "muted"));
  const bar = el("div", undefined, "pd-card-actions"); bar.append(action(`رفتن به ${srcName}`, () => { closeVoucherCard(); navigateToView(view); }, "text-button"), action("بستن", closeVoucherCard, "text-button")); box.append(bar);
  return box;
}
function closeVoucherCard() { byId("voucher-card-pop")?.remove(); }
function openVoucherCard(list) {
  closeVoucherCard(); const pop = el("div", undefined, "vc-pop panel"), title = el("h3", list.length > 1 ? `${faDigits(list.length)} سند با شمارهٔ ${faDigits(list[0].fixedNo)} (شمارهٔ تکراری؛ منبع و شناسهٔ هر کدام جداست)` : `سند ${faDigits(list[0].fixedNo)}`);
  pop.id = "voucher-card-pop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", title.textContent); pop.append(title, ...list.map(voucherCard));
  pop.addEventListener("keydown", e => { if (e.key === "Escape") closeVoucherCard(); }); document.body.append(pop); pop.tabIndex = -1; pop.focus();
}
// هر خانهٔ ستون «سند» در جدول‌های مالی (عدد سند) قابل کلیک است.
document.addEventListener("click", e => {
  const td = e.target.closest?.("td"); if (!td || e.target.closest("button, a, select, input") || !td.closest(".view.active, .vc-pop")) return;
  const table = td.closest("table"), i = [...td.parentElement.children].indexOf(td), th = table?.querySelector("thead tr")?.children[i];
  if (!th || !/سند|ثابت/.test(th.textContent) || /شرح|تعداد|بی سند|بدون سند/.test(th.textContent)) return;
  const n = Number(normalizeDigits(td.textContent).replace(/[^\d].*$/, "")); if (!n) return;
  const list = fin.data.vouchers.filter(v => v.fixedNo === n); if (list.length) openVoucherCard(list);
});
