"use strict";
// بازبینی موارد ۱۴۰۵/۰۹/۱۷ (بعد از کار Codex): بخش‌هایی که هنوز نبود.
// کارت جزئیات بیمار (مالی ۱۷)، کاربرگ طرف حساب (۱۸)، کاربرگ صرافی به الگوی شیت (۱۹)، مسیر پول هر پرداخت (۳۴)،
// انتخاب چند خدمت با تیک (پذیرش و زیبایی)، راهنمای پنل پیامک (تبلیغات ۳)، توضیح NPS (پشتیبانی ۴).

// ── ۱۷. کارت جزئیات بیمار: کلیک روی ردیف نوبت عمل یا پذیرش‌شده‌ها؛ کلیک روی نام همچنان پرونده را باز می‌کند ─────────────
function patientDetailCard(c) {
  const p = demo.people.find(x => x.id === c.personId) || {}, room = c.room || {}, card = el("article", undefined, "pd-card");
  const s = demo.state.surgeries.filter(x => x.caseId === c.id && x.status !== "cancelled").sort((a, b) => (b.actualDate || b.date).localeCompare(a.actualDate || a.date))[0];
  const r = demo.state.receptions.filter(x => x.caseId === c.id).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
  const fu = demo.state.followups.filter(x => x.caseId === c.id && x.status !== "done").sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  const deposits = (demo.state.surgeryFinance || []).filter(x => x.caseId === c.id).reduce((n, x) => n + (x.sum || 0), 0);
  const rows = [
    ["شماره تماس", [p.phone, p.phone2].filter(Boolean).map(faDigits).join(" · ")], ["شماره پرونده", typeof fileNumber === "function" ? faDigits(fileNumber(c)) : ""],
    ["خدمت و مرحله", [demo.services[c.service], c.stage].filter(Boolean).join(" · ")], ["روش آشنایی", c.source],
    ["عمل", s && [s.type, s.location, jalaliText(s.actualDate || s.date), s.status === "completed" ? "انجام‌شده" : "رزرو"].filter(Boolean).join(" · ")],
    ["بیمه", [room["بیمه پایه"] || room["نوع بیمه"], room["بیمه تکمیلی"]].filter(x => x && x !== "ثبت نشده").join(" + ")],
    ["قیمت توافق", room["قیمت"] ? `${faNumber(room["قیمت"])} ریال` : ""], ["واریزی ثبت‌شده", deposits ? `${faNumber(deposits)} ریال` : ""],
    ["مالی عمل", s ? (s.finance ? "ثبت شده" : "ثبت نشده") : ""], ["پشتیبان", s?.supportOwner || room["پشتیبان"]],
    ["آخرین پذیرش", r && [timestamp(r.at), r.invoice ? `مانده ${faNumber(r.invoice.remaining || 0)}` : ""].filter(Boolean).join(" · ")], ["مرحلهٔ بعد", fu && `${fu.label} · ${jalaliText(fu.dueDate)}`],
  ].filter(([, v]) => v && String(v).trim());
  const dl = el("dl", undefined, "pd-card-grid"); for (const [k, v] of rows) dl.append(el("dt", k), el("dd", String(v)));
  const bar = el("div", undefined, "pd-card-actions"); bar.append(action("پروندهٔ کامل", () => openCase(c.id), "text-button"));
  if (typeof canView !== "function" || canView("patientaccount")) bar.append(action("سوابق مالی", () => { patientOverviewTab = "finance"; openCase(c.id); }, "text-button"));
  card.append(el("h4", p.name || person(c.personId)), dl, bar); return card;
}
document.addEventListener("click", e => {
  const tr = e.target.closest?.("#admitted-root tr[data-case-id], .surg-day-list tr[data-case-id], .room-day-list tr[data-case-id]");
  if (!tr || e.target.closest("button, a, select, input, textarea, label")) return;
  const open = tr.nextElementSibling?.classList.contains("pd-card-row"); tr.parentElement.querySelectorAll(".pd-card-row").forEach(x => x.remove()); tr.parentElement.querySelectorAll("tr[aria-expanded]").forEach(x => x.removeAttribute("aria-expanded"));
  if (open) return;
  const c = demo.state.cases.find(x => x.id === tr.dataset.caseId); if (!c) return;
  const row = el("tr", undefined, "pd-card-row"), td = el("td"); td.colSpan = tr.children.length; td.append(patientDetailCard(c)); row.append(td); tr.after(row); tr.setAttribute("aria-expanded", "true");
});

