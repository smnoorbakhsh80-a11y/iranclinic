"use strict";
// چیدمان فشردهٔ اطلاعات بالینی: هر گروه (مشخصات، اندازه‌ها، سوابق، هر پزشک، عمل) یک کارت؛ مقدارهای کوتاه کنار هم و متن بلند در یک ردیف کامل.
// اطلاعات پزشکان هم مثل بقیهٔ بخش‌ها گروه‌بندی می‌شود (نه «جراح · فیلد» پشت سر هم).
const pfText = v => Array.isArray(v) ? v.join("، ") : v == null ? "" : String(v);
const pfEmpty = v => { const t = pfText(v).trim(); return !t || ["ثبت نشده", "—", "تعیین نشده", "undefined"].includes(t); };
function pfGroup(title, pairs, meta) {
  const rows = pairs.filter(([, v]) => !pfEmpty(v)); if (!rows.length) return null;
  const g = el("section", undefined, "pf-group"), grid = el("dl", undefined, "pf-grid"); g.append(el("h4", title));
  for (const [k, v] of rows) { const t = pfText(v), d = el("div", undefined, `pf-item${t.length > 48 ? " pf-long" : ""}`); d.append(el("dt", k), el("dd", t)); grid.append(d); }
  g.append(grid); if (meta) g.append(el("small", meta, "muted")); return g;
}
function doctorGroups(c) {
  const out = [];
  for (const [key, title] of [["surgeon", "جراح و سونوگرافی"], ["heart", "قلب"], ["nutrition", "تغذیه"]]) {
    const saved = typeof doctorSaved === "function" ? doctorSaved(c, key) : c.doctor?.[key] || {};
    const pairs = Object.entries(saved).filter(([f]) => !["at", "by"].includes(f));
    const g = pfGroup(`نظر ${title}`, pairs, saved.at ? `آخرین ثبت ${timestamp(saved.at)}${saved.by ? ` · ${saved.by}` : ""}` : ""); if (g) out.push(g);
  }
  if (c.surgeonNotes?.length) { const g = el("section", undefined, "pf-group pf-wide"); g.append(el("h4", "نظر جراح در هر مرحله"), dataTable(["مرحله", "تاریخ", "نتیجه", "نظر"], c.surgeonNotes.slice().reverse().map(n => [n.stage || "—", timestamp(n.at), n.result || "—", n.text]), "")); out.push(g); }
  return out;
}
// لید کال‌سنتر همین بیمار و مقدارهای شیتش (نتیجه، شرح مکالمه، شهر)
function ccLead(c) { const l = demo.state.leads.filter(x => x.personId === c.personId && (x.service === c.service || !c.service)).at(-1) || demo.state.leads.filter(x => x.personId === c.personId).at(-1); if (!l) return null; let v = {}; try { v = typeof sheetValues === "function" ? sheetValues(l) : {}; } catch {} return { l, v }; }
function ccOpinionGroup(c) { const x = ccLead(c); if (!x) return null; const { l, v } = x;
  return pfGroup("نظر کال‌سنتر", [["کارشناس", l.owner], ["منبع", l.source], ["نتیجهٔ تماس", l.sheetResult || v["نتیجه اولیه"] || v["نتیجه فعلی"] || (demo.hasLeadResult?.(l.id) ? l.result : "")], ["نتیجهٔ پیگیری", v["نتیجه پیگیری نهایی"] || v["نتیجه پیگیری اولیه"] || v["نتیجه پیگیری"]], ["شرح مکالمه", v["شرح مکالمه"] || v["توضیحات"] || l.consultation?.note], ["توضیحات ورودی", l.intakeNote]]); }
