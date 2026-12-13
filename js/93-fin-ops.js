"use strict";
// عملیات مالی و انبار (F5 و F6): حوالهٔ مصرف به مرکز هزینه (۱۷)، تصویر چک (۱۵)، مصرف استاندارد عمل (۱۹)،
// پیشنهاد مرکز هزینه و حساب از شرح (۱۴)، و گردش تأیید تخفیف بیش از ۱۰٪ (۲۳). صفحه‌ها همان صفحه‌های قبلی‌اند؛ فقط بخش اضافه می‌شود.

// ── تأیید تخفیف (سقف ۱۰٪؛ تصمیم مدیر ۱۴۰۵/۰۹/۱۴) ───────────────────
const isFinManager = () => typeof can === "function" && can("*");
// مدیر خودش تأیید می‌کند؛ دیگران با درخواستِ تأییدشدهٔ همان روز برای همان بیمار و تا همان مبلغ.
function discountApprover(personId, discount) {
  if (isFinManager()) return `${staffName(internal.me)} (مدیر)`;
  const r = (demo.state.discountRequests || []).find(x => x.personId === personId && x.status === "approved" && x.date === todayISO && x.amount >= Number(discount || 0));
  return r ? `${r.approvedBy} (درخواست ${faDigits(r.no)})` : "";
}
function requestDiscount(personId, amount, base, note = "") {
  if (!personId) throw new Error("بیمار را انتخاب کنید."); if (!(amount > 0)) throw new Error("مبلغ تخفیف را بنویسید.");
  const list = demo.state.discountRequests ||= []; if (list.some(x => x.personId === personId && x.status === "open" && x.date === todayISO)) throw new Error("برای این بیمار یک درخواست باز هست.");
  const r = { id: `disc-${todayISO}-${list.length + 1}-${internal.me}`, no: list.length + 1, personId, amount, base: base || 0, note: String(note).slice(0, 200), by: internal.me, at: new Date().toISOString(), date: todayISO, status: "open" };
  list.push(r); return r;
}
function decideDiscount(id, ok) { if (!isFinManager()) throw new Error("فقط مدیر تأیید می‌کند."); const r = (demo.state.discountRequests || []).find(x => x.id === id); if (!r || r.status !== "open") throw new Error("درخواست باز پیدا نشد."); Object.assign(r, { status: ok ? "approved" : "rejected", approvedBy: staffName(internal.me), decidedAt: new Date().toISOString() }); return r; }
function discountRequestsPanel(root, statusId) {
  const open = (demo.state.discountRequests || []).filter(x => x.status === "open"), today = (demo.state.discountRequests || []).filter(x => x.date === todayISO && x.status !== "open");
  if (!open.length && !today.length) return;
  const box = el("section", undefined, "panel disc-requests"); box.append(el("h3", "درخواست تأیید تخفیف بیش از ۱۰٪"));
  const body = finTable(box, ["بیمار", "تخفیف", "از مبلغ", "درخواست‌دهنده", "توضیح", "وضعیت"], [], ""); body.replaceChildren();
  for (const r of [...open, ...today]) { const tr = el("tr"); for (const v of [person(r.personId), rial(r.amount), r.base ? rial(r.base) : "—", staffName(r.by), r.note || "—"]) tr.append(el("td", v)); const td = el("td");
    if (r.status === "open" && isFinManager()) td.append(action("تأیید", () => guarded(statusId, () => { decideDiscount(r.id, true); rerenderAny(); })), action("رد", () => guarded(statusId, () => { decideDiscount(r.id, false); rerenderAny(); }), "text-button"));
    else td.append(tagOf(r.status === "open" ? ["منتظر مدیر", "cc-tag-due"] : r.status === "approved" ? [`تأیید ${r.approvedBy}`, "success"] : ["رد شد", "map-missing"])); tr.append(td); body.append(tr); }
  root.prepend(box);
}
const rerenderAny = () => { const v = location.hash.slice(1); if (finRenderers[v]) rerenderFin(); else if (typeof rerenderInternal === "function") rerenderInternal(); if (v === "billing" && typeof renderBilling === "function") renderBilling(); };
// فرم پذیرش: تأیید در صورتحساب گذاشته می‌شود؛ اگر تخفیف از سقف گذشت، دکمهٔ درخواست کنار پیام می‌آید.
if (typeof collectInvoice === "function") {
  const receptionPerson = () => demo.state.appointments.find(a => a.id === byId("demo-reception-appointment")?.value)?.personId || "";
  collectInvoice = (orig => function () { const x = orig(), dis = (frNum(x.centerDiscount) || 0) + (frNum(x.doctorDiscount) || 0); x.discountApprovedBy = discountApprover(receptionPerson(), dis); return x; })(collectInvoice);
  const note = byId("demo-reception-inv-message");
  if (note) { const btn = action("درخواست تأیید تخفیف از مدیر", () => guarded("demo-reception-inv-message", () => { const x = collectInvoice(); requestDiscount(receptionPerson(), (frNum(x.centerDiscount) || 0) + (frNum(x.doctorDiscount) || 0) + (x.tariffReduction || 0), frNum(x.amount) || 0, x.note); message("demo-reception-inv-message", "درخواست برای مدیر فرستاده شد؛ پس از تأیید، همین صورتحساب ثبت می‌شود."); }), "text-button disc-request"); btn.hidden = true; note.after(btn);
    new MutationObserver(() => { btn.hidden = isFinManager() || !/تأیید مدیر/.test(note.textContent); }).observe(note, { childList: true, characterData: true, subtree: true }); }
}
// صندوق: فهرست درخواست‌ها بالای صفحه و درخواست از پیام خطای جمع صورتحساب.
renderBilling = (orig => function (...a) { const r = orig.apply(this, a); try { const root = byId("billing-root") || document.querySelector("#view-billing .panel")?.parentElement; if (root) discountRequestsPanel(root, "billing-status"); } catch {} return r; })(renderBilling);
deskQueues = (orig => function () { const Q = orig(); try { if (isFinManager()) { const n = (demo.state.discountRequests || []).filter(x => x.status === "open").length; if (n) Q.unshift({ title: "تأیید تخفیف بیش از ۱۰٪", n, view: "billing", hint: "پذیرش یا صندوق منتظر تأیید شماست" }); } } catch {} return Q; })(deskQueues);

