"use strict";
// پرونده‌های تزریق آمپول (بخش جدا کنار تغذیه): فهرست بیماران آمپول با وضعیت (فعال، در خطر، ریزش)، موعد تزریق بعد و تعداد تزریق؛
// پرونده با روند وزن و BMI، جدول تزریق‌ها، دوز تثبیت، ویزیت‌های تغذیهٔ آمپول، مدارک و ثبت تزریق تازه.
const ampState = { status: "all", q: "", open: null };
const ampDays = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
function ampouleRows() {
  return demo.state.cases.filter(c => c.service === "ampoule").map(c => { const ds = (c.doses || []).slice().sort((a, b) => a.date.localeCompare(b.date)), last = ds.at(-1)?.date || "", gap = last ? ampDays(last, todayISO) : null;
    const status = !ds.length ? "new" : gap <= 14 ? "active" : gap <= 30 ? "risk" : "lost", next = typeof demo.ampouleNextDue === "function" && c.ampouleStabilization ? demo.ampouleNextDue(c) : last ? addDays(last, 7) : "";
    return { c, ds, last, gap, status, next };
  }).sort((a, b) => String(a.next || "9").localeCompare(String(b.next || "9")));
}
const ampStatusName = { new: ["بدون تزریق", "cc-tag-new"], active: ["فعال", "success"], risk: ["در خطر ریزش", "cc-tag-due"], lost: ["ریزش‌کرده", "neutral"] };
function renderAmpouleFile() {
  const root = byId("ampoulefile-root"); if (!root) return; root.replaceChildren();
  if (ampState.open) { const c = demo.state.cases.find(x => x.id === ampState.open); if (c) { root.append(action("بازگشت به فهرست", () => { ampState.open = null; renderAmpouleFile(); }, "text-button cc-back"), ampouleRecord(c)); return; } }
  const rows = ampouleRows(), t = normalizeDigits(ampState.q).trim(), cnt = k => rows.filter(r => r.status === k).length;
  const q = textInput(ampState.q, 40); q.placeholder = "نام یا موبایل"; q.setAttribute("aria-label", "جست‌وجوی بیمار آمپول"); q.addEventListener("change", () => { ampState.q = q.value; renderAmpouleFile(); }); const lq = el("label", "جست‌وجو"); lq.append(q);
  const body = listShell(root, [selectFilter("وضعیت", [["all", `همه (${faDigits(rows.length)})`], ["due", "موعد تزریق تا امروز"], ...Object.entries(ampStatusName).map(([k, [n]]) => [k, `${n} (${faDigits(cnt(k))})`])], ampState.status, v => { ampState.status = v; renderAmpouleFile(); }), lq],
    ["بیمار", "تعداد تزریق", "آخرین تزریق", "موعد بعد", "دارو و دوز", "وضعیت"]);
  const shown = rows.filter(r => (ampState.status === "all" || (ampState.status === "due" ? r.next && r.next <= todayISO && r.status !== "lost" : r.status === ampState.status)) && (!t || person(r.c.personId).includes(t) || normalizeDigits(String(demo.people.find(p => p.id === r.c.personId)?.phone || "")).includes(t)));
  for (const r of shown.slice(0, 400)) { const d = r.ds.at(-1); rowWith(body, person(r.c.personId), () => { ampState.open = r.c.id; renderAmpouleFile(); }, [faDigits(r.ds.length), r.last ? `${jalaliText(r.last)} · ${faDigits(r.gap)} روز پیش` : "—", r.next ? jalaliText(r.next) : "—", d ? `${d.medicine} ${faDigits(d.dose)} ${d.unit}` : "—", el("span", ampStatusName[r.status][0], `tag ${ampStatusName[r.status][1]}`)]); }
  if (!shown.length) emptyRow(body, "بیمار آمپولی با این فیلتر نیست.", 6);
}
function ampouleRecord(c) {
  const rec = el("article", undefined, "panel cc-record bt-form ampoule-record"), p = demo.people.find(x => x.id === c.personId) || {}, r = ampouleRows().find(x => x.c.id === c.id);
  rec.append(recordHead(person(c.personId), `${p.phone ? faDigits(p.phone) : ""} · ${faDigits(r.ds.length)} تزریق`, el("span", ampStatusName[r.status][0], `tag ${ampStatusName[r.status][1]}`)));
  // روند وزن از پذیرش‌ها و مشاوره
  const recs = demo.state.receptions.filter(x => x.caseId === c.id && Number(x.profile?.weight)).map(x => ({ date: String(x.at).slice(0, 10), w: Number(x.profile.weight), h: Number(x.profile.height || c.emr?.["قد"] || 0) }));
  const h = Number(c.emr?.["قد"] || c.consultation?.height || recs.find(x => x.h)?.h || 0), first = recs[0], lastW = recs.at(-1), bmi = w => h ? (w / ((h / 100) ** 2)).toFixed(1) : "—";
  const g1 = section(rec, "خلاصهٔ درمان");
  for (const [k, v] of [["شروع درمان", r.ds[0] ? jalaliText(r.ds[0].date) : "—"], ["آخرین تزریق", r.last ? jalaliText(r.last) : "—"], ["موعد تزریق بعد", r.next ? jalaliText(r.next) : "—"], ["وزن شروع", first ? `${faDigits(first.w)} کیلو · BMI ${faDigits(bmi(first.w))}` : "—"], ["وزن فعلی", lastW ? `${faDigits(lastW.w)} کیلو · BMI ${faDigits(bmi(lastW.w))}` : "—"], ["کاهش وزن", first && lastW && first !== lastW ? `${faDigits((first.w - lastW.w).toFixed(1))} کیلو` : "—"], ["دوز تثبیت", c.ampouleStabilization ? `${c.ampouleStabilization.medicine} ${faDigits(c.ampouleStabilization.dose)} ${c.ampouleStabilization.unit} هر ${faDigits(c.ampouleStabilization.intervalDays)} روز` : "تعیین نشده"]]) { const d = el("div", undefined, "bt-field"); d.append(el("span", k), el("output", v)); g1.append(d); }
  if (recs.length > 1) { const g = section(rec, "روند وزن"), chart = el("div", undefined, "amp-trend"), max = Math.max(...recs.map(x => x.w)), min = Math.min(...recs.map(x => x.w));
    for (const x of recs) { const b = el("div", undefined, "amp-bar"), f = el("span"); f.style.blockSize = `${20 + 80 * (max === min ? 1 : (x.w - min) / (max - min))}%`; b.append(f, el("small", faDigits(x.w)), el("small", jalaliText(x.date).slice(5), "muted")); chart.append(b); } g.append(chart); }
  const g2 = section(rec, "تزریق‌ها"); g2.append(dataTable(["#", "تاریخ", "دارو", "دوز", "فاصله از قبلی", "ثبت‌کننده", "یادداشت"], r.ds.map((d, i) => [faDigits(i + 1), jalaliText(d.date), d.medicine, `${faDigits(d.dose)} ${d.unit}`, i ? `${faDigits(ampDays(r.ds[i - 1].date, d.date))} روز` : "—", d.provider || "—", d.note || "—"]), "هنوز تزریقی ثبت نشده."));
  if (typeof ampouleDoseForm === "function") g2.append(ampouleDoseForm(c));
  const nut = demo.state.nutritionVisits.filter(v => v.personId === c.personId);
  const g3 = section(rec, "ویزیت‌های تغذیهٔ آمپول"); g3.append(dataTable(["تاریخ", "گروه", "وضعیت", "پرداخت"], nut.map(v => [jalaliText(v.dueDate), pa.nutritionGroups[v.group] || v.group, v.status === "visited" ? "ویزیت‌شده" : v.status === "open" ? "باز" : v.status, pa.payments?.[v.payment] || v.payment || "—"]), "ویزیت تغذیه‌ای ثبت نشده."));
  g3.append(action("درخواست ویزیت تغذیهٔ آمپول", () => guarded("ampoulefile-status", () => { pa.openNutrition(c.personId, "ampoule", { caseId: c.id, from: "پروندهٔ آمپول" }); renderAmpouleFile(); message("ampoulefile-status", "ویزیت تغذیه در صف «ویزیت آنلاین تغذیه» قرار گرفت."); if (typeof storeSoon === "function") storeSoon(); }), "text-button"));
  if (typeof personDocsBox === "function") rec.append(personDocsBox(c.personId));
  actionsBar(rec, action("پروندهٔ کامل بیمار", () => openCase(c.id), "text-button"));
  return rec;
}
document.addEventListener("clinic:view", e => { if (e.detail === "ampoulefile") renderAmpouleFile(); });
// ثبت تزریق از همین پرونده: بعد از ثبت، در همین صفحه می‌ماند.
returnToAdmissionList = (orig => c => { if (location.hash === "#ampoulefile") { renderAmpouleFile(); message("ampoulefile-status", "تزریق ثبت شد."); if (typeof storeSoon === "function") storeSoon(); return; } return orig(c); })(returnToAdmissionList);