// ── ۱۸. کاربرگ طرف حساب: هر طرف حساب (حتی بی‌گردش)، با بازهٔ تاریخ و جست‌وجو در شرح، ماندهٔ ابتدای بازه و ماندهٔ جاری ─────────────
function renderPartyLedger(root, s, bar) {
  const type = el("select"), party = el("select"), q = textInput(s.q || "", 60);
  options(type, Object.entries(fin.partyTypes).map(([id, v]) => ({ id, name: v[0] })), s.ptype2 || "company"); q.type = "search"; q.placeholder = "بخشی از شرح سند";
  const picker = searchableFinPicker(party, () => partyChoices(type.value, true), "طرف حساب", s.party || "");
  type.addEventListener("change", () => { s.ptype2 = type.value; s.party = ""; rerenderFin(); }); party.addEventListener("change", () => { s.party = party.value; rerenderFin(); }); q.addEventListener("change", () => { s.q = q.value.trim(); rerenderFin(); });
  bar.append(labelled("نوع طرف حساب", type), labelled("طرف حساب", picker.box), labelled("جست‌وجو در شرح", q));
  if (!s.party) { root.append(el("p", "نوع و نام طرف حساب را انتخاب کنید؛ با تایپ چند حرف فهرست کوتاه می‌شود.", "data-message")); return; }
  const t = `party:${s.party}`, all = fin.journal().filter(j => j.tafsili === t && j.voucher.status !== "void" && vtypeOk(j.voucher, s)).sort((a, b) => a.voucher.date.localeCompare(b.voucher.date) || a.voucher.fixedNo - b.voucher.fixedNo);
  const opening = all.filter(j => s.from && j.voucher.date < s.from).reduce((n, j) => n + (j.debit || 0) - (j.credit || 0), 0), key = finSearchKey(s.q || "");
  const lines = all.filter(j => inRange(j.voucher.date, s) && (!key || finSearchKey(`${j.desc || ""} ${j.voucher.desc || ""}`).includes(key)));
  let run = opening; const rows = lines.map(j => { run += (j.debit || 0) - (j.credit || 0); return { j, run }; });
  const dr = lines.reduce((n, j) => n + (j.debit || 0), 0), cr = lines.reduce((n, j) => n + (j.credit || 0), 0), label = b => b > 0 ? "بدهکار (طلب کلینیک)" : b < 0 ? "بستانکار (بدهی کلینیک)" : "تسویه";
  bar.append(action("خروجی اکسل", () => finDownload(`کاربرگ-${partyName(s.party)}`, [{ name: "کاربرگ", headers: ["تاریخ", "سند", "شرح", "حساب", "بدهکار", "بستانکار", "مانده"], rows: [["", "", "ماندهٔ ابتدای بازه", "", "", "", opening], ...rows.map(({ j, run }) => [sheetDate(j.voucher.date), j.voucher.fixedNo, j.desc || j.voucher.desc, fcAcc(j.moein), j.debit || 0, j.credit || 0, run])] }])));
  frCards(root, [["ماندهٔ ابتدای بازه", frMoney(Math.abs(opening)), label(opening)], ["گردش بدهکار", frMoney(dr), "ریال"], ["گردش بستانکار", frMoney(cr), "ریال"], ["ماندهٔ پایان", frMoney(Math.abs(run)), label(run)]]);
  if (key) root.append(el("p", "با جست‌وجوی شرح، مانده فقط روی ردیف‌های پیداشده جمع می‌شود.", "muted"));
  frTable(root, `کاربرگ ${partyName(s.party)}`, ["تاریخ", "سند", "شرح", "حساب", "بدهکار", "بستانکار", "مانده"], [{ cells: ["", "", "ماندهٔ ابتدای بازه", "", "", "", frMoney(opening)] }, ...rows.map(({ j, run }) => ({ cells: [jalaliText(j.voucher.date), faDigits(j.voucher.fixedNo), j.desc || j.voucher.desc, fcAcc(j.moein), frMoney(j.debit || 0), frMoney(j.credit || 0), frMoney(run)] }))], "");
}

