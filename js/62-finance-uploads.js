"use strict";
// ورود فایل‌های مالی (فقط مدیر، دکتر، مدیر مالی و حسابدار):
// ۱. «مغایرت‌گیری بانک»: صورتحساب بانک (xlsx/csv) را برای یک حساب بارگذاری کن؛ با دفتر همان حساب در همان بازه تطبیق می‌شود
//    (مبلغ برابر، فاصلهٔ تاریخ تا ۳ روز). خروجی: تطبیق‌شده، فقط در بانک (ثبت‌نشده در پنل)، فقط در پنل (در بانک نیامده)، اختلاف مانده.
// ۲. «حقوق پرسنل»: خروجی تب ماه شیت حقوق و دستمزد؛ ریز هر نفر + کنترل جمع‌ها + ثبت سند حقوق ماه (هزینه حقوق ← حقوق پرداختنی).
// ۳. تنخواه: خروجی تب‌های تنخواه؛ هزینه‌ها از تنخواه با وضعیت «منتظر تأیید حسابدار» و شارژها از صندوق به تنخواه ثبت می‌شوند.
// فایل خام روی سرور نمی‌ماند؛ ردیف‌ها در .local سرور با دسترسی محدود نگه داشته می‌شوند.

const finUp = { bank: [], payroll: [], petty: [], pettyImported: new Set(), state: { bankId: "", payrollId: "" } };
const upCanUse = () => typeof finCanUse === "function" ? finCanUse() : false;
const toBase64 = file => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = () => no(Error("فایل خوانده نشد.")); r.readAsDataURL(file); });
async function finUpload(kind, file, meta = {}) {
  if (!file) throw Error("فایل را انتخاب کنید.");
  if (!(kind === "bank" ? /\.(xlsx|csv|pdf)$/i : /\.(xlsx|csv)$/i).test(file.name)) throw Error("فرمت فایل پشتیبانی نمی‌شود.");
  const r = await fetch(`/api/finance/upload?kind=${kind}`, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, fileName: file.name, contentBase64: await toBase64(file), meta }) });
  const body = await r.json().catch(() => ({})); if (!r.ok) throw Error(body.error || "بارگذاری انجام نشد."); return body;
}
async function finUploads(kind) { const r = await fetch(`/api/finance/uploads?kind=${kind}`, { credentials: "same-origin", cache: "no-store" }); if (!r.ok) return []; finUp[kind] = await r.json(); return finUp[kind]; }
const upIso = d => /^\d{4}-\d\d-\d\d$/.test(d) ? d : (typeof parseSheetDate === "function" ? parseSheetDate(d) : "") || "";
function uploadBox(title, hint, kind, metaFn, after) {
  const box = el("div", undefined, "panel list-filters fin-upload"), file = el("input"), status = el("p", "", "data-message");
  file.type = "file"; file.accept = kind === "bank" ? ".xlsx,.csv,.pdf" : ".xlsx,.csv"; file.setAttribute("aria-label", title);
  const go = action(title, async () => { status.classList.remove("warning"); status.textContent = "در حال خواندن…"; try { const res = await finUpload(kind, file.files[0], metaFn ? metaFn() : {}); status.textContent = `${faDigits(res.rows)} ردیف خوانده شد.`; await finUploads(kind); after?.(res); } catch (e) { status.textContent = e.message; status.classList.add("warning"); } }, "refresh-button");
  box.append(el("small", hint, "muted"), file, go, status); return box;
}

