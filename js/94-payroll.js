"use strict";
// حقوق در پنل (F6، مورد ۲۲؛ تصمیم مدیر ۱۴۰۵/۰۹/۱۴): اطلاعات شیت حقوق یک‌بار به «قاعدهٔ حقوق هر نفر» منتقل می‌شود،
// هر ماه اجزای قابل‌محاسبه از دادهٔ خود پنل پر می‌شود، بقیه دستی، و برای هر نفر جدا سند می‌خورد (postPayroll / payPayroll).
// فقط مدیر و واحد مالی؛ داده در دفتر مالی پنل است و به گزارش‌های عمومی نمی‌رود.

const PY_PARTS = [
  ["base", "حقوق پایه", "ثابت (قاعده)"], ["hours", "ساعت کاری", "ساعت × نرخ عادی"], ["overtime", "اضافه‌کاری", "ساعت اضافه × نرخ اضافه‌کاری"], ["cc", "پورسانت کال‌سنتر", "عمل‌های لیدهای همین نفر: پلکانی بعد از آستانه؛ عمل درمانی با نرخ ثابت"],
  ["powder", "پودر", "تعداد فروش پودر × نرخ؛ درصد برای قراردادهای درصدی"], ["surgeryRef", "ارجاع جراحی", "دستی"], ["beautyRef", "ارجاع زیبایی", "دستی"], ["perCase", "پرکیس", "حضور در عمل و پذیرش زیبایی × نرخ جداگانه"],
  ["beauty", "پورسانت زیبایی", "فروش زیبایی همین فروشنده × درصد"], ["partner", "۱۲٪ واریزی شرکا", "دستی"], ["other", "سایر / پاداش", "دستی"],
  ["kpi", "سهم عملکرد", "از کارتابل پرسنل: سقف سهم عملکرد × ضریب امتیاز کارنامهٔ ماه"],
];
const PY_DED = [["shortage", "کسری"], ["loan", "قسط وام"], ["beautyDebt", "بدهی خدمات زیبایی"]];
const PY_RATES = [["base", "حقوق پایه (ریال)"], ["hourRate", "نرخ ساعت عادی"], ["overtimeRate", "نرخ ساعت اضافه‌کاری"], ["ccRate", "نرخ هر عمل کال‌سنتر"], ["ccThreshold", "آستانهٔ پلکانی کال‌سنتر (تعداد عمل)"], ["ccTherapyRate", "نرخ هر عمل درمانی کال‌سنتر"], ["powderPct", "درصد پودر"], ["powderOwnRate", "پورسانت هر پودر خودش (ریال)"], ["powderOtherRate", "پورسانت هر پودر دیگران (ریال)"], ["perCase", "نرخ پرکیس عمل"], ["receptionPerCase", "نرخ پرکیس پذیرش زیبایی"], ["beautyPct", "درصد زیبایی"]];
const pyNorm = t => String(t || "").replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/^(خانم|آقای|آقا|دکتر)\s+/, "").replace(/[\s‌]+/g, " ").trim();
const pyHit = (a, b) => { const x = pyNorm(a), y = pyNorm(b); return x.length >= 3 && y.length >= 3 && (x.includes(y) || y.includes(x)); };
const pyMonthOf = iso => (sheetDate(String(iso || "").slice(0, 10)) || "").slice(0, 7);
const pyNum = v => frNum(String(v ?? "").replace(/[^\d۰-۹.]/g, "")) || 0;
const pyExcluded = name => /^چابک(?:\s|$)/.test(pyNorm(name));
const pyPeople = () => { const cfg = fin.data.payrollConfig || {}; const ids = new Set([...staff.map(s => s.id), ...Object.keys(cfg)]); return [...ids].map(id => ({ id, name: cfg[id]?.name || staffName(id), unit: staff.find(s => s.id === id)?.unit || cfg[id]?.unit || "", cfg: cfg[id] || {} })).filter(p => p.cfg.active && !pyExcluded(p.name)); };