function clinicalGroups(c, { withPerson = false } = {}) {
  const p = demo.people.find(x => x.id === c.personId) || {}, m = c.medical || {}, e = c.emr || {}, con = c.consultation || {}, recs = demo.state.receptions.filter(r => r.caseId === c.id), r = recs.at(-1), rp = r?.profile || {};
  const h = e["قد"] || con.height || rp.height, w = e["وزن"] || con.weight || rp.weight, bmi = h && w ? (Number(w) / ((Number(h) / 100) ** 2)).toFixed(1) : "";
  const groups = [
    withPerson && pfGroup("مشخصات", [["بیمار", p.name], ["شماره تماس", [p.phone, p.phone2].filter(Boolean).map(faDigits).join(" · ")], ["جنسیت", e.identity?.gender], ["تاریخ تولد", (e.identity?.birthDate || p.birthDate) ? dayLabel(e.identity?.birthDate || p.birthDate) : ""], ["خدمت", demo.services[c.service]], ["شغل", e.identity?.job || rp.job], ["شهر", e.identity?.city || rp.city || ccLead(c)?.v["شهر"]]]),
    withPerson && ccOpinionGroup(c),
    pfGroup("اندازه‌ها و هدف", [["قد", h ? `${faDigits(h)} سانتی‌متر` : ""], ["وزن", w ? `${faDigits(w)} کیلو` : ""], ["BMI", bmi ? faDigits(bmi) : faDigits(ccLead(c)?.v["bmi"] || "")], ["هدف جراحی (پذیرش)", rp.surgeryGoal || recs.map(x => x.profile?.surgeryGoal).filter(Boolean).at(-1) || m["هدف مراجعه"]]]),
    pfGroup("بیماری‌ها و سوابق", [["دیابت", m["دیابت"]], ["چربی خون", m["چربی خون"]], ["فشار خون", m["فشار خون"]], ["بیماری قلبی", e["بیماری قلبی"]], ["حساسیت", m["حساسیت"]], ["بیماری خاص", m["بیماری خاص"]], ["شرح بیماری خاص", e["شرح بیماری خاص"]], ["سابقه جراحی", m["سابقه جراحی"]], ["شرح سابقه جراحی", e["شرح سابقه جراحی"]], ["سابقه بستری", e["سابقه بستری"]], ["داروهای مصرفی", m["داروهای مصرفی"]], ["توضیح تغذیه", e["توضیح تغذیه"]],
      ...Object.entries(m).filter(([k]) => !["دیابت", "چربی خون", "فشار خون", "حساسیت", "بیماری خاص", "سابقه جراحی", "داروهای مصرفی", "هدف مراجعه"].includes(k))]),
    ...doctorGroups(c),
  ];
  const s = demo.state.surgeries.filter(x => x.caseId === c.id && x.status !== "cancelled").at(-1);
  if (s) groups.push(pfGroup("عمل", [["نوع عمل", s.type], ["روز عمل", dayLabel(s.actualDate || s.date)], ["وضعیت", s.status === "completed" ? "انجام‌شده" : "رزرو"], ["بیمارستان", s.location], ["پشتیبان", s.supportOwner]]));
  const d = c.doses?.at(-1); if (d) groups.push(pfGroup("آمپول", [["آخرین تزریق", `${dayLabel(d.date)} · ${d.medicine} ${faDigits(d.dose)} ${d.unit}`], ["تعداد تزریق", faDigits(c.doses.length)], ["بسته", c.ampoulePackage ? ampPackageName(c.ampoulePackage) : ""]]));
  return groups.filter(Boolean);
}
function clinicalBox(c, title, opts) { const box = el("section", undefined, "bt-section clinical-summary pf-box"); box.append(el("h3", title)); const groups = clinicalGroups(c, opts); groups.length ? box.append(...groups) : box.append(el("p", "اطلاعات بالینی ثبت نشده است.", "data-message")); return box; }
// خلاصهٔ بالینی صفحهٔ پزشکان و پشتیبانی
careSummary = c => { const box = clinicalBox(c, "خلاصهٔ بالینی و تصمیم‌های پرونده", { withPerson: true }); const refs = new Set(c.sourceRefs || []), src = []; for (const record of demo.state.sourceRecords || []) if (refs.has(record.id)) for (const f of record.fields) if (/^(قد|وزن|bmi|BMI|دیابت|بیماری.*|حساسیت.*|سابقه.*|داروهای مصرفی|هدف جراحی|هدف مراجعه)$/.test(f.header)) src.push([f.header, f.value]); const g = pfGroup("از منبع واردشده", src); if (g) box.append(g); return box; };
// نقشهٔ راه پرونده: بخش ۳ (پذیرش‌ها جدول + گروه‌های بالینی) و بخش ۴ (نظر پزشکان گروه‌بندی‌شده)
buildPatientRoadmap = (orig => c => {
  const root = orig(c), blocks = [...root.querySelectorAll(".roadmap-block")], find = n => blocks.find(s => s.querySelector("h3")?.textContent.startsWith(n)), cases = patientCases(c), ids = new Set(cases.map(x => x.id));
  const b3 = find("۳."); if (b3) { b3.querySelector("dl, p.data-message")?.remove(); b3.classList.add("roadmap-wide");
    const recs = demo.state.receptions.filter(r => ids.has(r.caseId)).sort((a, b) => String(a.at).localeCompare(String(b.at)));
    if (recs.length) b3.append(dataTable(["پذیرش", "مرحله", "پزشک", "بخش / خدمت", "علت مراجعه", "بیمه"], recs.map(r => [timestamp(r.at), r.visit || "—", r.profile?.doctor || "—", [r.profile?.department, r.profile?.service].filter(Boolean).join(" / ") || "—", r.profile?.reason || "—", [r.insurance, r.supplementary].filter(x => x && x !== "ثبت نشده").join(" · ") || "—"]), ""));
    const groups = cases.flatMap(x => clinicalGroups(x).filter(g => !/^(نظر|عمل$)/.test(g.querySelector("h4")?.textContent || ""))); const wrap = el("div", undefined, "pf-groups"); wrap.append(...groups); if (groups.length) b3.append(wrap); else if (!recs.length) b3.append(el("p", "اطلاعاتی ثبت نشده است.", "data-message")); }
  const b4 = find("۴."); if (b4) { b4.querySelector("dl, p.data-message")?.remove(); const groups = cases.flatMap(doctorGroups), wrap = el("div", undefined, "pf-groups"); wrap.append(...groups); b4.append(groups.length ? wrap : el("p", "نظر پزشکی ثبت نشده است.", "data-message")); }
  return root;
})(buildPatientRoadmap);