// ── مغایرت‌گیری بانک ──────────────────────────────────────────
function bankReconcile(bankId, statement) {
  const lines = fin.journal().filter(j => j.moein === "010201" && j.tafsili === `bank:${bankId}`).map(j => ({ date: j.voucher.date, in: j.debit || 0, out: j.credit || 0, desc: j.desc || j.voucher.desc, no: j.voucher.fixedNo, used: false }));
  const rows = statement.map(s => ({ ...s, iso: upIso(s.date) })).filter(s => s.iso).sort((a, b) => a.iso.localeCompare(b.iso));
  if (!rows.length) return null;
  const from = rows[0].iso, to = rows.at(-1).iso, inRange = d => d >= from && d <= to, days = (a, b) => Math.abs((Date.parse(a) - Date.parse(b)) / 864e5);
  const ledger = lines.filter(l => inRange(l.date)), matched = [], bankOnly = [];
  for (const s of rows) {
    const amt = s.in || s.out, dir = s.in ? "in" : "out";
    const hit = ledger.filter(l => !l.used && l[dir] === amt && days(l.date, s.iso) <= 3).sort((a, b) => days(a.date, s.iso) - days(b.date, s.iso))[0];
    if (hit) { hit.used = true; matched.push([s, hit]); } else bankOnly.push(s);
  }
  const panelOnly = ledger.filter(l => !l.used), sum = (a, k) => a.reduce((t, x) => t + (x[k] || 0), 0);
  const ledgerBalance = lines.filter(l => l.date <= to).reduce((n, l) => n + l.in - l.out, 0), lastBal = [...rows].reverse().find(r => r.balance != null)?.balance ?? null;
  return { from, to, matched, bankOnly, panelOnly, bankIn: sum(rows, "in"), bankOut: sum(rows, "out"), panelIn: sum(ledger, "in"), panelOut: sum(ledger, "out"), lastBal, ledgerBalance };
}
function renderBankRec(root) {
  root.replaceChildren(); if (!upCanUse()) { root.append(el("p", "فقط مدیر، دکتر و واحد مالی.", "data-message warning")); return; }
  const s = finUp.state, banks = fin.banks.filter(b => b.active !== false);
  const pick = el("select"); options(pick, [{ id: "", name: "حساب بانکی را انتخاب کنید" }, ...banks.map(b => ({ id: b.id, name: bankLabel(b) }))], s.bankId);
  pick.addEventListener("change", () => { s.bankId = pick.value; renderBankRec(root); });
  const bar = el("div", undefined, "panel list-filters"); bar.append(labelled("حساب بانکی", pick)); root.append(bar);
  if (!s.bankId) { root.append(el("p", "حساب را انتخاب کنید، بعد صورتحساب همان حساب را از اینترنت‌بانک (XLSX، CSV یا PDF متنی) بارگذاری کنید.", "data-message")); return; }
  root.append(uploadBox("بارگذاری صورتحساب و تطبیق", "ستون‌های تاریخ، واریز/برداشت (یا بدهکار/بستانکار)، شرح و مانده خودکار پیدا می‌شوند.", "bank", () => ({ bankId: s.bankId, key: s.bankId }), () => renderBankRec(root)));
  const up = finUp.bank.filter(u => u.meta?.bankId === s.bankId).at(-1);
  if (!up) { root.append(el("p", "برای این حساب هنوز صورتحسابی بارگذاری نشده.", "data-message")); return; }
  const r = bankReconcile(s.bankId, up.data);
  if (!r) { root.append(el("p", "تاریخ معتبری در صورتحساب نبود.", "data-message warning")); return; }
  root.append(el("p", `صورتحساب ${up.file} · ${jalaliText(r.from)} تا ${jalaliText(r.to)}`, "muted"));
  repCards(root, [["تطبیق‌شده", faDigits(r.matched.length)], ["فقط در بانک (در پنل ثبت نشده)", faDigits(r.bankOnly.length)], ["فقط در پنل (در بانک نیامده)", faDigits(r.panelOnly.length)], ["واریز بانک / پنل", `${rial(r.bankIn)} / ${rial(r.panelIn)}`], ["برداشت بانک / پنل", `${rial(r.bankOut)} / ${rial(r.panelOut)}`], ["ماندهٔ آخر بانک / ماندهٔ دفتر", `${r.lastBal == null ? "—" : rial(r.lastBal)} / ${rial(r.ledgerBalance)}`]]);
  root.append(el("h3", "فقط در بانک — باید در پنل ثبت شود (دریافت، هزینه یا انتقال)"));
  root.append(dataTable(["تاریخ", "واریز", "برداشت", "شرح بانک", "پیگیری"], r.bankOnly.map(x => [jalaliText(x.iso), x.in ? rial(x.in) : "", x.out ? rial(x.out) : "", x.desc, faDigits(x.ref || "")]), "همهٔ ردیف‌های بانک در پنل پیدا شد."));
  root.append(el("h3", "فقط در پنل — در صورتحساب بانک نیامده (بررسی حساب یا تاریخ)"));
  root.append(dataTable(["تاریخ", "واریز", "برداشت", "شرح سند", "سند"], r.panelOnly.map(x => [jalaliText(x.date), x.in ? rial(x.in) : "", x.out ? rial(x.out) : "", x.desc, faDigits(x.no)]), "ثبت اضافه‌ای در پنل نیست."));
  const done = el("details", undefined, "auto-fields"); done.append(el("summary", `ردیف‌های تطبیق‌شده (${faDigits(r.matched.length)})`), dataTable(["تاریخ بانک", "تاریخ سند", "مبلغ", "شرح بانک", "سند"], r.matched.map(([b, l]) => [jalaliText(b.iso), jalaliText(l.date), rial(b.in || b.out), b.desc, faDigits(l.no)]), "")); root.append(done);
}