// پلکان کال‌سنتر مثل شیت: «۱۹-۲۲:نرخ؛ ۲۳-۲۷:نرخ؛ ۳۸+:نرخ». هر عمل چاقیِ بعد از آستانه با نرخ پلهٔ خودش؛
// عمل درمانی (فتق، کیسه صفرا، …) جدا با نرخ ثابت. بدون پلکان همان «نرخ هر عمل» برای همه.
function pyTiers(text) {
  return String(text || "").split(/[؛;\n]+/).map(x => normalizeDigits(x).replace(/[,٬\s]/g, "")).filter(Boolean).map(x => {
    const m = x.match(/^(\d+)(?:-(\d+)|(\+))?:(\d+)$/); if (!m) throw Error(`پلهٔ «${x}» معتبر نیست؛ مثل ۱۹-۲۲:۵۰۰۰۰۰۰ یا ۳۸+:۹۰۰۰۰۰۰ بنویسید.`);
    return { from: +m[1], to: m[3] ? Infinity : +(m[2] || m[1]), rate: +m[4] }; });
}
function pyCallCenter(c, obesity, therapy) {
  const tiers = pyTiers(c.ccTiers), th = pyNum(c.ccThreshold);
  const main = tiers.length ? Array.from({ length: obesity }, (_, i) => i + 1).filter(k => k > th).reduce((n, k) => n + (tiers.find(t => k >= t.from && k <= t.to)?.rate || 0), 0) : (obesity + (pyNum(c.ccTherapyRate) ? 0 : therapy)) * pyNum(c.ccRate);
  return main + therapy * pyNum(c.ccTherapyRate);
}
function pyDoctorName(name) { return pyNorm(String(name || "").replace(/^\s*دکتر\s+/, "")); }
function pyReceptionRate(doctor) {
  const match = pyPeople().filter(p => pyDoctorName(doctor) && pyDoctorName(p.name) === pyDoctorName(doctor));
  return match.length === 1 ? pyNum(match[0].cfg.receptionPerCase) : 0;
}