// بستهٔ درمان آمپول و شرح حال (در پروندهٔ آمپول و تب آمپول پروندهٔ بیمار). مبلغ‌ها به میلیون تومان.
const AMP_PACKAGES = [["basic", "پایه", 2.5], ["vip", "VIP", 6.5]];
const ampPackageName = p => { const k = AMP_PACKAGES.find(x => x[0] === p.type); return k ? `${k[1]} · ${faDigits(k[2])} میلیون تومان` : ""; };
function ampPackageBox(c) {
  const box = el("fieldset", undefined, "bt-section amp-package"), cur = c.ampoulePackage || {}, g = el("div", undefined, "bt-grid"); box.append(el("legend", "بستهٔ درمان و شرح حال"));
  const pick = el("div", undefined, "amp-package-pick"); let chosen = cur.type || "";
  const drawPick = () => { pick.replaceChildren(); for (const [k, n, price] of AMP_PACKAGES) { const b = action("", () => { chosen = k; drawPick(); }, `booking-box${chosen === k ? " active" : ""}`); b.append(el("span", `بستهٔ ${n}`), el("strong", faDigits(price)), el("small", "میلیون تومان")); b.setAttribute("aria-pressed", String(chosen === k)); pick.append(b); } };
  drawPick();
  const start = dateInput(cur.start || ""); start.dataset.date = "1"; start.setAttribute("aria-label", "تاریخ شروع بسته");
  const hist = el("textarea"); hist.maxLength = 1500; hist.rows = 5; hist.value = cur.history || ""; hist.placeholder = "سابقهٔ وزن و رژیم‌های قبلی، بیماری‌ها و داروها، انگیزه و هدف بیمار، نکته‌های ویزیت اول"; hist.setAttribute("aria-label", "شرح حال");
  const st = el("p", "", "data-message"); st.setAttribute("role", "status");
  g.append(labelled("تاریخ شروع بسته", start), labelled("شرح حال", hist, true));
  const save = action("ثبت بسته و شرح حال", () => { try { if (!chosen) throw new Error("بسته را انتخاب کنید."); const k = AMP_PACKAGES.find(x => x[0] === chosen);
    c.ampoulePackage = { type: chosen, price: k[2] * 1e6, start: readDate(start) || "", history: hist.value.trim(), by: typeof staffName === "function" ? staffName(internal.me) : "", at: new Date().toISOString() };
    c.history?.push({ at: c.ampoulePackage.at, text: `بستهٔ آمپول ${k[1]} ثبت شد` }); st.textContent = `بستهٔ ${k[1]} و شرح حال ثبت شد.`; st.classList.remove("warning"); if (typeof storeSoon === "function") storeSoon(); } catch (e) { st.textContent = e.message; st.classList.add("warning"); } }, "refresh-button");
  box.append(pick, g, save, st); if (cur.at) box.append(el("small", `آخرین ثبت ${timestamp(cur.at)}${cur.by ? ` · ${cur.by}` : ""}`, "muted"));
  return box;
}
ampouleRecord = (orig => c => { const rec = orig(c), first = rec.querySelector("fieldset, .bt-section"); first ? first.after(ampPackageBox(c)) : rec.append(ampPackageBox(c)); return rec; })(ampouleRecord);
// تب «پروندهٔ آمپول» داخل پروندهٔ بیمار
function buildPatientAmpoule(c) { const ac = patientCases(c).find(x => x.service === "ampoule"); if (!ac) { const box = el("section", undefined, "bt-section amp-none"); box.append(el("h4", "تزریق آمپول"), el("p", "این بیمار هنوز پروندهٔ آمپول ندارد. با ثبت نوبت آمپول و پذیرش، روند تزریق، وزن و بستهٔ درمان اینجا می‌آید.", "muted"), action("فهرست پرونده‌های آمپول", () => navigateToView("ampoulefile"), "text-button")); return box; } const rec = ampouleRecord(ac); rec.querySelector(".cc-record-head")?.remove(); rec.querySelectorAll(".bt-actions button").forEach(b => { if (b.textContent === "پروندهٔ کامل بیمار") b.remove(); }); return rec; }
returnToAdmissionList = (orig => c => { if (location.hash === "#patientfiles" && typeof patientOverviewTab !== "undefined" && patientOverviewTab === "ampoule") { renderCases(); if (typeof storeSoon === "function") storeSoon(); return; } return orig(c); })(returnToAdmissionList);