// ── حقوق پرسنل ────────────────────────────────────────────────
const PAY_COLS = [["جمع حقوق و مزایا", "جمع حقوق و مزایا"], ["کسری (دستی)", "کسری"], ["قسط وام", "قسط وام"], ["کسر بدهی خدمات زیبایی (خودکار)", "بدهی زیبایی"], ["علی‌الحساب (دستی)", "علی‌الحساب"], ["علی‌الحساب خودکار (از واریزی‌ها)", "علی‌الحساب از واریزی"], ["قابل واریز", "قابل واریز"]];
const EARN = ["حقوق پایه", "مبلغ ساعت / تعداد", "پورسانت کال سنتر", "مبلغ پودر", "مبلغ ارجاع جراحی", "ارجاع زیبایی (مبلغ دستی)", "پرکیس", "پورسانت زیبایی", "۱۲٪ واریزی شرکا", "سایر / پاداش (دستی)"];
// کنترل هر ردیف با مبلغ اختلاف (درخواست مالی ۱۴۰۵/۰۹/۲۱): نام هر کنترل صریح است، نه «درست».
function payrollCheck(p) {
  const v = p.values, issues = [], g = k => v[k] || 0, earn = EARN.reduce((t, k) => t + g(k), 0), total = g("جمع حقوق و مزایا"), gap = (a, b) => rial(Math.abs(a - b));
  if (total && Math.abs(earn - total) > 10) issues.push(`جمع اجزا (${rial(earn)}) با «جمع حقوق و مزایا» ${gap(earn, total)} اختلاف دارد`);
  const ded = g("کسری (دستی)") + g("قسط وام") + g("کسر بدهی خدمات زیبایی (خودکار)"), net = v["خالص پس از کسورات"] !== undefined ? g("خالص پس از کسورات") : total - ded;
  if (v["خالص پس از کسورات"] !== undefined && Math.abs(total - ded - net) > 10) issues.push(`خالص باید جمع منهای کسورات (${rial(total - ded)}) باشد؛ ${gap(total - ded, net)} اختلاف`);
  const adv = g("علی‌الحساب (دستی)") + g("علی‌الحساب خودکار (از واریزی‌ها)"), prev = g("مانده / اضافه از ماه قبل");
  if (v["قابل واریز"] !== undefined && Math.abs(net + prev - adv - g("قابل واریز")) > 10) issues.push(`قابل واریز باید خالص + ماندهٔ ماه قبل − علی‌الحساب دستی و خودکار (${rial(net + prev - adv)}) باشد؛ ${gap(net + prev - adv, g("قابل واریز"))} اختلاف${prev ? "" : "؛ اگر ماندهٔ ماه قبل یا انتقال علی‌الحساب در شیت هست، همین علت است"}`);
  if (g("قابل واریز") < 0) issues.push("قابل واریز منفی (علی‌الحساب بیشتر از حقوق)");
  if (!p.unit) issues.push("واحد ثبت نشده");
  return issues;
}
const PAY_OK = "جمع اجزا، خالص و قابل واریز با هم می‌خوانند";
function renderFinPayroll(root) {
  root.replaceChildren(); if (!upCanUse()) { root.append(el("p", "فقط مدیر، دکتر و واحد مالی.", "data-message warning")); return; }
  const monthPick = el("input"); monthPick.value = (sheetDate(todayISO) || "").slice(0, 7); monthPick.placeholder = "۱۴۰۵/۰۸"; monthPick.setAttribute("aria-label", "ماه فایل جدید");
  const box = uploadBox("بارگذاری حقوق ماه", "از شیت «حقوق و دستمزد ۱۴۰۵» تب همان ماه (مثل «ماه آبان ۱۴۰۵») را xlsx بگیرید. مبالغ شیت تومان است؛ این‌جا ریال است.", "payroll", () => ({ month: monthPick.value, key: monthPick.value.replace("/", "") }), () => renderFinPayroll(root));
  box.prepend(labelled("ماه فایل جدید (برای بارگذاری)", monthPick)); root.append(box);
  const list = finUp.payroll; if (!list.length) { root.append(el("p", "هنوز حقوق ماهی وارد نشده.", "data-message")); return; }
  const pick = el("select"); options(pick, list.map(u => ({ id: u.id, name: `${u.meta?.month || ""} · ${u.file}` })).reverse(), finUp.state.payrollId || list.at(-1).id); pick.addEventListener("change", () => { finUp.state.payrollId = pick.value; renderFinPayroll(root); });
  const bar = el("div", undefined, "panel list-filters"); bar.append(labelled("ماه گزارش انتخاب‌شده", pick)); root.append(bar);
  const up = list.find(u => u.id === pick.value) || list.at(-1), d = up.data, people = d.people, cols = d.columns || PAY_COLS.map(c => c[0]);
  const isMoney = c => !/ساعت|تعداد/.test(c), cell = (c, v) => !v ? "—" : isMoney(c) ? rial(v) : faDigits(v);
  const sum = c => people.reduce((t, p) => t + (p.values[c] || 0), 0), checks = people.map(p => [p, payrollCheck(p)]), bad = checks.filter(([, i]) => i.length);
  const totalMismatch = d.total ? cols.filter(c => isMoney(c) && Math.abs(sum(c) - (d.total[c] || 0)) > 10) : [];
  repCards(root, [["نفرات", faDigits(people.length)], ["جمع حقوق و مزایا", rial(sum("جمع حقوق و مزایا"))], ["علی‌الحساب (دستی + خودکار)", rial(sum("علی‌الحساب (دستی)") + sum("علی‌الحساب خودکار (از واریزی‌ها)")), `دستی ${rial(sum("علی‌الحساب (دستی)"))} · خودکار ${rial(sum("علی‌الحساب خودکار (از واریزی‌ها)"))}`], ["قابل واریز", rial(sum("قابل واریز"))], ["ردیف دارای ایراد", faDigits(bad.length)], ["کنترل با «جمع کل» شیت", totalMismatch.length ? `${faDigits(totalMismatch.length)} ستون مغایر` : "برابر"]]);
  // جدول اصلی مثل شیت: ردیف، واحد، نام، قاعده، همهٔ ستون‌ها به ترتیب شیت، توضیحات، کنترل.
  const units = [...new Set(people.map(p => p.unit || "بدون واحد"))], rows = [];
  for (const u of units) { const g = checks.filter(([p]) => (p.unit || "بدون واحد") === u); for (const [p, i] of g) rows.push([p.unit, p.name, p.rule, ...cols.map(c => cell(c, p.values[c])), p.note, i.length ? i.join("؛ ") : PAY_OK]); }
  rows.push(["جمع کل", "", "", ...cols.map(c => cell(c, sum(c))), "", totalMismatch.length ? `مغایر با شیت: ${totalMismatch.join("، ")}` : "برابر با شیت"]);
  const wrap = el("div", undefined, "bt-table-scroll"); wrap.append(dataTable(["واحد", "نام", "قاعده حقوق", ...cols, "توضیحات", "کنترل"], rows, "")); root.append(el("h3", `حقوق ${up.meta?.month || ""} (مطابق تب شیت حقوق)`), wrap);
  if (d.fixed?.length) root.append(el("h3", "سایر پرداخت‌های ثابت"), dataTable(["عنوان", "طرف", "قاعده", "مبلغ"], d.fixed.map(f => [f.unit, f.name, f.rule, rial(f.values["قابل واریز"] || f.values["جمع حقوق و مزایا"] || 0)]), ""));
  if (d.perCase?.length) root.append(el("h3", "پرکیس کادر اتاق عمل"), dataTable(["نام", "سمت", "واحد", "فی", "تعداد خودکار (حضور)", "تعداد دستی", "تعداد نهایی", "مبلغ", "توضیح"], d.perCase.map(x => [x.name, x.role, x.unit, rial(x.rate), faDigits(x.auto), x.manual ? faDigits(x.manual) : "—", faDigits(x.count), rial(x.amount), x.note]), ""));
  root.append(el("h3", "جمع هر واحد"), dataTable(["واحد", "نفر", "جمع حقوق و مزایا", "قابل واریز"], units.map(u => { const g = people.filter(p => (p.unit || "بدون واحد") === u); return [u, faDigits(g.length), rial(g.reduce((t, p) => t + (p.values["جمع حقوق و مزایا"] || 0), 0)), rial(g.reduce((t, p) => t + (p.values["قابل واریز"] || 0), 0))]; }), ""));
  const status = el("p", "", "data-message"), posted = fin.data.vouchers.find(v => v.source?.kind === "payroll" && v.source.id === up.id && v.status !== "void");
  const post = action(posted ? `سند حقوق ${up.meta?.month || ""} ثبت شده (${voucherNo(posted.id)})` : `ثبت سند جمعی حقوق ماه ${faDigits(up.meta?.month || "")}`, () => { try { const total = sum("جمع حقوق و مزایا") + (d.fixed || []).reduce((t, f) => t + (f.values["جمع حقوق و مزایا"] || 0), 0), date = upIso(`${(up.meta?.month || sheetDate(todayISO).slice(0, 7))}/28`) || todayISO; if (!total) throw Error("جمع حقوق صفر است."); const v = fin.post({ date, desc: `حقوق و دستمزد ${up.meta?.month || ""}`, source: { kind: "payroll", id: up.id }, lines: [{ moein: fin.accounts.find(a => a.name === "حقوق و دستمزد").code, debit: Math.round(total) }, { moein: "040104", credit: Math.round(total) }] }); status.textContent = `سند ${voucherNo(v.id)} ثبت شد (جمع ماه؛ ریز در همین صفحه).`; renderFinPayroll(root); } catch (e) { status.textContent = e.message; status.classList.add("warning"); } }, "refresh-button");
  // اگر برای همین ماه «حقوق در پنل» به تفکیک نفر سند خورده، سند جمعی دوباره‌شماری است.
  const perPerson = (fin.data.payrollRuns || []).some(r => r.status === "posted" && r.month === normalizeDigits(up.meta?.month || "").replace(/[-.]/g, "/"));
  post.disabled = !!posted || perPerson; if (perPerson) post.textContent = "سند حقوق این ماه به تفکیک نفر ثبت شده"; root.append(post, status);
}