// اجزای خودکار ماه برای یک نفر؛ تعداد کنار مبلغ می‌آید تا قابل رسیدگی باشد.
function pyAuto(p, month) {
  const ops = demo.state.surgeries.filter(s => s.status === "completed" && pyMonthOf(s.actualDate || s.date) === month), c = p.cfg;
  const attended = ops.filter(s => (s.doctorRecord?.members || []).some(m => pyHit(m, p.name))).length;
  const name = pyDoctorName(p.name), visits = new Map(demo.state.appointments.filter(v => v.service === "beauty" && pyMonthOf(v.date) === month).map(v => [v.id, v]));
  const beautyReceptions = new Set(demo.state.receptions.filter(r => !r.importedHistorical && visits.has(r.appointmentId) && name && pyDoctorName(r.profile?.doctor) === name).map(r => r.appointmentId)).size;
  const leadOps = ops.filter(s => { const k = demo.state.cases.find(x => x.id === s.caseId), l = k && demo.state.leads.find(x => x.id === k.leadId); return pyHit(l?.owner || k?.owner, p.name); });
  const fromLeads = leadOps.length, therapyOps = leadOps.filter(s => /فتق|کیسه|درمانی|آپاندیس/.test(s.type || "")).length;
  const powder = (demo.state.productPurchases || []).filter(x => pyMonthOf(x.date) === month && /پودر/.test(x.product || "") && !x.void);
  const own = powder.filter(x => pyHit(x.owner, p.name));
  const others = powder.filter(x => pyNorm(x.owner) && !pyHit(x.owner,p.name));
  const ownCount = own.reduce((n,x)=>n+(x.quantity || 1),0), otherCount = others.reduce((n,x)=>n+(x.quantity || 1),0);
  const powderSales = own.reduce((n,x)=>n+(fin.products.find(q=>q.name===x.product)?.sellPrice || 0)*(x.quantity || 1),0);
  const powderCommission = pyNum(c.powderOwnRate) || pyNum(c.powderOtherRate) ? ownCount * pyNum(c.powderOwnRate) + otherCount * pyNum(c.powderOtherRate) : Math.round(powderSales * pyNum(c.powderPct) / 100);
  const beautySales = (typeof beauty === "object" ? beauty.data.sales : []).filter(x => pyMonthOf(x.date) === month && pyHit(x.seller, p.name)).reduce((n, x) => n + (x.total || 0), 0);
  const advances = fin.journal().filter(j => j.voucher.status !== "void" && j.tafsili === `party:staff-${p.id}` && j.moein === "010301" && pyMonthOf(j.voucher.date) === month && !String(j.voucher.source?.kind || "").startsWith("payroll")).reduce((n, j) => n + (j.debit || 0) - (j.credit || 0), 0);
  return { attended, beautyReceptions, fromLeads, powderSales, ownCount, otherCount, beautySales, advances: Math.max(0, advances),
    base: pyNum(c.base), cc: pyCallCenter(c, fromLeads - therapyOps, therapyOps), therapyOps, powder: powderCommission, perCase: attended * pyNum(c.perCase) + beautyReceptions * pyReceptionRate(p.name), beauty: Math.round(beautySales * pyNum(c.beautyPct) / 100) };
}
function pyRow(p, month) {
  const a = pyAuto(p, month), inp = fin.data.payrollInputs?.[month]?.[p.id] || {}, n = k => pyNum(inp[k]);
  const parts = { base: a.base, hours: Math.round(n("hours") * pyNum(p.cfg.hourRate)), overtime: Math.round(n("overtime") * pyNum(p.cfg.overtimeRate)), cc: a.cc, powder: a.powder, surgeryRef: n("surgeryRef"), beautyRef: n("beautyRef"), perCase: a.perCase, beauty: a.beauty, partner: n("partner"), other: n("other"), kpi: n("kpi") };
  const gross = Object.values(parts).reduce((t, v) => t + v, 0), deductions = PY_DED.reduce((t, [k]) => t + n(k), 0), advances = a.advances + n("advanceManual");
  return { p, a, inp, parts, gross, deductions, advances, net: gross - deductions - advances };
}

// انتقال یک‌بارهٔ اطلاعات شیت: از آخرین فایل حقوق بارگذاری‌شده نام، واحد، قاعده، حقوق پایه و نرخ پرکیس.
function pySeedFromSheet() {
  const up = typeof finUp === "object" ? finUp.payroll.at(-1) : null; if (!up) throw new Error("فایل حقوقی بارگذاری نشده؛ در برگهٔ «فایل حقوق» آخرین ماه را بارگذاری کنید.");
  const cfg = fin.data.payrollConfig ||= {}; let n = 0;
  for (const x of [...(up.data.people || []), ...(up.data.fixed || [])]) {
    if (pyExcluded(x.name)) continue;
    const s = staff.find(q => pyHit(q.name, x.name)), id = s?.id || `ext-${pyNorm(x.name).replace(/\s/g, "-")}`, rate = (up.data.perCase || []).find(q => pyHit(q.name, x.name))?.rate;
    cfg[id] = { ...(cfg[id] || {}), name: s?.name || x.name, unit: x.unit || "", rule: x.rule || cfg[id]?.rule || "", base: x.values?.["حقوق پایه"] ?? cfg[id]?.base ?? 0, powderPct: x.powderPct ?? cfg[id]?.powderPct ?? 0, powderOwnRate: x.powderOwnRate ?? cfg[id]?.powderOwnRate ?? 0, powderOtherRate: x.powderOtherRate ?? cfg[id]?.powderOtherRate ?? 0, perCase: cfg[id]?.perCase ?? rate ?? 0, active: true, source: up.meta?.month || "فایل حقوق" }; n++;
  }
  return n;
}