// بخش تغذیهٔ پروندهٔ بیمار (تب تغذیه در نظر پزشکان): پروندهٔ تزریق آمپول همین بیمار زیر فرم تغذیه.
sectionForm = (orig => (c, key) => { const f = orig(c, key); if (key !== "nutrition") return f; const w = el("div", undefined, "nutrition-with-ampoule"), sec = el("section", undefined, "amp-in-nutrition"); sec.append(el("h3", "پروندهٔ تزریق آمپول"), buildPatientAmpoule(c)); w.append(f, sec); return w; })(sectionForm);
// تب «آمپول و تغذیه» پروندهٔ بیمار: نظر تغذیه، ویزیت‌های تغذیه و پروندهٔ آمپول در یک جا.
function buildPatientNutrition(c) {
  const root = el("div", undefined, "patient-nutrition"), cases = patientCases(c), nut = cases.map(x => pfGroup("نظر تغذیه", Object.entries(doctorSaved(x, "nutrition")).filter(([f]) => !["at", "by"].includes(f)))).find(Boolean);
  const visits = demo.state.nutritionVisits.filter(v => v.personId === c.personId);
  const top = el("section", undefined, "bt-section pf-box"); top.append(el("h3", "تغذیه"));
  const wc = cases.map(weightCurveGroup).find(Boolean); if (wc) top.append(wc);
  if (nut) top.append(nut);
  const vt = el("section", undefined, "pf-group pf-wide"); vt.append(el("h4", "ویزیت‌های تغذیه"), dataTable(["موعد", "گروه", "وضعیت", "پرداخت"], visits.map(v => [jalaliText(v.dueDate), pa.nutritionGroups[v.group] || v.group, v.status === "visited" ? "ویزیت‌شده" : v.status === "open" ? "باز" : v.status, pa.payments?.[v.payment] || v.payment || "—"]), "ویزیت تغذیه‌ای ثبت نشده.")); top.append(vt);
  const amp = el("section", undefined, "amp-in-nutrition"); amp.append(el("h3", "پروندهٔ تزریق آمپول"), buildPatientAmpoule(c));
  root.append(top, amp); return root;
}