// ── ۱۷. حوالهٔ مصرف به مرکز هزینه ────────────────────────────────
finRenderers["inv-transfers"] = (orig => root => {
  const s = finS("inv-issue", { mode: "move" }), tabs = el("div", undefined, "bt-tab-row");
  for (const [k, t] of [["move", "انبار به انبار"], ["issue", "حوالهٔ مصرف به مرکز هزینه"]]) { const b = action(t, () => { s.mode = k; finS("inv-transfers", {}).open = null; rerenderFin(); }, "bt-tab"); b.setAttribute("aria-selected", String(s.mode === k)); tabs.append(b); }
  root.append(tabs); if (s.mode !== "issue") return orig(root);
  const st = finS("inv-transfers", {});
  finPage(root, "inv-transfers", {
    filters: [dateRangeControl(st, rerenderFin, "تاریخ")], newLabel: "حوالهٔ مصرف جدید",
    list: r => finTable(r, ["شماره", "تاریخ", "انبار", "مرکز هزینه", "اقلام", "بهای کل", "سند", "توضیح"], (fin.data.issues || []).filter(t => inRange(t.date, st)).slice().reverse().map(t => [faDigits(t.no), jalaliText(t.date), fin.warehouses.find(w => w.id === fin.warehouseKey(t.warehouseId))?.name, fin.costCenters.find(c => c.id === t.costCenter)?.name, t.lines.map(l => `${fin.products.find(p => p.id === l.productId)?.name}×${faDigits(l.qty)}`).join("، "), rial(t.total), t.voucherId ? voucherNo(t.voucherId) : "—", t.desc || "—"]), "حوالهٔ مصرفی در این بازه نیست."),
    form: () => { const form = el("form", undefined, "panel cc-record bt-form"), g = section(form, "حوالهٔ مصرف", "کالا از انبار کم و با بهای میانگین موزون به هزینهٔ همان مرکز برده می‌شود؛ سند هزینه خودکار است.");
      const date = field(g, "تاریخ", dateInput(todayISO)), wh = field(g, "از انبار", finSel(fin.warehouses.map(w => [w.id, w.name]), "wh-clinic")), cc = field(g, "مرکز هزینه", finSel(fin.costCenters.map(c => [c.id, c.name]), "", "انتخاب کنید")), desc = field(g, "شرح مصرف", textInput("", 200), true);
      const rows = el("div", undefined, "minutes-rows"); field(section(form, "اقلام"), "اقلام", rows, true);
      const add = () => { const r = el("div", undefined, "checklist-add minutes-row"), p = finSel([], "", "انتخاب کالا"), q = textInput("1", 8), stock = el("small", "", "muted"); q.className = "qty-input";
        const show = () => { stock.textContent = p.value ? `موجودی: ${faDigits(fin.stock(p.value, wh.value))} · میانگین ${rial(fin.avgCost(p.value, wh.value))}` : ""; };
        const refill = () => { options(p, [{id:"",name:"انتخاب کالا"}, ...fin.productsAt(wh.value).map(x => ({ id:x.id,name:`${x.name} (${x.unit})` }))], p.value); show(); };
        p.addEventListener("change", show); wh.addEventListener("change", refill); refill();
        for (const [n, l] of [[p, "کالا"], [q, "تعداد"]]) n.setAttribute("aria-label", l); r.append(p, q, stock); r.read = () => ({ productId: p.value, qty: finQuantity(q.value) }); rows.append(r); };
      add(); rows.after(action("+ کالا", add, "text-button")); actionsBar(form, submitButton("ثبت حوالهٔ مصرف و سند"));
      form.addEventListener("submit", e => { e.preventDefault(); guarded(finStatus("inv-transfers"), () => { finUser(); const t = fin.saveIssue({ date: readDate(date), warehouseId: wh.value, costCenter: cc.value, desc: desc.value, lines: Array.from(rows.children).map(r => r.read()).filter(x => x.qty) }); finDone("inv-transfers", `حوالهٔ مصرف ${faDigits(t.no)} ثبت شد؛ سند ${t.voucherId ? voucherNo(t.voucherId) : "بدون بها"}.`); }); });
      return form; },
  });
})(finRenderers["inv-transfers"]);