function renderPyPanel(root) {
  const s = finS("fin-payroll", {}), month = s.month || (sheetDate(todayISO) || "").slice(0, 7), run = (fin.data.payrollRuns || []).find(r => r.month === month && r.status === "posted");
  const bar = el("div", undefined, "panel list-filters"), mi = el("input"); mi.value = faDigits(month); mi.inputMode = "numeric"; mi.addEventListener("change", () => { s.month = normalizeDigits(mi.value).replace(/[-.]/g, "/"); rerenderFin(); });
  bar.append(labelled("ماه حقوق", mi)); root.append(bar);
  // قاعدهٔ حقوق هر نفر
  const cfg = fin.data.payrollConfig ||= {}, rules = el("details", undefined, "panel py-rules"); rules.open = !Object.values(cfg).some(c => c.active);
  rules.append(el("summary", `قاعدهٔ حقوق هر نفر (${faDigits(Object.values(cfg).filter(c => c.active).length)} نفر فعال)`), el("p", "یک‌بار تعریف می‌شود و هر ماه همین مبنا است. «انتقال از شیت» حقوق پایه، نرخ پرکیس و قواعد قابل‌خواندن پودر را می‌آورد. «دیگران» یعنی همهٔ فروشندگان ثبت‌شدهٔ دیگر در پشتیبانی.", "muted"));
  rules.append(action("انتقال از آخرین فایل حقوق", () => guarded(finStatus("fin-payroll"), () => { finUser(); const n = pySeedFromSheet(); rerenderFin(); message(finStatus("fin-payroll"), `${faDigits(n)} نفر از فایل حقوق منتقل شد؛ نرخ‌ها را بازبینی کنید.`); }), "text-button"));
  const newName = textInput("",80); newName.placeholder = "نام و نام خانوادگی";
  rules.append(labelled("نام نفر جدید",newName), action("افزودن به حقوق", () => guarded(finStatus("fin-payroll"), () => {
    const name = newName.value.trim(); if (name.length < 2 || pyExcluded(name)) throw Error("نام معتبر وارد کنید.");
    const id = staff.find(x => pyNorm(x.name) === pyNorm(name))?.id || Object.keys(cfg).find(id => pyNorm(cfg[id].name) === pyNorm(name)) || `ext-${globalThis.clinicId ? globalThis.clinicId(() => Object.keys(cfg).length + 1) : Object.keys(cfg).length + 1}`;
    cfg[id] = { ...cfg[id], name, active:true }; storeSoon(); rerenderFin();
  }),"text-button"));
  const people = [...new Set([...staff.map(x => x.id), ...Object.keys(cfg)])].filter(id => !pyExcluded(cfg[id]?.name || staffName(id))), inputs = new Map();
  const tw = el("div", undefined, "bt-table-scroll"), tb = finTable(tw, ["فعال", "نام", "واحد", "قاعده", ...PY_RATES.map(r => r[1]), "پلکان کال‌سنتر", "مرکز هزینه"], [], ""); tb.replaceChildren();
  for (const id of people) { const c = cfg[id] || {}, tr = el("tr"), act = el("input"); act.type = "checkbox"; act.checked = !!c.active; act.setAttribute("aria-label", "فعال");
    const rule = textInput(c.rule || "", 80), rates = PY_RATES.map(([k, l]) => { const i = textInput(c[k] ? faDigits(c[k]) : "", 14); i.className = "qty-input"; i.setAttribute("aria-label", l); return [k, i]; }), cc = finSel(fin.costCenters.map(x => [x.id, x.name]), c.costCenter || "", "—");
    const tiers = textInput(c.ccTiers ? faDigits(c.ccTiers) : "", 160); tiers.placeholder = "۱۹-۲۲:نرخ؛ ۳۸+:نرخ"; tiers.setAttribute("aria-label", "پلکان کال‌سنتر");
    inputs.set(id, { act, rule, rates, cc, tiers }); const td = x => { const t = el("td"); t.append(x); return t; };
    tr.append(td(act), el("td", c.name || staffName(id)), el("td", units?.[staff.find(q => q.id === id)?.unit] || c.unit || "—"), td(rule), ...rates.map(([, i]) => td(i)), td(tiers), td(cc)); tb.append(tr); }
  rules.append(tw, action("ثبت قاعده‌ها", () => guarded(finStatus("fin-payroll"), () => { finUser(); for (const [id, x] of inputs) { const old = cfg[id] || {}; if (!x.act.checked && !old.active) continue; cfg[id] = { ...old, name: old.name || staffName(id), active: x.act.checked, rule: x.rule.value.trim(), costCenter: x.cc.value, ccTiers: (pyTiers(x.tiers.value), normalizeDigits(x.tiers.value).trim()), ...Object.fromEntries(x.rates.map(([k, i]) => [k, pyNum(i.value)])) }; } rerenderFin(); message(finStatus("fin-payroll"), "قاعده‌های حقوق ثبت شد. افراد غیرفعال از محاسبهٔ ماه‌های باز کنار گذاشته می‌شوند."); })));
  root.append(rules);
  // حقوق ماه
  const list = pyPeople().map(p => pyRow(p, month));
  if (!list.length) { root.append(el("p", "هنوز کسی در «قاعدهٔ حقوق هر نفر» فعال نیست.", "data-message")); return; }
  frCards(root, [["نفرات", faDigits(list.length), `ماه ${faDigits(month)}`], ["جمع حقوق و مزایا", frMoney(frSum(list, "gross")), "ریال"], ["کسورات و علی‌الحساب", frMoney(frSum(list, "deductions") + frSum(list, "advances")), "ریال"], ["قابل پرداخت", frMoney(frSum(list, "net")), run ? "سند خورده" : "هنوز سند نخورده"]]);
  const manual = ["hours", "overtime", "surgeryRef", "beautyRef", "partner", "other", ...PY_DED.map(d => d[0]), "advanceManual"], edits = new Map();
  const head = ["نام", ...PY_PARTS.map(x => x[1]), "جمع", ...PY_DED.map(x => x[1]), "علی‌الحساب", "خالص"], w2 = el("div", undefined, "bt-table-scroll"), body = finTable(w2, head, [], ""); body.replaceChildren();
  for (const r of list) { const tr = el("tr"), e = {}; tr.append(el("td", r.p.name));
    for (const [k, , how] of PY_PARTS) { const td = el("td"); if (manual.includes(k) && !run) { const i = textInput(r.inp[k] ? faDigits(r.inp[k]) : "", 14); i.className = "qty-input"; i.setAttribute("aria-label", `${r.p.name} ${k}`); e[k] = i; td.append(i); if (["hours","overtime"].includes(k)) td.append(el("small", ` × ${frMoney(pyNum(k === "hours" ? r.p.cfg.hourRate : r.p.cfg.overtimeRate))}`, "muted")); } else { td.append(frMoney(r.parts[k])); const hint = k === "cc" ? r.a.fromLeads : k === "perCase" ? r.a.attended + r.a.beautyReceptions : k === "powder" ? r.a.powderSales : k === "beauty" ? r.a.beautySales : null; if (hint) td.append(el("small", k === "cc" || k === "perCase" ? ` (${faDigits(hint)} عمل)` : ` (از ${frMoney(hint)})`, "muted")); if (k === "powder" && (r.p.cfg.powderOwnRate || r.p.cfg.powderOtherRate)) td.append(el("small", ` · ${faDigits(r.a.ownCount)} خودش / ${faDigits(r.a.otherCount)} دیگران`, "muted")); td.title = how; } tr.append(td); }
    tr.append(el("td", frMoney(r.gross)));
    for (const [k] of PY_DED) { const td = el("td"); if (!run) { const i = textInput(r.inp[k] ? faDigits(r.inp[k]) : "", 14); i.className = "qty-input"; i.setAttribute("aria-label", `${r.p.name} ${k}`); e[k] = i; td.append(i); } else td.append(frMoney(pyNum(r.inp[k]))); tr.append(td); }
    const adv = el("td"); adv.append(frMoney(r.a.advances)); if (!run) { const i = textInput(r.inp.advanceManual ? faDigits(r.inp.advanceManual) : "", 14); i.className = "qty-input"; i.placeholder = "+ دستی"; i.setAttribute("aria-label", `${r.p.name} علی‌الحساب دستی`); e.advanceManual = i; adv.append(i); } tr.append(adv, el("td", frMoney(r.net)));
    edits.set(r.p.id, e); body.append(tr); }
  root.append(el("h3", `حقوق ${faDigits(month)}`), el("p", "مبلغ‌های بدون کادر از دادهٔ پنل محاسبه شده‌اند (عدد داخل پرانتز مبنای محاسبه است). علی‌الحساب = پرداخت‌های این ماه به همان نفر از «دریافت و پرداخت».", "muted"), w2);
  if (!run) {
    const save = () => { const m = (fin.data.payrollInputs ||= {})[month] ||= {}; for (const [id, e] of edits) m[id] = { ...(m[id] || {}), ...Object.fromEntries(Object.entries(e).map(([k, i]) => [k, pyNum(i.value)])) }; };
    root.append(action("ذخیرهٔ ورودی‌های ماه", () => guarded(finStatus("fin-payroll"), () => { finUser(); save(); rerenderFin(); message(finStatus("fin-payroll"), "ورودی‌های ماه ذخیره شد."); }), "text-button"),
      action("ثبت سند حقوق به تفکیک نفر", () => guarded(finStatus("fin-payroll"), () => { finUser(); save(); const rows = pyPeople().map(p => pyRow(p, month)).filter(r => r.gross).map(r => ({ staffId: r.p.id, name: r.p.name, gross: r.gross, deductions: r.deductions, advances: r.advances, costCenter: r.p.cfg.costCenter || "", parts: r.parts }));
        const date = parseSheetDate(`${month}/28`) || todayISO, out = fin.postPayroll({ month, date, rows }); rerenderFin(); message(finStatus("fin-payroll"), `${faDigits(out.rows.length)} سند حقوق ثبت شد.`); })));
  } else {
    const w3 = el("div"); root.append(el("h3", "پرداخت حقوق"), w3);
    const b3 = finTable(w3, ["نام", "خالص", "پرداخت‌شده", "مانده", "سند", "پرداخت"], [], ""); b3.replaceChildren();
    for (const x of run.rows) { const tr = el("tr"); for (const v of [x.name, frMoney(x.net), frMoney(x.paid), frMoney(x.net - x.paid), voucherNo(x.voucherId)]) tr.append(el("td", v)); const td = el("td");
      if (x.paid < x.net) { const bank = finSel(fin.banks.map(b => [b.id, bankLabel(b)]), fin.banks[0]?.id), ref = textInput("", 30), amt = finMoney(String(x.net - x.paid)); ref.placeholder = "پیگیری"; bank.setAttribute("aria-label", "بانک"); amt.setAttribute("aria-label", "مبلغ");
        td.append(bank, ref, amt, action("پرداخت", () => guarded(finStatus("fin-payroll"), () => { finUser(); fin.payPayroll({ runId: run.id, staffId: x.staffId, date: todayISO, payments: [{ method: "bank", bankId: bank.value, ref: ref.value, amount: finRead(amt) }] }); rerenderFin(); message(finStatus("fin-payroll"), `پرداخت ${x.name} ثبت شد.`); }))); } else td.append(tagOf(["تسویه", "success"]));
      tr.append(td); b3.append(tr); }
  }
}
finRenderers["fin-payroll"] = (orig => root => {
  const s = finS("fin-payroll", { tab: "panel" }), tabs = el("div", undefined, "bt-tab-row");
  for (const [k, t] of [["panel", "حقوق در پنل"], ["sheet", "فایل حقوق (کنترل با شیت)"]]) { const b = action(t, () => { s.tab = k; rerenderFin(); }, "bt-tab"); b.setAttribute("aria-selected", String(s.tab === k)); tabs.append(b); }
  root.append(tabs); if (s.tab === "sheet") { const box = el("div"); root.append(box); return orig(box); }
  renderPyPanel(root);
})(finRenderers["fin-payroll"]);