// ── ۱۹. کاربرگ صرافی به الگوی شیت «گزارش واریزی و تبدیل دلار صرافی»؛ فقط صرافی‌هایی که دلار یا سکه خریده‌اند ─────────────
function exchangeLedger(e, s) {
  const ops = fin.data.exOps.filter(o => o.exchangeId === e.id), t = `exchange:${e.id}`, rows = [];
  for (const j of fin.journal().filter(j => j.moein === "010103" && j.tafsili === t && j.voucher.status !== "void")) {
    const k = j.voucher.source?.kind, src = k === "exchange" ? ops.find(o => o.id === j.voucher.source.id) : null;
    const type = src?.kind === "usd" ? "تبدیل دلار" : src?.kind === "coin" ? "خرید سکه" : src?.kind === "deposit" ? "واریزی کلینیک" : /surgery|reception|bill|receipt/.test(k || "") ? "واریزی بیماران" : "واریزی شخصی";
    rows.push({ date: j.voucher.date, type, rial: (j.debit || 0) - (j.credit || 0), usd: src?.kind === "usd" ? src.usdCents / 100 : 0, rate: src?.rate || src?.unitPrice || null, desc: j.desc || j.voucher.desc, no: j.voucher.fixedNo });
  }
  for (const o of ops.filter(o => o.kind === "usd" && (o.received || o.deliveredCents))) rows.push({ date: o.receivedAt || o.date, type: "دریافت دلار", rial: 0, usd: -((o.received ? o.usdCents : o.deliveredCents) / 100), rate: null, desc: "تحویل دلار به کلینیک", no: "" });
  rows.sort((a, b) => a.date.localeCompare(b.date));
  const inR = rows.filter(r => inRange(r.date, s)), sum = (list, type, k = "rial") => list.filter(r => r.type === type).reduce((n, r) => n + Math.abs(r[k]), 0);
  const usdOps = ops.filter(o => o.kind === "usd" && inRange(o.date, s)), bought = usdOps.reduce((n, o) => n + o.usdCents / 100, 0), paid = usdOps.reduce((n, o) => n + o.amount, 0);
  const received = ops.filter(o => o.kind === "usd").reduce((n, o) => n + (o.received ? o.usdCents : o.deliveredCents || 0) / 100, 0), allUsd = ops.filter(o => o.kind === "usd").reduce((n, o) => n + o.usdCents / 100, 0);
  const cashEnd = rows.filter(r => !s.to || r.date <= s.to).reduce((n, r) => n + r.rial, 0);
  return { e, rows: inR, summary: [e.name, usdOps.length, bought, bought ? Math.round(paid / bought) : null, paid, received, allUsd - received, sum(inR, "واریزی بیماران"), sum(inR, "واریزی کلینیک"), sum(inR, "واریزی شخصی"), sum(inR, "واریزی بیماران") + sum(inR, "واریزی کلینیک") + sum(inR, "واریزی شخصی"), usdOps.map(o => o.date).sort().at(-1) || "", cashEnd] };
}
const EX_HEAD = ["صرافی", "تعداد تبدیل دلار", "دلار خریداری‌شده", "میانگین نرخ هر دلار", "جمع پرداختی برای دلار", "دلار دریافت‌شده", "ماندهٔ دلار نزد صراف", "واریزی بیماران", "واریزی کلینیک", "واریزی شخصی", "مجموع واریزی‌ها", "آخرین تاریخ تبدیل", "ماندهٔ نقدی تا پایان بازه"];
function renderExchangeLedger(root, s, bar) {
  const withFx = fin.exchanges.filter(e => fin.data.exOps.some(o => o.exchangeId === e.id && ["usd", "coin"].includes(o.kind)));
  bar.append(selectFilter("ریزگردش صرافی", [["", "همه"], ...withFx.map(e => [e.id, e.name])], s.exch || "", v => { s.exch = v; rerenderFin(); }));
  if (!withFx.length) { root.append(el("p", "هنوز هیچ صرافی خرید دلار یا سکه ندارد؛ کاربرگ فقط برای این صرافی‌ها ساخته می‌شود.", "data-message")); return; }
  const L = withFx.map(e => exchangeLedger(e, s)), usd = n => n == null ? "—" : faDigits(Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 })), money = n => n == null ? "—" : frMoney(n);
  const fmt = r => [r[0], faDigits(r[1]), usd(r[2]), money(r[3]), money(r[4]), usd(r[5]), usd(r[6]), money(r[7]), money(r[8]), money(r[9]), money(r[10]), r[11] ? jalaliText(r[11]) : "—", money(r[12])];
  const detail = L.filter(x => !s.exch || x.e.id === s.exch).flatMap(x => x.rows.map(r => ({ ...r, ex: x.e.name })));
  bar.append(action("خروجی اکسل", () => finDownload("کاربرگ-صرافی", [{ name: "خلاصهٔ صرافی‌ها", headers: EX_HEAD, rows: L.map(x => x.summary.map((v, i) => i === 11 && v ? sheetDate(v) : v)) }, { name: "ریزگردش", headers: ["تاریخ", "صرافی", "نوع", "ریال", "دلار", "نرخ", "شرح", "سند"], rows: detail.map(r => [sheetDate(r.date), r.ex, r.type, r.rial, r.usd, r.rate, r.desc, r.no]) }])));
  root.append(el("p", "مطابق تب «گزارش واریزی و تبدیل دلار صرافی». مبلغ‌ها ریال است (شیت تومان بود). واریزی بیماران = سندهای مالی عمل، پذیرش و دریافت که به حساب صرافی نشسته؛ واریزی کلینیک = واریز از بانک در «صرافی، دلار و سکه».", "muted"));
  frTable(root, "خلاصهٔ هر صرافی", EX_HEAD, L.map(x => ({ cells: fmt(x.summary) })), "");
  frTable(root, `ریزگردش${s.exch ? ` ${fin.exchanges.find(e => e.id === s.exch)?.name}` : ""}`, ["تاریخ", "صرافی", "نوع", "ریال", "دلار", "نرخ", "شرح", "سند"], detail.map(r => ({ cells: [jalaliText(r.date), r.ex, r.type, frMoney(r.rial), r.usd ? usd(r.usd) : "—", r.rate ? frMoney(r.rate) : "—", r.desc || "—", r.no ? faDigits(r.no) : "—"] })), "در این بازه گردشی نیست.");
}
FR_KINDS.push(["partyledger", "کاربرگ طرف حساب", "acc"], ["exledger", "کاربرگ صرافی", "acc"]);
Object.assign(FR_RENDER, { partyledger: renderPartyLedger, exledger: renderExchangeLedger });