// ── ۱۵. تصویر چک ──────────────────────────────────────────────
finRenderers["fin-cheques"] = (orig => root => {
  orig(root); if (finS("fin-cheques", {}).open) return;
  const list = fin.data.cheques.filter(c => c.status !== "blank"); if (!list.length) return;
  const box = el("section", undefined, "panel cheque-files"); box.append(el("h3", "تصویر چک‌ها"), el("p", "عکس روی و پشت چک (JPG، PNG یا PDF تا ۱۰ مگابایت). فایل در بایگانی پنل می‌ماند و فقط کاربران واردشده می‌بینند.", "muted"));
  const pick = finSel(list.map(c => [c.id, `${faDigits(c.no)} · ${c.direction === "in" ? "دریافتی" : "پرداختی"} · ${rial(c.amount)}`]), list[0].id), file = el("input"); file.type = "file"; file.accept = "image/jpeg,image/png,image/webp,application/pdf";
  const bar = el("div", undefined, "list-filters"); bar.append(labelled("چک", pick), labelled("فایل", file), action("بارگذاری تصویر", async () => { try { if (!file.files[0]) throw new Error("فایل را انتخاب کنید."); finUser(); const fid = await uploadPatientFile(file.files[0]); fin.attachChequeFile(pick.value, fid, file.files[0].name); rerenderFin(); message(finStatus("fin-cheques"), "تصویر چک ذخیره شد."); } catch (e) { message(finStatus("fin-cheques"), e.message, true); } }));
  box.append(bar);
  const withFiles = list.filter(c => c.files?.length);
  finTable(box, ["چک", "طرف حساب", "مبلغ", "تصویرها"], withFiles.map(c => { const links = el("span"); for (const f of c.files) { const a = el("a", f.name || "تصویر"); a.href = fileUrl({ fileId: f.id }); a.target = "_blank"; a.rel = "noopener"; links.append(a, " "); } return [faDigits(c.no), c.partyId ? partyName(c.partyId) : "—", rial(c.amount), links]; }), "هنوز تصویری برای چک‌ها بارگذاری نشده.");
  root.append(box);
})(finRenderers["fin-cheques"]);