// روند کاهش وزن بعد از اسلیو بر اساس جدول سایت کلینیک (doctoriranmanesh.com/gastric-sleeve-weight-loss-timeline):
// درصد کاهش «اضافه‌وزن» در ۱، ۳، ۶، ۱۲ و ۱۸ ماه. اضافه‌وزن = وزن اولیه − وزن با BMI ۲۵ (قد بیمار).
// BMI اولیهٔ ۵۰ و بالاتر: کف بازه انتظار می‌رود؛ جنسیت در وزن ایده‌آل اثر دارد (مرد BMI ۲۵، زن BMI ۲۴).
const SLEEVE_EWL = [[0, 0, 0], [1, 10, 15], [3, 20, 30], [6, 40, 50], [12, 60, 70], [18, 70, 80]];
function weightCurveGroup(c) {
  const s = demo.state.surgeries.filter(x => x.caseId === c.id && x.status === "completed").at(-1); if (!s || !/اسلیو|بای|بایپس/.test(s.type || "")) return null;
  const num = v => Number(normalizeDigits(String(v ?? "")).replace(/[^\d.]/g, "")) || 0, lv = typeof ccLead === "function" ? ccLead(c)?.v || {} : {};
  const e = c.emr || {}, recs = demo.state.receptions.filter(r => r.caseId === c.id), h = num(e["قد"] || c.consultation?.height || recs.find(r => num(r.profile?.height))?.profile.height || lv["قد"]);
  const day = s.actualDate || s.date, before = recs.filter(r => String(r.at).slice(0, 10) <= day && num(r.profile?.weight)).at(-1), w0 = num(before?.profile.weight || e["وزن"] || c.consultation?.weight || lv["وزن"]);
  if (!h || !w0) { // قد یا وزن قبل عمل نیست: همین‌جا وارد شود تا نمودار پیشنهادی رسم شود
    const g = el("section", undefined, "pf-group pf-wide wl-box"), hi = el("input"), wi = el("input"); hi.inputMode = wi.inputMode = "decimal"; hi.value = h || ""; wi.value = w0 || ""; hi.placeholder = "قد (سانتی‌متر)"; wi.placeholder = "وزن قبل عمل (کیلو)"; hi.setAttribute("aria-label", "قد"); wi.setAttribute("aria-label", "وزن قبل عمل");
    const row = el("div", undefined, "wl-entry"); row.append(hi, wi, action("رسم نمودار", () => { const H = num(hi.value), W = num(wi.value); if (!(H > 120 && H < 230) || !(W > 40 && W < 350)) { (H > 120 && H < 230 ? wi : hi).setAttribute("aria-invalid", "true"); return; } c.emr = { ...(c.emr || {}), "قد": String(H), "وزن": String(W) }; if (typeof storeSoon === "function") storeSoon(); const ng = weightCurveGroup(c); if (ng) g.replaceWith(ng); }, "refresh-button"));
    g.append(el("h4", "روند کاهش وزن (جدول سایت)"), el("p", "برای رسم نمودار پیشنهادی، قد و وزن قبل از عمل لازم است.", "muted"), row); return g; }
  const female = /زن|خانم|مونث/.test(String(e.identity?.gender || "")), ideal = (female ? 24 : 25) * (h / 100) ** 2, excess = Math.max(0, w0 - ideal), bmi0 = w0 / (h / 100) ** 2;
  const band = SLEEVE_EWL.map(([m, lo, hi]) => [m, w0 - excess * (bmi0 >= 50 ? lo : (lo + hi) / 2 - (hi - lo) / 2) / 100, w0 - excess * hi / 100]);
  const pts = [[0, w0], ...recs.filter(r => String(r.at).slice(0, 10) > day && num(r.profile?.weight)).map(r => [(Date.parse(String(r.at).slice(0, 10)) - Date.parse(day)) / (30.44 * 864e5), num(r.profile.weight)]), ...(c.weights || []).filter(x => x.date > day).map(x => [(Date.parse(x.date) - Date.parse(day)) / (30.44 * 864e5), num(x.weight)])].filter(([m, w]) => m >= 0 && m <= 24 && w > 0).sort((a, b) => a[0] - b[0]);
  const W = 520, H = 220, pad = 34, maxM = 18, ys = [...band.flatMap(b => [b[1], b[2]]), ...pts.map(p => p[1])], yMax = Math.ceil(Math.max(...ys) / 5) * 5 + 5, yMin = Math.floor(Math.min(...ys) / 5) * 5 - 5;
  const X = m => pad + (W - pad - 30) * (m / maxM), Y = w => 8 + (H - pad - 8) * (1 - (w - yMin) / (yMax - yMin));
  const svgNS = "http://www.w3.org/2000/svg", svg = document.createElementNS(svgNS, "svg"); svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("class", "wl-chart"); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "نمودار روند کاهش وزن بیمار نسبت به جدول مورد انتظار");
  const mk = (tag, attrs) => { const n = document.createElementNS(svgNS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); svg.append(n); return n; };
  mk("path", { d: `M${band.map(b => `${X(b[0])},${Y(b[1])}`).join(" L")} L${band.slice().reverse().map(b => `${X(b[0])},${Y(b[2])}`).join(" L")} Z`, class: "wl-band" });
  for (const m of [0, 1, 3, 6, 12, 18]) { mk("line", { x1: X(m), x2: X(m), y1: 8, y2: H - pad, class: "wl-grid" }); const t = mk("text", { x: X(m), y: H - pad + 16, class: "wl-axis", "text-anchor": "middle" }); t.textContent = m ? `${faDigits(m)} ماه` : "۰"; }
  for (let w = yMin; w <= yMax; w += Math.max(5, Math.round((yMax - yMin) / 5 / 5) * 5)) { const t = mk("text", { x: pad - 6, y: Y(w) + 4, class: "wl-axis", "text-anchor": "end" }); t.textContent = faDigits(w); }
  if (pts.length > 1) mk("polyline", { points: pts.map(p => `${X(p[0])},${Y(p[1])}`).join(" "), class: "wl-line" });
  for (const p of pts) mk("circle", { cx: X(p[0]), cy: Y(p[1]), r: 4, class: "wl-dot" });
  const last = pts.at(-1), exp = m => { const i = SLEEVE_EWL.findIndex(x => x[0] >= m); if (i <= 0) return [w0, w0]; const [m1, a1, b1] = [band[i - 1][0], band[i - 1][1], band[i - 1][2]], [m2, a2, b2] = [band[i][0], band[i][1], band[i][2]], t = (m - m1) / (m2 - m1); return [a1 + (a2 - a1) * t, b1 + (b2 - b1) * t]; };
  let verdict = "هنوز وزنی بعد از عمل ثبت نشده است؛ وزن هر ویزیت در پذیرش ثبت شود.";
  if (last && last[0] > 0.3) { const [hiW, loW] = exp(Math.min(last[0], 18)); verdict = last[1] > hiW + 1 ? `کندتر از جدول: در ماه ${faDigits(Math.round(last[0]))} وزن ${faDigits(last[1])} است؛ انتظار حدود ${faDigits(Math.round(loW))} تا ${faDigits(Math.round(hiW))} کیلو.` : last[1] < loW - 1 ? `سریع‌تر از جدول: وزن ${faDigits(last[1])}؛ انتظار ${faDigits(Math.round(loW))} تا ${faDigits(Math.round(hiW))}. کمبود تغذیه را بررسی کنید.` : `مطابق جدول: وزن ${faDigits(last[1])} در محدودهٔ مورد انتظار است.`; }
  const g = el("section", undefined, "pf-group pf-wide wl-box"); g.append(el("h4", `روند کاهش وزن: پیشنهادی (جدول سایت) و واقعی${/اسلیو/.test(s.type) ? "" : " · جدول برای اسلیو است؛ برای بای‌پس تقریبی"}`), el("p", `وزن اولیه ${faDigits(w0)} · BMI اولیه ${faDigits(bmi0.toFixed(1))} · ${female ? "زن" : "مرد/نامشخص"} · اضافه‌وزن ${faDigits(Math.round(excess))} کیلو`, "muted"), svg, el("p", verdict, `wl-verdict${/کندتر/.test(verdict) ? " slow" : /سریع/.test(verdict) ? " fast" : ""}`)); return g;
}
clinicalGroups = (orig => (c, opts) => { const groups = orig(c, opts), w = weightCurveGroup(c); if (w) { const i = groups.findIndex(g => g.querySelector("h4")?.textContent === "اندازه‌ها و هدف"); groups.splice(i >= 0 ? i + 1 : 0, 0, w); } return groups; })(clinicalGroups);