// ── تنخواه از شیت ──────────────────────────────────────────────
function importPetty(rows, { multiplier = 1, chargeFrom = "" } = {}) {
  const rep = { costs: 0, charges: 0, skipped: 0, approved: 0 };
  const acc = name => fin.accounts.find(a => a.code.startsWith("06") && a.name === name), rules = [[/پذیرایی|ناهار|میوه|شیرینی|غذا/, "پذیرایی"], [/پیک|اسنپ|ایاب|تاکسی/, "ایاب و ذهاب و پیک"], [/تحریر|کاغذ/, "لوازم تحریر"], [/نظافت|بهداشتی/, "کالای بهداشتی و نظافتی"], [/تعمیر/, "تعمیرات و نگهداری"], [/قبض|قبوض/, "قبوض"], [/اینترنت|شبکه/, "اینترنت و شبکه"], [/خرید|ملزومات|مصرفی/, "ملزومات مصرفی"]];
  const center = t => /زیبایی/.test(t) ? "beauty" : /جراحی|اتاق عمل/.test(t) ? "surgery" : /مارکت|تبلیغ/.test(t) ? "marketing" : "clinic";
  for (const r of rows) {
    const date = upIso(r.date), key = [r.box, r.date, r.amount, r.charge, r.desc, r.invoice].join("|");
    if (!date || finUp.pettyImported.has(key) || fin.data.costs.some(c => c.pettySource === key) || fin.data.vouchers.some(v => v.source?.kind === "petty-charge" && v.source.id === key)) { rep.skipped++; continue; }
    try {
      if (r.charge > 0 || /شارژ/.test(r.rowKind)) {
        const amt = Math.round((r.charge || r.amount) * multiplier);
        if (!chargeFrom || !amt) { rep.skipped++; continue; }
        fin.post({ date, desc: `شارژ ${r.tab} · ${r.desc}`, source: { kind: "petty-charge", id: key }, lines: [{ moein: "010102", tafsili: `box:${r.box}`, debit: amt }, { moein: chargeFrom.startsWith("bank:") ? "010201" : "010101", tafsili: chargeFrom, credit: amt }] }); rep.charges++;
      }
      else if (r.amount > 0) { const text = `${r.costType} ${r.desc}`, rule = rules.find(([re]) => re.test(text)), a = acc(rule ? rule[1] : "متفرقه") || acc("متفرقه"); const c = fin.saveCost({ kind: "cost", date, costCenter: center(`${r.center} ${r.box === "petty-beauty" ? "زیبایی" : r.tab}`), moein: a.code, payments: [{ method: "cash", boxId: r.box, amount: Math.round(r.amount * multiplier) }], desc: [r.desc, r.party, r.invoice && `فاکتور ${r.invoice}`].filter(Boolean).join(" · ") }); c.pettySource = key; if (/^(?:تأیید شده|تایید شده|تأیید|تایید)$/.test(r.status)) { fin.reviewPetty(c.id, true, "تأییدشده در شیت تنخواه"); rep.approved++; } rep.costs++; }
      else { rep.skipped++; continue; }
      finUp.pettyImported.add(key);
    } catch { rep.skipped++; }
  }
  return rep;
}
async function loadFinanceUploads() {
  if (!upCanUse()) return null;
  await Promise.all(["petty","bank","payroll"].map(finUploads));
  return null;
}
function renderPettyUpload(root) {
  if (!upCanUse()) return;
  const block = el("section", undefined, "panel bt-form");
  block.append(uploadBox("خواندن فایل تنخواه", "خروجی XLSX یا CSV تب «تنخواه کلینیک»، «تنخواه زیبایی» یا «ورودی تنخواه» خوانده می‌شود. بارگذاری فایل سند صادر نمی‌کند.", "petty", () => ({}), () => rerenderFin()));
  const up = finUp.petty.at(-1);
  if (up) {
    const rows = up.data || [], total = rows.length, reversals = rows.filter(r => r.amount < 0 || r.charge < 0).length;
    const review = el("details", undefined, "bt-section"); review.append(el("summary", `پیش‌نمایش آخرین فایل · ${faDigits(total)} ردیف`));
    const grid = el("div", undefined, "bt-grid");
    const units = field(grid, "واحد مبلغ در فایل", finSel([["1","ریال"],["10","تومان"]], "", "انتخاب کنید"));
    const from = field(grid, "حساب مبدأ شارژ", finSel([["box:box-cash","صندوق ریالی"], ...fin.banks.filter(b => b.active && b.kind !== "fx").map(b => [`bank:${b.id}`,bankLabel(b)])], "", "بدون ثبت شارژها"));
    const feedback = el("p", "", "data-message"); feedback.setAttribute("role","status");
    review.append(grid, dataTable(["تاریخ","نوع","شرح","مبلغ در فایل"], rows.slice(0,20).map(r => [faDigits(r.date),r.rowKind,r.desc,faNumber(r.amount || r.charge)]),"ردیفی نیست."));
    if (reversals) review.append(el("p", `${faDigits(reversals)} ردیف برگشت در پیش‌نمایش است و خودکار سند نمی‌شود؛ رسید برگشت را جدا بررسی کنید.`, "warning"));
    review.append(action("ثبت ردیف‌های بررسی‌شده", () => {
      if (!units.value) { feedback.textContent = "واحد مبلغ فایل را مشخص کنید."; return; }
      finUser(); const result = importPetty(rows, { multiplier:Number(units.value), chargeFrom:from.value });
      feedback.textContent = `${faDigits(result.costs)} هزینه و ${faDigits(result.charges)} شارژ ثبت شد؛ ${faDigits(result.skipped)} ردیف بدون ثبت ماند.`;
      storeSoon();
    }),feedback); block.append(review);
  }
  root.prepend(block);
}