// ── ۳۴. مسیر پول: هر پرداخت بیمار به کدام صندوق، بانک، صرافی یا طرف حساب رفت (از خود سند) ─────────────
const MONEY_SOURCE = { reception: "پذیرش", bill: "صندوق", "bill-payment": "صندوق", "surgery-finance": "مالی عمل", "surgery-receipt": "مالی عمل", "surgery-cheque": "چک عمل", receipt: "دریافت", deposit: "ودیعه", "deposit-refund": "عودت ودیعه" };
function moneyTrail(personId) {
  const t = `party:${personId}`, out = [];
  const caseIds = new Set(demo.state.cases.filter(c => c.personId === personId).map(c => c.id));
  const receptionIds = new Set(demo.state.receptions.filter(r => caseIds.has(r.caseId)).map(r => r.id));
  for (const v of fin.data.vouchers) {
    const isReception = v.source?.kind === "reception";
    const belongs = isReception ? receptionIds.has(v.source.id) : v.lines.some(l => l.tafsili === t && l.credit);
    if (v.status === "void" || !belongs) continue;
    for (const l of v.lines) {
      if (!l.debit || l.tafsili === t || /^0[67]|^09|^13/.test(l.moein)) continue;
      out.push({ date: v.date, source: MONEY_SOURCE[v.source?.kind] || v.source?.kind || "سند",
        to: `${fin.tafsiliName(l.tafsili) || fcAcc(l.moein)}${l.tafsili ? ` (${fcAcc(l.moein)})` : ""}`,
        how: l.desc || "", amount: l.debit, no: v.fixedNo });
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
buildPatientFinance = (orig => function (c) {
  const root = orig(c); try {
    const rows = moneyTrail(c.personId), unposted = demo.state.receptions.filter(r => patientCases(c).some(x => x.id === r.caseId) && r.invoice && !r.importedHistorical && (!fin.data.synced[`reception-invoice:${r.id}`] || fin.data.synced[`reception-invoice:${r.id}`]?.error));
    const box = el("section", undefined, "money-trail"); box.append(el("h3", "مسیر پول: هر پرداخت به کجا رفت"));
    box.append(dataTable(["تاریخ", "از کجا", "مقصد پول", "روش", "مبلغ (ریال)", "سند"], rows.map(r => [jalaliText(r.date), r.source, r.to, r.how || "—", faNumber(r.amount), faDigits(r.no)]), "پرداختی از این بیمار در دفتر ثبت نشده است."));
    if (unposted.length) box.append(el("p", `${faDigits(unposted.length)} صورتحساب پذیرش هنوز سند نخورده؛ «ثبت خودکار مالی ناموفق» را در میز کار مالی ببینید.`, "data-message warning"));
    root.prepend(box);
  } catch {} return root;
})(buildPatientFinance);

// ── انتخاب چند خدمت با تیک: فهرست‌های چندانتخابی پذیرش و زیبایی (مقدار همان select می‌ماند) ─────────────
function checkboxMulti(sel) {
  if (sel.dataset.checks) return; sel.dataset.checks = "1"; const box = el("div", undefined, "multi-checks"); box.setAttribute("role", "group"); box.setAttribute("aria-label", sel.getAttribute("aria-label") || sel.closest("label")?.querySelector("span")?.textContent || "انتخاب چندتایی");
  const draw = () => { box.replaceChildren(...[...sel.options].filter(o => o.value).map(o => { const l = el("label", undefined, "bt-check"), i = el("input"); i.type = "checkbox"; i.checked = o.selected; i.addEventListener("change", () => { o.selected = i.checked; sel.dispatchEvent(new Event("change", { bubbles: true })); }); l.append(i, el("span", o.textContent)); return l; }));
    if (!box.children.length) box.append(el("small", "گزینه‌ای برای انتخاب نیست.", "muted")); };
  new MutationObserver(() => queueMicrotask(draw)).observe(sel, { childList: true }); sel.addEventListener("change", draw);
  sel.hidden = true; sel.after(box); draw();
}
const MULTI_SCOPE = "#view-reception, #view-beautycalls, #view-beautyconsult, #view-beautyfile, #view-beautysales";
{ let q = false; const multi = () => { q = false; const v = document.querySelector(".view.active"); if (!v || !v.matches(MULTI_SCOPE)) return; for (const s of v.querySelectorAll("select[multiple]:not([data-checks])")) if (s.options.length <= 60) checkboxMulti(s); };
  document.addEventListener("clinic:view", () => requestAnimationFrame(multi));
  var multiObserver = new MutationObserver(() => { if (!q) { q = true; requestAnimationFrame(multi); } }); }
multiObserver.observe(document.body, { childList: true, subtree: true });
for (const s of document.querySelectorAll(`:is(${MULTI_SCOPE}) select[multiple]`)) checkboxMulti(s);

// ── تبلیغات ۳: راهنمای پنل پیامک ─────────────
renderSms = (orig => function () {
  orig(); const root = byId("sms-root"); if (!root || root.querySelector(".sms-guide")) return;
  const g = el("details", undefined, "panel sms-guide"); let seen = false; try { seen = localStorage.getItem("sms-guide-seen") === "1"; } catch {}
  g.open = !seen; g.addEventListener("toggle", () => { try { if (!g.open) localStorage.setItem("sms-guide-seen", "1"); } catch {} });
  g.append(el("summary", "راهنمای پنل پیامک: کدام برگه برای چه کاری است؟"));
  const ol = el("ol"); for (const [t, d] of [
    ["ارسال", "پیام دستی: «یک بیمار» برای یک نفر، «کمپین» برای یک گروه (مثلاً همهٔ بیماران زیبایی). قالب را انتخاب کنید، پیش‌نمایش را ببینید و «در صف ارسال» بزنید."],
    ["اتوماسیون مسیر بیمار", "پیام‌هایی که پنل خودش می‌فرستد (یادآوری نوبت، پیگیری بعد عمل، نظرسنجی). فقط روشن یا خاموش کنید؛ لازم نیست هر روز کاری انجام دهید."],
    ["صف و گزارش ارسال", "هر پیام کجاست: در صف، ارسال‌شده، تحویل‌شده یا خطا. اگر بیماری می‌گوید پیام نگرفته، اینجا را ببینید."],
    ["قالب‌ها", "متن آمادهٔ پیام‌ها؛ {نام} خودکار با نام بیمار پر می‌شود."], ["خطوط و قواعد", "شمارهٔ فرستنده، ساعت مجاز ارسال (۹ تا ۲۱) و سقف پیام تبلیغاتی هفتگی؛ معمولاً تغییر نمی‌کند."],
    ["دریافتی و انصراف", "پاسخ بیماران و کسانی که «لغو» فرستاده‌اند؛ به این افراد پیام تبلیغاتی نمی‌رود."]]) { const li = el("li"); li.append(el("strong", `${t}: `), d); ol.append(li); }
  g.append(ol, el("p", "کار روزانهٔ دیجیتال مارکتینگ معمولاً فقط «ارسال، بعد کمپین» است. اعتبار پنل و وضعیت درگاه در کارت‌های بالای صفحه است؛ اگر درگاه وصل نباشد پیام در صف می‌ماند.", "muted"));
  const old = root.querySelector(":scope > .data-message"); if (old) old.replaceWith(g); else root.prepend(g);
})(renderSms);
