"use strict";
// مالی: «مرور حساب‌ها» بر اساس درخت کدینگ (گروه ← کل ← معین ← تفصیلی) و «مرور اسناد» به تفکیک شمارهٔ سند با جمع بدهکار و بستانکار؛
// «تحلیل ماهانهٔ عمل» (بیمارستان، نوع عمل، تجهیزات، مبلغ کل و اینکه هر مبلغ به کجا پرداخت شده). هر سه خروجی اکسل دارند. مبلغ‌ها ریال.
const KOL_NAMES = { "0101": "موجودی نقد و سرمایه‌گذاری کوتاه‌مدت", "0102": "موجودی نزد بانک‌ها", "0103": "حساب‌های دریافتنی", "0104": "اسناد دریافتنی", "0105": "موجودی کالا", "0107": "پیش‌پرداخت‌ها",
  "0401": "حساب‌ها و اسناد پرداختنی", "0501": "سرمایه و برداشت شرکا", "0601": "هزینه‌های عمومی، اداری و عملیاتی", "0701": "درآمدهای عملیاتی و سایر درآمدها", "0901": "فروش", "1201": "برگشت از فروش", "1301": "بهای تمام‌شدهٔ کالای فروش‌رفته", "1701": "سایر هزینه‌ها" };
const kolName = code => KOL_NAMES[code] || `کل ${faDigits(code)}`;
function finDownload(name, sheets) { const blob = makeExcelWorkbook(sheets), a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${name}.xlsx`; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
const fnum = n => n === null || n === undefined || n === "" ? "ثبت نشده" : Number(n).toLocaleString("fa-IR");
// فیلتر نوع سند (درخواست مالی ۱۴۰۵/۰۹/۲۱): موقت، قطعی یا همه؛ عنوان جمع همیشه می‌گوید شامل کدام است.
const VTYPES = [["all", "همهٔ اسناد"], ["final", "فقط قطعی"], ["temp", "فقط موقت"]];
const vtypeOk = (v, s) => !s.vtype || s.vtype === "all" || (v.type === "temp" ? "temp" : "final") === s.vtype;
const vtypeLabel = s => VTYPES.find(x => x[0] === (s.vtype || "all"))[1];
const tName = t => { try { return fin.tafsiliName(t) || t; } catch { return t; } };

// ── مرور حساب‌ها و اسناد ──────────────────────────────────────
function trialRows(s) {
  // گردش در بازه، مانده تا پایان بازه؛ هر سطح جمع سطح زیرش است.
  const acc = new Map(), add = (key, meta, dr, cr, bdr, bcr) => { const x = acc.get(key) || { ...meta, dr: 0, cr: 0, bal: 0 }; x.dr += dr; x.cr += cr; x.bal += bdr - bcr; acc.set(key, x); };
  for (const j of fin.journal()) { if (!vtypeOk(j.voucher, s)) continue; const d = j.voucher.date, inR = inRange(d, s), upTo = !s.to || d <= s.to; if (!inR && !upTo) continue;
    const dr = inR ? j.debit || 0 : 0, cr = inR ? j.credit || 0 : 0, bd = upTo ? j.debit || 0 : 0, bc = upTo ? j.credit || 0 : 0, m = j.moein, a = fin.accounts.find(x => x.code === m);
    add(`1|${m.slice(0, 2)}`, { level: 1, code: m.slice(0, 2), name: fin.groups.find(g => g[0] === m.slice(0, 2))?.[1] || m.slice(0, 2) }, dr, cr, bd, bc);
    add(`2|${m.slice(0, 4)}`, { level: 2, code: m.slice(0, 4), name: kolName(m.slice(0, 4)) }, dr, cr, bd, bc);
    add(`3|${m}`, { level: 3, code: m, name: a?.name || m }, dr, cr, bd, bc);
    add(`4|${m}|${j.tafsili || ""}`, { level: 4, code: m, detail:j.tafsili || "", name: j.tafsili ? tName(j.tafsili) : "بدون تفصیلی" }, dr, cr, bd, bc); }
  const level = Number(s.level || 3);
  return [...acc.entries()].filter(([, x]) => x.level <= level).sort(([a], [b]) => { const ka = a.split("|"), kb = b.split("|"); const pa = ka[1] + (ka[0] === "4" ? `~${ka[2]}` : ""), pb = kb[1] + (kb[0] === "4" ? `~${kb[2]}` : ""); return pa.localeCompare(pb) || Number(ka[0]) - Number(kb[0]); }).map(([, x]) => x);
}
function reviewTerms(x) { return finSearchKey([x.code,x.detail,x.name,kolName(x.code.slice(0,4)),fin.accounts.find(a=>a.code===x.code)?.name].filter(Boolean).join(" ")); }
function renderFinReview(root) {
  const s = finS("fin-review", { tab: "trial", level: "3", preset: "all", from: "", to: "", q: "", open: null });
  const tabs = el("div", undefined, "bt-tab-row"); for (const [k, t] of [["trial", "مرور حساب‌ها (تراز)"], ["docs", "مرور اسناد"]]) { const b = action(t, () => { s.tab = k; rerenderFin(); }, "bt-tab"); b.setAttribute("aria-selected", String(s.tab === k)); tabs.append(b); } root.append(tabs);
  const bar = el("div", undefined, "panel list-filters"); bar.append(dateRangeControl(s, rerenderFin, "تاریخ سند"), selectFilter("نوع سند", VTYPES, s.vtype || "all", v => { s.vtype = v; rerenderFin(); })); root.append(bar);
  root.append(el("p", `جمع‌ها شامل: ${vtypeLabel(s)}${(s.vtype || "all") === "all" ? " (قطعی و موقت؛ سند موقت مثل تنخواه تأییدنشده)" : ""}.`, "muted"));
  if (s.tab === "trial") {
    bar.append(selectFilter("سطح", [["1", "گروه"], ["2", "کل"], ["3", "معین"], ["4", "تفصیلی"]], s.level, v => { s.level = v; rerenderFin(); }));
    const q = textInput(s.trialQuery || "", 75); q.type = "search"; q.placeholder = "کد یا نام حساب";
    q.addEventListener("change",()=>{ s.trialQuery=q.value;s.drill=null;rerenderFin(); }); bar.append(labelled("جست‌وجو",q));
    const all = trialRows(s), keyQuery = finSearchKey(s.trialQuery), rows = all.filter(x=>!keyQuery || reviewTerms(x).includes(keyQuery)), head = ["کد", "شرح حساب", "گردش بدهکار", "گردش بستانکار", "ماندهٔ بدهکار", "ماندهٔ بستانکار"];
    const data = rows.map(x => [x.level === 4 ? "" : faDigits(x.code), x.name, x.dr, x.cr, x.bal > 0 ? x.bal : 0, x.bal < 0 ? -x.bal : 0]);
    const top = all.filter(x => x.level === 1), tot = top.reduce((t, x) => [t[0] + x.dr, t[1] + x.cr, t[2] + (x.bal > 0 ? x.bal : 0), t[3] + (x.bal < 0 ? -x.bal : 0)], [0, 0, 0, 0]);
    bar.append(action("خروجی اکسل مرور حساب‌ها", () => finDownload("مرور-حساب‌ها", [{ name: "مرور حساب‌ها", headers: ["سطح", ...head], rows: rows.map((x, i) => [["", "گروه", "کل", "معین", "تفصیلی"][x.level], x.level === 4 ? "" : x.code, x.name, ...data[i].slice(2)]) }])));
    const wrap = el("div", undefined, "panel list-table trial-table"), t = el("table", undefined, "bt-table"), th = el("thead"), hr = el("tr"), tb = el("tbody"); for (const h of head) hr.append(el("th", h)); th.append(hr); t.append(th, tb); wrap.append(t);
    // کلیک روی هر ردیف: ریز گردش همان حساب (و تفصیلی) در بازه، با شمارهٔ سند؛ کلیک روی شمارهٔ سند = خود سند در «مرور اسناد».
    rows.forEach((x, i) => { const tr = el("tr", undefined, `lvl-${x.level} trial-row`); data[i].forEach((v, k) => tr.append(el("td", k < 2 ? v : fnum(v)))); tr.tabIndex = 0; tr.title = "برای دیدن ریز گردش کلیک کنید";
      const key = `${x.level}|${x.code}|${x.detail || ""}`; tr.addEventListener("click", () => { s.drill = s.drill === key ? null : key; rerenderFin(); }); tr.addEventListener("keydown", e => { if (e.key === "Enter") tr.click(); }); tb.append(tr);
      if (s.drill === key) {
        const scope = fin.journal().filter(j => x.level === 4 ? j.moein === x.code && (j.tafsili || "") === x.detail : j.moein.startsWith(x.code));
        const lines = scope.filter(j => inRange(j.voucher.date, s)).sort((a2, b2) => a2.voucher.date.localeCompare(b2.voucher.date) || a2.voucher.fixedNo - b2.voucher.fixedNo);
        let bal = s.from ? scope.filter(j=>j.voucher.date<s.from).reduce((n,j)=>n+j.debit-j.credit,0) : 0;
        const opening = bal; const r2 = el("tr", undefined, "voucher-lines"), td = el("td"); td.colSpan = 6; const tbl = dataTable(["تاریخ", "شمارهٔ سند", "شرح", "تفصیلی", "بدهکار", "بستانکار", "مانده"], lines.map(j => { bal += (j.debit || 0) - (j.credit || 0); const no = action(faDigits(j.voucher.fixedNo), () => { s.tab = "docs"; s.q = String(j.voucher.fixedNo); s.open = j.voucher.id; rerenderFin(); }, "text-button"); return [jalaliText(j.voucher.date), no, j.desc || j.voucher.desc || "—", j.tafsili ? tName(j.tafsili) : "—", fnum(j.debit), fnum(j.credit), `${fnum(Math.abs(bal))} ${bal >= 0 ? "بد" : "بس"}`]; }), "گردشی در این بازه نیست.");
        td.append(el("strong", `ریز گردش: ${x.name} · ماندهٔ اول بازه: ${fnum(opening)} ریال`), tbl); r2.append(td); tb.append(r2); } });
    if (!rows.length) { const tr = el("tr"), td = el("td", "در این بازه سندی نیست.", "bt-empty"); td.colSpan = 6; tr.append(td); tb.append(tr); }
    else { const tr = el("tr", undefined, "trial-total"); tr.append(el("td", ""), el("td", keyQuery ? "جمع دفتر (همهٔ حساب‌ها)" : "جمع کل"), ...tot.map(v => el("td", fnum(v)))); tb.append(tr);
      root.append(el("p", tot[0] === tot[1] && tot[2] === tot[3] ? "تراز است: جمع گردش و جمع مانده‌های بدهکار و بستانکار برابرند." : "تراز نیست؛ اسناد موقت یا ناقص را بررسی کنید.", `data-message${tot[0] === tot[1] && tot[2] === tot[3] ? "" : " warning"}`)); }
    root.append(wrap);
    return;
  }
  // مرور اسناد
  const q = textInput(s.q, 20); q.placeholder = "شمارهٔ سند یا شرح"; q.setAttribute("aria-label", "جست‌وجوی سند"); q.addEventListener("change", () => { s.q = q.value; rerenderFin(); }); bar.append(labelled("جست‌وجو", q));
  const t0 = normalizeDigits(s.q).trim(), list = fin.data.vouchers.filter(v => inRange(v.date, s) && vtypeOk(v, s) && (!t0 || String(v.fixedNo) === t0 || String(v.refNo || "") === t0 || String(v.desc || "").includes(t0))).sort((a, b) => (b.fixedNo || 0) - (a.fixedNo || 0));
  const sum = v => v.lines.reduce((t, l) => [t[0] + (l.debit || 0), t[1] + (l.credit || 0)], [0, 0]);
  bar.append(action("خروجی اکسل مرور اسناد", () => finDownload("مرور-اسناد", [
    { name: "فهرست اسناد", headers: ["شمارهٔ سند", "تاریخ", "وضعیت", "شرح", "جمع بدهکار", "جمع بستانکار"], rows: list.map(v => { const [dr, cr] = sum(v); return [v.fixedNo, sheetDate(v.date), v.status === "void" ? "باطل" : v.type === "temp" ? "موقت" : "دائم", v.desc || "", dr, cr]; }) },
    { name: "اقلام اسناد", headers: ["شمارهٔ سند", "تاریخ", "ردیف", "کد معین", "حساب", "تفصیلی", "بدهکار", "بستانکار", "شرح"], rows: list.flatMap(v => v.lines.map((l, i) => [v.fixedNo, sheetDate(v.date), i + 1, l.moein, fin.accounts.find(a => a.code === l.moein)?.name || "", l.tafsili ? tName(l.tafsili) : "", l.debit || 0, l.credit || 0, l.desc || v.desc || ""])) }])));
  const wrap = el("div", undefined, "panel list-table"), t = el("table", undefined, "bt-table"), th = el("thead"), hr = el("tr"), tb = el("tbody"); for (const h of ["شمارهٔ سند", "تاریخ", "وضعیت", "شرح", "جمع بدهکار", "جمع بستانکار", "تراز"]) hr.append(el("th", h)); th.append(hr); t.append(th, tb); wrap.append(t);
  for (const v of list.slice(0, 500)) { const [dr, cr] = sum(v), tr = el("tr", undefined, v.status === "void" ? "task-done" : ""), name = el("td"); name.append(action(faDigits(v.fixedNo), () => { s.open = s.open === v.id ? null : v.id; rerenderFin(); }, "row-open"));
    tr.append(name, el("td", jalaliText(v.date)), el("td", v.status === "void" ? "باطل" : v.type === "temp" ? "موقت" : "دائم"), el("td", v.desc || "—"), el("td", fnum(dr)), el("td", fnum(cr)), el("td", dr === cr ? "تراز" : "ناتراز", dr === cr ? "" : "late")); tb.append(tr);
    if (s.open === v.id) { const r2 = el("tr", undefined, "voucher-lines"), td = el("td"); td.colSpan = 7; td.append(dataTable(["ردیف", "کد معین", "حساب", "تفصیلی", "بدهکار", "بستانکار"], v.lines.map((l, i) => [faDigits(i + 1), faDigits(l.moein), fin.accounts.find(a => a.code === l.moein)?.name || "—", l.tafsili ? tName(l.tafsili) : "—", fnum(l.debit), fnum(l.credit)]), "")); r2.append(td); tb.append(r2); } }
  if (!list.length) { const tr = el("tr"), td = el("td", "سندی با این فیلتر نیست.", "bt-empty"); td.colSpan = 7; tr.append(td); tb.append(tr); }
  root.append(wrap);
}

// ── گزارش چک (اسناد دریافتنی و پرداختنی) ───────────────────────────
// بازهٔ تاریخ بر پایهٔ سررسید چک است؛ جمع هر وضعیت و فهرست کامل با شمارهٔ چک، سررسید، مبلغ و منبع ثبت. خروجی اکسل دارد.
const CHEQUE_ORIGIN = { receipt: "دریافت و پرداخت", surgery: "مالی عمل", import: "ورود از فایل" };
function renderChequeReport(root, s) {
  const bar = el("div", undefined, "panel list-filters");
  bar.append(action("بازگشت به فهرست چک‌ها", () => { s.report = false; rerenderFin(); }, "text-button"), dateRangeControl(s, rerenderFin, "سررسید چک"),
    selectFilter("جهت", [["all", "همه"], ["in", "دریافتی"], ["out", "پرداختی"]], s.rdir || "all", v => { s.rdir = v; rerenderFin(); }),
    selectFilter("وضعیت", [["all", "همه (جز برگ خام)"], ...Object.entries(fin.chequeStatus).filter(([k]) => k !== "blank")], s.rstatus || "all", v => { s.rstatus = v; rerenderFin(); }),
    selectFilter("منبع ثبت", [["all", "همه"], ...Object.entries(CHEQUE_ORIGIN)], s.rorigin || "all", v => { s.rorigin = v; rerenderFin(); }));
  const list = fin.data.cheques.filter(c => c.status !== "blank" && c.dueDate && inRange(c.dueDate, s) && (!s.rdir || s.rdir === "all" || c.direction === s.rdir)
    && (!s.rstatus || s.rstatus === "all" || c.status === s.rstatus) && (!s.rorigin || s.rorigin === "all" || (c.origin || "") === s.rorigin)).sort((a, b) => a.dueDate.localeCompare(b.dueDate) || String(a.no).localeCompare(String(b.no)));
  const rows = list.map(c => [c.no, c.sayadi || "", c.direction === "in" ? "دریافتی" : "پرداختی", c.bank, c.partyId ? partyName(c.partyId) : "", c.amount, c.dueDate, fin.chequeStatus[c.status], CHEQUE_ORIGIN[c.origin] || "—", c.history?.[0]?.at ? String(c.history[0].at).slice(0, 10) : ""]);
  bar.append(action("خروجی اکسل گزارش چک", () => finDownload("گزارش-چک", [
    { name: "چک‌ها", headers: ["شمارهٔ چک", "صیادی", "جهت", "بانک", "طرف حساب", "مبلغ (ریال)", "سررسید", "وضعیت", "منبع ثبت", "تاریخ ثبت"], rows: rows.map(r => { const x = r.slice(); x[6] = sheetDate(x[6]); x[9] = x[9] ? sheetDate(x[9]) : ""; return x; }) }])));
  root.append(bar);
  // جمع هر وضعیت: تعداد و مبلغ
  const by = new Map(); for (const c of list) { const k = `${c.direction}|${c.status}`, g = by.get(k) || { dir: c.direction, st: c.status, n: 0, sum: 0 }; g.n++; g.sum += c.amount; by.set(k, g); }
  root.append(el("h3", "جمع به تفکیک جهت و وضعیت"), dataTable(["جهت", "وضعیت", "تعداد", "جمع مبلغ"], [...by.values()].sort((a, b) => a.dir.localeCompare(b.dir)).map(g => [g.dir === "in" ? "دریافتی" : "پرداختی", fin.chequeStatus[g.st], faDigits(g.n), fnum(g.sum)]), "چکی در این بازه نیست."));
  const wrap = el("div", undefined, "panel list-table"), t = el("table", undefined, "bt-table"), th = el("thead"), hr = el("tr"), tb = el("tbody");
  for (const h of ["شمارهٔ چک", "جهت", "بانک", "طرف حساب", "مبلغ", "سررسید", "وضعیت", "منبع ثبت"]) { const c = el("th", h); c.scope = "col"; hr.append(c); } th.append(hr); t.append(th, tb); wrap.append(t); root.append(wrap);
  for (const r of rows.slice(0, 500)) { const tr = el("tr"); for (const v of [faDigits(r[0]), r[2], r[3], r[4] || "—", fnum(r[5]), jalaliText(r[6]), r[7], r[8]]) tr.append(el("td", v)); tb.append(tr); }
  if (!rows.length) { const tr = el("tr"), td = el("td", "چکی با این فیلتر نیست؛ بازهٔ سررسید را بازتر کنید.", "bt-empty"); td.colSpan = 8; tr.append(td); tb.append(tr); }
  else root.append(el("p", `جمع ${faDigits(rows.length)} چک: ${fnum(list.filter(c => c.status !== "void").reduce((n, c) => n + c.amount, 0))} ریال (بدون چک باطل)${rows.length > 500 ? " · ۵۰۰ ردیف اول نمایش داده شد؛ بقیه در اکسل" : ""}`, "muted"));
}

// ── تحلیل ماهانهٔ عمل ─────────────────────────────────────────
// واریزی‌های شیت «ثبت واریزی» (F2): وقتی مالی عمل در پنل ثبت نشده، جایگزین می‌شود و منبعش کنار عدد می‌آید.
const surgeryFinanceOf = caseId => (demo.state.surgeryFinance || []).find(f => f.caseId === caseId) || null;
function impPaidTo(imp) { return imp.payments.filter(p => p.amount !== null).map(p => [accountText(p.account) || "ثبت نشده", p.amount, p.kind]); }
function impTotals(imp) { const by = k => imp.payments.filter(p => p.kind === k).reduce((n, p) => n + (p.amount || 0), 0); return { equipTotal: by("تجهیزات"), roomTotal: by("اتاق عمل"), otherTotal: by("سایر"), cheques: imp.chequeTotal || 0 }; }
// بیمارانی که فقط واریزی دارند (رکورد عمل در پنل نیست): با تاریخ اولین واریزی؛ تاریخ عمل نامعلوم است و همین در وضعیت گفته می‌شود.
function depositOnlyRows(month) {
  const withOp = new Set(demo.state.surgeries.map(x => x.caseId));
  return (demo.state.surgeryFinance || []).filter(imp => !withOp.has(imp.caseId)).map(imp => { const c = demo.state.cases.find(k => k.id === imp.caseId) || { personId: imp.personId }, dates = imp.payments.map(p => p.date).filter(Boolean).sort(), date = dates[0] || "";
    return { x: { caseId: c.id }, c, date, hospital: imp.hospital || "ثبت نشده", insurance: "ثبت نشده", type: imp.type || "ثبت نشده", status: "از شیت واریزی", equip: "", price: null, paidTo: impPaidTo(imp), f: null, tax: 0, bank: 0, company: 0, finSource: "شیت ثبت واریزی", ...impTotals(imp) };
  }).filter(r => r.date && sheetDate(r.date).startsWith(month));
}
function surgeryMonthRows(month) {
  return demo.state.surgeries.filter(x => x.status !== "cancelled" && sheetDate(x.actualDate || x.date).startsWith(month)).map(x => { const c = demo.state.cases.find(k => k.id === x.caseId) || {}, f = x.finance, imp = !f && surgeryFinanceOf(c.id), room = c.room || {};
    const equip = (x.doctorRecord?.items || []).map(i => `${i.name}${i.qty ? ` ×${i.qty}` : ""}`).join("، ") || x.doctorRecord?.equipment || "";
    const paidTo = imp ? impPaidTo(imp) : f ? [...f.equipmentPayments.map(r => [accountText(r.account) || r.counterparty || "ثبت نشده", r.amount, "تجهیزات"]), ...f.roomPayments.map(r => [r.counterparty || r.settlement || "ثبت نشده", r.amount, "اتاق عمل"])] : [];
    return { x, c, date: x.actualDate || x.date, hospital: x.location || room["بیمارستان"] || "ثبت نشده", insurance: [room["بیمه پایه"] || room["نوع بیمه"], room["بیمه تکمیلی"]].filter(x => x && x !== "ثبت نشده").join(" + ") || "ثبت نشده", type: x.type || room["نوع عمل"] || "ثبت نشده", status: x.status === "completed" ? "انجام‌شده" : "رزرو", price: Number(String(room["قیمت"] || "").replace(/\D/g, "")) || null, equip, f, paidTo,
      equipTotal: f?.totals?.equipment || 0, roomTotal: f?.totals?.room || 0, tax: f?.totals?.tax || 0, cheques: f?.totals?.cheques || 0, bank: f?.totals?.bank || 0, company: f?.companyShare || 0, finSource: f ? "ثبت پنل" : imp ? "شیت ثبت واریزی" : "", ...(imp ? impTotals(imp) : {}) };
  }).concat(depositOnlyRows(month)).sort((a, b) => a.date.localeCompare(b.date));
}
function renderFinSurgeryMonth(root) {
  const s = finS("fin-surgerymonth", { month: sheetDate(todayISO).slice(0, 7) });
  const months = [...new Set([sheetDate(todayISO).slice(0, 7), ...demo.state.surgeries.map(x => sheetDate(x.actualDate || x.date).slice(0, 7)), ...(demo.state.surgeryFinance || []).flatMap(f => f.payments.map(p => p.date && sheetDate(p.date).slice(0, 7)))])].filter(Boolean).sort().reverse();
  const bar = el("div", undefined, "panel list-filters"); bar.append(selectFilter("ماه", months.map(m => [m, `${JALALI_MONTHS[Number(m.slice(5, 7)) - 1]} ${faDigits(m.slice(0, 4))}`]), s.month, v => { s.month = v; rerenderFin(); })); root.append(bar);
  const rows = surgeryMonthRows(s.month), sumOf = (list, k) => list.reduce((n, r) => n + (r[k] || 0), 0);
  const head = ["تاریخ", "بیمار", "بیمارستان", "نوع بیمه", "نوع عمل", "وضعیت", "تجهیزات مصرفی", "مبلغ کل عمل", "پرداخت تجهیزات", "پرداخت اتاق عمل", "مالیات", "منبع مالی", "سهم شرکت", "پرداخت به کجا"];
  const line = r => [jalaliText(r.date), person(r.c.personId), r.hospital, r.insurance, r.type, r.status, r.equip || "—", r.price, r.equipTotal, r.roomTotal, r.tax, r.finSource || "ثبت نشده", r.company, r.paidTo.map(([w, a, k]) => `${k}: ${w} ${Number(a).toLocaleString("fa-IR")}`).join("؛ ") || (r.f ? "—" : "مالی عمل ثبت نشده")];
  // خلاصه به تفکیک بیمارستان و نوع عمل
  const groups = new Map(); for (const r of rows) { const k = `${r.hospital}|${r.type}`, g = groups.get(k) || { hospital: r.hospital, type: r.type, n: 0, price: 0, equip: 0, room: 0 }; g.n++; g.price += r.price; g.equip += r.equipTotal; g.room += r.roomTotal; groups.set(k, g); }
  const pay = new Map(); for (const r of rows) for (const [w, a, k] of r.paidTo) { const key = `${w}|${k}`, p = pay.get(key) || { to: w, kind: k, n: 0, amount: 0 }; p.n++; p.amount += a; pay.set(key, p); }
  const g1 = [...groups.values()].sort((a, b) => a.hospital.localeCompare(b.hospital) || b.n - a.n), p1 = [...pay.values()].sort((a, b) => b.amount - a.amount);
  bar.append(action("خروجی اکسل تحلیل عمل", () => finDownload(`تحلیل-عمل-${s.month.replace("/", "-")}`, [
    { name: "عمل‌های ماه", headers: head, rows: rows.map(r => { const l = line(r); l[0] = sheetDate(r.date); return l; }) },
    { name: "بیمارستان و نوع عمل", headers: ["بیمارستان", "نوع عمل", "تعداد", "مبلغ کل", "تجهیزات", "اتاق عمل"], rows: g1.map(g => [g.hospital, g.type, g.n, g.price, g.equip, g.room]) },
    { name: "پرداخت‌ها به کجا", headers: ["دریافت‌کننده", "بابت", "تعداد", "مبلغ"], rows: p1.map(p => [p.to, p.kind, p.n, p.amount]) }])));
  const cards = el("div", undefined, "ov-cards fin-sm-cards"); for (const [t, v, sub] of [["عمل‌های ماه", faDigits(rows.length), `${faDigits(rows.filter(r => r.status === "انجام‌شده").length)} انجام‌شده`], ["مبلغ کل عمل‌ها", fnum(sumOf(rows, "price")), "ریال، از قیمت هماهنگی عمل"], ["پرداخت تجهیزات", fnum(sumOf(rows, "equipTotal")), "ریال"], ["پرداخت اتاق عمل", fnum(sumOf(rows, "roomTotal")), "ریال"]]) { const c = el("article", undefined, "summary-card"); c.append(el("span", t, "card-label"), el("strong", v), el("small", sub, "card-foot")); cards.append(c); } root.append(cards);
  root.append(el("h3", "به تفکیک بیمارستان و نوع عمل"), dataTable(["بیمارستان", "نوع عمل", "تعداد", "مبلغ کل", "تجهیزات", "اتاق عمل"], g1.map(g => [g.hospital, g.type, faDigits(g.n), fnum(g.price), fnum(g.equip), fnum(g.room)]), "عملی در این ماه نیست."));
  root.append(el("h3", "مبلغ‌ها به کجا پرداخت شده"), dataTable(["دریافت‌کننده", "بابت", "تعداد", "مبلغ"], p1.map(p => [p.to, p.kind, faDigits(p.n), fnum(p.amount)]), "پرداختی در مالی عمل‌های این ماه ثبت نشده."));
  root.append(el("h3", "عمل‌های ماه"), dataTable(head, rows.map(r => { const l = line(r); for (const k of [7, 8, 9, 10, 12]) l[k] = fnum(l[k]); return l; }), "عملی در این ماه نیست."));
}
Object.assign(finRenderers, { "fin-review": renderFinReview, "fin-surgerymonth": renderFinSurgeryMonth });
internalRenderers["fin-review"] = internalRenderers["fin-surgerymonth"] = rerenderFin;