// ── ۱۹. مصرف استاندارد هر نوع عمل (در «کالا و پکیج») ─────────────────
function standardSuggestion(type) {
  const ops = demo.state.surgeries.filter(x => x.status === "completed" && (x.type || "").includes(type) && x.doctorRecord?.items?.length), sum = new Map();
  for (const x of ops) for (const i of x.doctorRecord.items) sum.set(i.name, (sum.get(i.name) || 0) + (i.quantity || 0));
  return { n: ops.length, rows: [...sum].map(([name, q]) => ({ productId: fin.products.find(p => p.name === name)?.id, qty: Math.round(q / ops.length * 100) / 100 })).filter(r => r.productId) };
}
finRenderers["inv-products"] = (orig => root => {
  orig(root);
  // مصرف انبار هر خدمت (مالی ۹): کدام کالا، چه مقدار، از کدام انبار؛ خدمت بدون مصرف صریح نوشته می‌شود.
  { const rows = fin.services.filter(sv => sv.active !== false).map(sv => { const wh = fin.warehouses.find(w => w.id === fin.warehouseKey(sv.warehouseId || "wh-clinic"))?.name || "—", items = fin.serviceMaterials(sv.id, sv.warehouseId || "wh-clinic");
      return [fin.sections.find(x => x.id === sv.sectionId)?.name || "—", sv.name, items.length ? wh : "—", items.length ? items.map(i => `${i.name} × ${faDigits(i.qty)}`).join("، ") : "بدون مصرف انبار", items.length ? rial(items.reduce((n, i) => n + (i.cost || 0) * i.qty, 0)) : "—"]; });
    root.append(el("h3", "مصرف انبار هر خدمت"), el("p", "با ثبت هر خدمت در صندوق یا پذیرش، همین مقدار از همین انبار کم می‌شود. «بدون مصرف انبار» یعنی آن خدمت کالایی مصرف نمی‌کند؛ برای تغییر، در «تعاریف پایه ← بخش و خدمت» کالا یا پکیج خدمت را تعیین کنید.", "muted"), dataTable(["بخش", "خدمت", "انبار", "کالا و مقدار", "بهای میانگین"], rows, "خدمتی تعریف نشده است.")); }
  const types = [...new Set([...(demo.surgeryTypes || []), ...Object.keys(fin.settings.standardUse || {})])].filter(Boolean), s = finS("inv-products", {});
  const box = el("section", undefined, "panel std-use"); box.append(el("h3", "مصرف استاندارد عمل"), el("p", "تعداد استاندارد هر کالا برای یک عمل؛ مبنای گزارش «مصرف در برابر استاندارد». پیشنهاد از میانگین مصرف واقعی عمل‌های همان نوع است و تا ثبت نکنید اعمال نمی‌شود.", "muted"));
  const type = finSel(types.map(t => [t, t]), s.stdType || types[0] || ""); type.addEventListener("change", () => { s.stdType = type.value; rerenderFin(); });
  const rows = el("div", undefined, "minutes-rows"), add = (r = {}) => { const row = el("div", undefined, "checklist-add minutes-row"), p = finSel(fin.productsAt("wh-or").map(x => [x.id, `${x.name} (${x.unit})`]), r.productId || "", "کالا"), q = textInput(r.qty ? faDigits(r.qty) : "", 6); q.className = "qty-input"; q.setAttribute("aria-label", "تعداد استاندارد"); row.append(p, q, action("حذف", () => row.remove(), "text-button")); row.read = () => ({ productId: p.value, qty: normalizeDigits(q.value) }); rows.append(row); };
  for (const r of (fin.settings.standardUse || {})[type.value] || []) add(r); if (!rows.children.length) add();
  const sug = standardSuggestion(type.value), status = el("p", "", "data-message"); status.id = "std-use-status"; status.setAttribute("role", "status");
  box.append(labelled("نوع عمل", type), rows, action("+ کالا", () => add(), "text-button"),
    action(`پیشنهاد از میانگین ${faDigits(sug.n)} عمل`, () => { if (!sug.n) return message("std-use-status", "عمل انجام‌شده با اقلام ثبت‌شده برای این نوع نیست.", true); rows.replaceChildren(); for (const r of sug.rows) add(r); message("std-use-status", "پیشنهاد گذاشته شد؛ برای اعمال «ثبت» را بزنید."); }, "text-button"),
    action("ثبت مصرف استاندارد", () => guarded("std-use-status", () => { finUser(); fin.setStandardUse(type.value, Array.from(rows.children).map(r => r.read()).filter(x => x.productId)); rerenderFin(); message("std-use-status", `مصرف استاندارد «${type.value}» ثبت شد.`); })), status);
  root.append(box);
})(finRenderers["inv-products"]);