const _renderPetty = finRenderers["fin-pettycash"];
finRenderers["fin-pettycash"] = root => { _renderPetty(root); renderPettyUpload(root); };
finRenderers["fin-bankrec"] = root => renderBankRec(root);
finRenderers["fin-payroll"] = root => renderFinPayroll(root);
for (const v of ["fin-bankrec", "fin-payroll"]) internalRenderers[v] = rerenderFin;

// درخواست‌های اقساط از مشاورهٔ مالی قوتی، بالای صفحهٔ اقساط؛ بعد از ساخت طرح اقساط بسته می‌شود.
{ const _inst = finRenderers["fin-installments"]; finRenderers["fin-installments"] = root => { _inst(root); const reqs = (demo.state.financeRequests || []).filter(r => r.status === "open"); if (!reqs.length) return;
  const box = el("section", undefined, "panel fin-requests"); box.append(el("h3", `درخواست اقساط از مشاوره (${faDigits(reqs.length)})`));
  box.append(dataTable(["بیمار", "تاریخ", "یادداشت قوتی", ""], reqs.map(r => [person(r.personId), timestamp(r.at), r.note || "—", action("طرح اقساط ساخته شد؛ بستن", () => { r.status = "done"; r.doneAt = new Date().toISOString(); rerenderFin(); if (typeof storeSoon === "function") storeSoon(); }, "text-button")]), ""));
  root.prepend(box); }; }