// ── ۱۴. پیشنهاد مرکز هزینه و حساب از شرح (بدون ارسال داده به بیرون) ─────────
const CC_RULES = [
  [/قبض|برق|آب|گاز|عوارض شهرداری/, "قبوض", "clinic"], [/اینترنت|شبکه|مودم/, "اینترنت و شبکه", "clinic"], [/شارژ تلفن|سیم ?کارت/, "شارژ تلفن", "clinic"],
  [/اسنپ|تپسی|تاکسی|پیک|آژانس|ایاب/, "ایاب و ذهاب و پیک", "clinic"], [/باربری|حمل/, "حمل و نقل", "warehouse"], [/کارمزد/, "کارمزد بانک", "finance"],
  [/چای|قند|شیرینی|میوه|پذیرایی|آبدارخانه|ناهار|غذا/, "پذیرایی", "clinic"], [/دستمال|مایع|شوینده|نظافت|سفیدکننده|الکل/, "کالای بهداشتی و نظافتی", "clinic"],
  [/خودکار|کاغذ|پرینتر|کارتریج چاپ|منگنه|زونکن|تحریر/, "لوازم تحریر", "clinic"], [/تعمیر|سرویس|نصب|لوله‌کش|برقکار|نقاش/, "تعمیرات و نگهداری", "clinic"],
  [/اجاره/, "اجاره", "clinic"], [/شارژ ساختمان/, "شارژ ساختمان", "clinic"], [/پیامک|اس ?ام ?اس/, "هزینهٔ پیامک", "marketing"],
  [/تبلیغ|آگهی|اینستاگرام|گوگل|کمپین|چاپ|بنر|تراکت/, "تبلیغ و چاپ و آگهی", "marketing"], [/سفر|هتل|بلیط|اقامت/, "سفر و اقامت", "management"], [/لباس|روپوش|یونیفرم/, "لباس", "clinic"],
  [/سرنگ|گاز استریل|دستکش|ماسک|سرم|آنژیوکت|باند/, "کالای پزشکی کلینیک", "clinic"], [/کارتریج آبی|کارتریج طلایی|لیگاشور|استپلر|ترای/, "هزینهٔ تجهیزات عمل", "surgery"],
];
const CC_CENTER = [[/لیزر|بوتاکس|فیلر|زیبایی|پوست|مو|PRP|هایفو|کرایو/i, "beauty"], [/آمپول|تزریق|مونجارو|اسپارتینا|ساکسندا/, "ampoule"], [/عمل|اتاق عمل|بیمارستان|جراحی/, "surgery"], [/کال ?سنتر|اپراتور/, "callcenter"]];
function suggestCost(text) {
  const t = String(text || "").trim(); if (t.length < 3) return null;
  // ۱) سابقهٔ همین کلینیک: ثبت‌های قبلی که کلمهٔ مشترک دارند (پرتکرارترین ترکیب حساب و مرکز).
  const words = t.split(/[\s،,.]+/).filter(w => w.length >= 3), votes = new Map();
  for (const c of fin.data.costs) { if (!c.desc || c.kind !== "cost") continue; const hit = words.filter(w => c.desc.includes(w)).length; if (!hit) continue; const k = `${c.moein}|${c.costCenter}`; votes.set(k, (votes.get(k) || 0) + hit); }
  const best = [...votes].sort((a, b) => b[1] - a[1])[0];
  if (best && best[1] >= 2) { const [moein, cc] = best[0].split("|"); return { moein, cc, why: "از ثبت‌های مشابه قبلی" }; }
  // ۲) قاعدهٔ کلمه‌ها؛ مرکز از کلمه‌های خدمت (زیبایی، آمپول، عمل) بر مرکز پیش‌فرض قاعده مقدم است.
  const rule = CC_RULES.find(([re]) => re.test(t)), center = CC_CENTER.find(([re]) => re.test(t))?.[1];
  if (!rule && !center) return null;
  return { moein: rule ? fin.accounts.find(a => a.name === rule[1])?.code || "" : "", cc: center || rule?.[2] || "", why: "از کلمه‌های شرح" };
}
costForm = (orig => function (key, opts) {
  const form = orig(key, opts), lab = t => [...form.querySelectorAll("label")].find(l => l.querySelector(":scope>span")?.textContent === t)?.querySelector("select,input,textarea");
  const desc = lab("توضیحات"), cc = lab("مرکز هزینه"), acc = lab("حساب"), kind = lab("نوع"); if (!desc || !cc || !acc) return form;
  const hint = el("p", "", "muted cost-suggest"), apply = action("اعمال پیشنهاد", () => { if (kind && !kind.value) { kind.value = "cost"; kind.dispatchEvent(new Event("change")); } if (hint.dataset.cc) cc.value = hint.dataset.cc; if (hint.dataset.moein && [...acc.options].some(o => o.value === hint.dataset.moein)) acc.value = hint.dataset.moein; cc.dispatchEvent(new Event("change")); }, "text-button"); hint.hidden = apply.hidden = true;
  const run = () => { const s = kind?.value === "income" ? null : suggestCost(desc.value); hint.hidden = apply.hidden = !s; if (!s) return; hint.dataset.cc = s.cc; hint.dataset.moein = s.moein; hint.textContent = `پیشنهاد (${s.why}): ${s.cc ? `مرکز «${fin.costCenters.find(c => c.id === s.cc)?.name}»` : ""}${s.cc && s.moein ? " · " : ""}${s.moein ? `حساب «${fin.accounts.find(a => a.code === s.moein)?.name}»` : ""}`; };
  desc.addEventListener("input", run); desc.closest("label")?.after(hint, apply);
  return form;
})(costForm);

// ── ۲۳. فرم پذیرش ساده‌تر + اقلام مصرفی خدمت با بهای میانگین موزون ─────────────
// شناسهٔ فیلدها عوض نمی‌شود؛ فیلدهای اختیاری داخل قاب جمع‌شده می‌روند و اگر مقدار داشته باشند باز می‌مانند.
{
  const form = byId("demo-reception-form");
  if (form) {
    // تعرفهٔ پذیرش از تعریف حسابداری، همین که حسابداری آماده است.
    applyClinicServiceCatalog(true); syncReceptionServices(rf("service").value);
    // فقط فیلدی که کاربر پر می‌کند قاب را باز نگه می‌دارد؛ کد و خروجی فقط‌خواندنی حساب نمی‌شود.
    const filled = n => [...n.querySelectorAll("input,select,textarea")].some(c => !c.readOnly && !c.disabled && (c.type === "checkbox" ? c.checked : c.tagName === "SELECT" ? c.selectedIndex > 0 && !/^بدون|ثبت نشده/.test(c.value) : c.value && !["ثبت نشده", "۰", "0", "خیر", "ندارد"].includes(String(c.value).trim())));
    // واحد جابه‌جایی: کل ردیف (.bt-row) یا کل گروه تیک‌ها (.bt-checks) یا خود برچسب؛ تکراری حذف می‌شود.
    const unit = id => { const c = byId(`demo-reception-${id}`); return c?.closest(".bt-row") || c?.closest(".bt-checks") || c?.closest("label, .bt-field"); };
    const group = (ids, title) => { const nodes = [...new Set(ids.map(unit).filter(Boolean))]; if (!nodes.length) return;
      const d = el("details", undefined, "rec-more bt-wide"), body = el("div", undefined, nodes[0].classList.contains("bt-row") ? "bt-rows" : "bt-grid"); d.append(el("summary", title), body); nodes[0].before(d); body.append(...nodes);
      const sync = () => { if (nodes.some(filled)) d.open = true; }; sync(); form.addEventListener("change", sync); };
    // سابقهٔ پزشکی الزامی است (۱۴۰۵/۰۹/۲۱): باز می‌ماند و یا یکی از موارد ثبت می‌شود یا «سابقهٔ پزشکی ندارد».
    const noHistory = el("input"); noHistory.type = "checkbox"; noHistory.id = "demo-reception-no-history";
    const noHistoryLabel = el("label", undefined, "bt-check"); noHistoryLabel.append(noHistory, el("span", "سابقهٔ پزشکی ندارد"));
    rf("flag-bloodfat")?.closest(".bt-checks")?.append(noHistoryLabel);
    const historyIds = ["flag-bloodfat", "flag-allergy", "flag-diabetes", "flag-heart", "flag-surgery", "flag-meds"], historyText = ["surgery-history", "meds", "special-disease"];
    const hasHistory = () => historyIds.some(id => rf(id)?.checked) || historyText.some(id => String(rf(id)?.value || "").trim());
    noHistory.addEventListener("change", () => { if (noHistory.checked) for (const id of historyIds) if (rf(id)) { rf(id).checked = false; rf(id).dispatchEvent(new Event("change")); } });
    for (const id of historyIds) rf(id)?.addEventListener("change", () => { if (rf(id).checked) noHistory.checked = false; });
    form.addEventListener("reset", () => { noHistory.checked = false; });
    globalThis.receptionHistoryCheck = () => { if (!hasHistory() && !noHistory.checked) throw Error("سابقهٔ پزشکی را ثبت کنید یا «سابقهٔ پزشکی ندارد» را بزنید."); };
    group(["assistant", "device"], "دستیار و دستگاه (اختیاری)");
    // اقلام مصرفی خدمت (اختیاری): با ثبت پذیرش، حوالهٔ مصرف به مرکز همان خدمت با بهای میانگین موزون و سند هزینه.
    const dept = () => rf("department").value;
    const selectedService = () => {
      const row = demo.receptionCatalog.services[dept()]?.find(x => x.name === rf("service").value);
      return row?.financeServiceId ? fin.services.find(x => x.id === row.financeServiceId) : null;
    };
    const target = () => [selectedService()?.warehouseId || (/زیبایی/.test(dept()) ? "wh-beauty" : /آمپول|تزریق/.test(dept()) ? "wh-central" : "wh-clinic"), /زیبایی/.test(dept()) ? "beauty" : /آمپول|تزریق/.test(dept()) ? "ampoule" : "clinic"];
    const box = el("fieldset", undefined, "bt-section rec-items"), rows = el("div", undefined, "minutes-rows"), total = el("output", "—");
    // اجباری (۱۴۰۵/۰۹/۲۱): یا کالا و مقدار، یا تیک صریح «بدون مصرف انبار».
    const none = el("input"); none.type = "checkbox"; none.id = "demo-reception-no-items"; const noneLabel = el("label", undefined, "bt-check"); noneLabel.append(none, el("span", "این خدمت مصرف انبار ندارد"));
    none.addEventListener("change", () => { if (none.checked) rows.replaceChildren(); calc(); });
    box.append(el("legend", "اقلام مصرفی خدمت (الزامی)"), el("small", "کالا و مقدار را ثبت کنید یا «مصرف انبار ندارد» را بزنید. از انبار همان بخش با بهای میانگین موزون کم می‌شود؛ سند خودکار است.", "muted"), rows);
    const calc = () => { let t = 0; for (const r of rows.children) { const x = r.read(); if (x.productId && x.qty) t += fin.avgCost(x.productId, x.warehouseId || target()[0]) * x.qty; } total.textContent = t ? rial(t) : "—"; };
    // پذیرش ↔ انبار (دور ۵): فهرست کالا = کالاهای انبار همین بخش + هر کالایی که در انباری موجودی دارد؛
    // هر ردیف انبار خودش را دارد (پیش‌فرض: انبار همین بخش اگر موجودی دارد، وگرنه انباری که بیشترین موجودی را دارد) و موجودی همان انبار نشان داده می‌شود.
    const allowed = x => (!/کالای فروش/.test(x.group) && (!/مونجارو/.test(x.name) || /آمپول|تزریق/.test(dept()))) || x.id === selectedService()?.productId;
    const productChoices = () => { const home = new Set(fin.productsAt(target()[0]).map(x => x.id)); return fin.products.filter(x => allowed(x) && (home.has(x.id) || fin.warehouses.some(w => fin.stock(x.id, w.id) > 0))); };
    const whFor = pid => { const [home] = target(); if (!pid || fin.stock(pid, home) > 0) return home; const best = fin.warehouses.map(w => [w.id, fin.stock(pid, w.id)]).sort((a, b) => b[1] - a[1])[0]; return best && best[1] > 0 ? best[0] : home; };
    const add = (selected = "", defaultQty = "", automatic = false) => { const r = el("div", undefined, "checklist-add minutes-row"), p = finSel(productChoices().map(x => [x.id, `${x.name} (${x.unit})`]), selected, "کالا"), w = el("select"), q = textInput(defaultQty, 8), info = el("small", "", "muted"); q.className = "qty-input"; q.setAttribute("aria-label", "مقدار مصرف"); q.placeholder = "تعداد یا سی‌سی"; q.inputMode = "decimal"; p.setAttribute("aria-label", "کالای مصرفی"); w.setAttribute("aria-label", "انبار برداشت"); if (automatic) r.dataset.auto = "service";
      const fillWh = keep => { const pid = p.value, [home] = target(), ids = [...new Set([home, ...fin.warehouses.filter(x => pid && fin.stock(pid, x.id) > 0).map(x => x.id)])]; options(w, ids.map(id => ({ id, name: `${fin.warehouses.find(x => x.id === id)?.name || id}${pid ? ` · ${faDigits(fin.stock(pid, id))}` : ""}` })), keep && ids.includes(keep) ? keep : whFor(pid)); w.hidden = !pid; };
      const show = () => { const wh = w.value || target()[0]; info.textContent = p.value ? `موجودی ${faDigits(fin.stock(p.value, wh))} · میانگین ${rial(fin.avgCost(p.value, wh))}` : ""; info.classList.toggle("warn", !!p.value && fin.stock(p.value, wh) <= 0); calc(); };
      p.addEventListener("change", () => { delete r.dataset.auto; fillWh(); show(); }); w.addEventListener("change", show); q.addEventListener("input", calc);
      r.refill = () => { options(p, [{id:"",name:"کالا"}, ...productChoices().map(x => ({id:x.id,name:`${x.name} (${x.unit})`}))], p.value); fillWh(w.value); show(); };
      none.checked = false; r.append(p, w, q, info, action("حذف", () => { r.remove(); calc(); }, "text-button")); r.read = () => ({ productId: p.value, qty: finQuantity(q.value) || 0, warehouseId: w.value || target()[0] }); rows.append(r); fillWh(); show(); };
    const tot = el("label", undefined, "bt-field"); tot.append(el("span", "بهای اقلام (میانگین موزون)"), total);
    box.append(action("+ کالای مصرفی", () => add(), "text-button"), noneLabel, tot);
    // داخل همان بخش «بخش، خدمت، پزشک و دستگاه».
    const svcSection = rf("service")?.closest("fieldset");
    if (svcSection) svcSection.append(box); else (form.querySelector(".bt-actions") || byId("demo-reception-save"))?.before(box);
    const pending = () => Array.from(rows.children).map(r => r.read()).filter(x => x.productId || x.qty);
    const preselect = () => {
      // مصرف تعریف‌شدهٔ خدمت (اسپارتینا = میلی‌گرم دوز)؛ تیک «ندارد» با هر تغییر خدمت پاک می‌شود تا دوباره تصمیم گرفته شود.
      const linked = selectedService(), wanted = linked ? fin.serviceMaterials(linked.id, target()[0]) : [];
      none.checked = false;
      const ids = new Set(wanted.map(x=>x.productId));
      for (const r of rows.querySelectorAll('[data-auto="service"]')) if (!ids.has(r.read().productId) || r.dataset.warehouse !== target()[0]) r.remove();
      for (const r of rows.children) r.refill();
      const selected = new Set(pending().map(x=>x.productId));
      for (const x of wanted) if (!selected.has(x.productId)) { add(x.productId,String(x.qty),true); rows.lastElementChild.dataset.warehouse=target()[0]; }
      calc();
    };
    for (const key of ["department", "service"]) rf(key)?.addEventListener("change", preselect);
    const originalDefaults = receptionDefaults;
    receptionDefaults = function (force) { const before = receptionDefaultsFor; originalDefaults(force); if (force || before !== receptionDefaultsFor) { rows.replaceChildren(); preselect(); noHistory.checked = false; } };
    demo.admit = (orig => function (appointmentId, ...rest) {
      if (appointmentId !== rf("appointment").value || !form.closest(".view")?.classList.contains("active")) {
        return orig.call(this, appointmentId, ...rest);
      }
      receptionHistoryCheck();
      const lines = pending();
      if (!lines.length) { if (!none.checked) throw Error("اقلام مصرفی خدمت را ثبت کنید یا «این خدمت مصرف انبار ندارد» را بزنید."); const out = orig.call(this, appointmentId, ...rest); none.checked = false; return out; }
      if (lines.some(x => !x.productId || !(x.qty > 0))) throw Error("کالا و مقدار مصرف را کامل کنید؛ اگر تزریق انجام نشده، ردیف مصرف را حذف کنید.");
      const [warehouseId, costCenter] = target(), a = demo.state.appointments.find(x => x.id === appointmentId);
      finUser();
      const r = fin.withReceptionIssue({ date: a?.date || todayISO, warehouseId, costCenter, caseId: a?.caseId || "", desc: `مصرف پذیرش ${person(a?.personId)}`, lines }, () => orig.call(this, appointmentId, ...rest));
      rows.replaceChildren(); calc(); return r;
    })(demo.admit);
  }
}
