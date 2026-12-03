"use strict";
// ویزیت‌های بعد عمل (۲ هفته تا یک سال): هر مرحله جای جدا دارد برای آزمایش‌ها و جواب آن، نسخه (مثل برگهٔ نسخهٔ مطب: نام دارو، دوز، تعداد)،
// نظر پزشک، و هماهنگی پذیرش، تغذیه و پشتیبانی. هر هماهنگی یک «ارجاع بین بخش‌ها» است و در کارهای همان بخش و زنگ اعلان دیده می‌شود.
const POSTOP_STAGES = [["2w", "۲ هفته بعد عمل", "ویزیت دو هفته"], ["6w", "۱.۵ ماه", "ویزیت یک‌ونیم ماه"], ["3m", "۳ ماه", "ویزیت سه ماه"], ["6m", "۶ ماه", "ویزیت شش ماه"], ["9m", "۹ ماه", "ویزیت نه ماه"], ["12m", "یک سال", "ویزیت یک‌سال"]];
const POSTOP_LABS = ["CBC", "فریتین و آهن", "ویتامین D", "ویتامین B12", "فولیک اسید", "آلبومین و پروتئین", "کلسیم و PTH", "قند ناشتا / HbA1c", "چربی خون", "TSH", "آنزیم‌های کبدی", "کراتینین"];
// داروهای چاپی برگهٔ نسخهٔ مطب؛ دوز و تعداد را پزشک در هر مرحله می‌نویسد.
const POSTOP_RX = ["Tab multi vitamin mineral nextyle+ lutein", "Pearl vit D 50000", "Amp nurobion", "Cap omega 3 1000 golden seas", "Tab calcitrate Eurovital"];
// برگهٔ آزمایش: [نام، واحد، محدودهٔ مرجع (عمومی؛ با برگهٔ آزمایشگاه تطبیق داده شود)، کمینه، بیشینه]
const POSTOP_LAB_SHEET = [["هموگلوبین (Hb)", "g/dL", "۱۲ تا ۱۶", 12, 16], ["فریتین", "ng/mL", "۱۵ تا ۱۵۰", 15, 150], ["آهن سرم", "µg/dL", "۶۰ تا ۱۷۰", 60, 170], ["ویتامین D", "ng/mL", "۳۰ تا ۱۰۰", 30, 100], ["ویتامین B12", "pg/mL", "۲۰۰ تا ۹۰۰", 200, 900], ["فولیک اسید", "ng/mL", "۳ تا ۱۷", 3, 17], ["آلبومین", "g/dL", "۳.۵ تا ۵", 3.5, 5], ["کلسیم", "mg/dL", "۸.۵ تا ۱۰.۵", 8.5, 10.5], ["PTH", "pg/mL", "۱۵ تا ۶۵", 15, 65], ["قند ناشتا (FBS)", "mg/dL", "۷۰ تا ۱۰۰", 70, 100], ["HbA1c", "%", "۴ تا ۵.۶", 4, 5.6], ["کلسترول تام", "mg/dL", "کمتر از ۲۰۰", null, 200], ["تری‌گلیسرید", "mg/dL", "کمتر از ۱۵۰", null, 150], ["TSH", "mIU/L", "۰.۴ تا ۴", 0.4, 4], ["ALT", "U/L", "کمتر از ۴۰", null, 40], ["AST", "U/L", "کمتر از ۴۰", null, 40], ["کراتینین", "mg/dL", "۰.۶ تا ۱.۳", 0.6, 1.3]];
// قاعدهٔ آزمایش هر مرحله (مدیر ۱۴۰۵/۰۹/۱۱): ۲ هفته بر اساس آزمایش قبل عمل؛ ۳ و ۹ ماه آزمایش تازه الزامی؛ ۱.۵ و ۶ ماه اختیاری.
const LAB_RULE = { "2w": "preop", "6w": "optional", "3m": "required", "6m": "optional", "9m": "required", "12m": "optional" };
const POSTOP_UNITS = [["reception", "پذیرش"], ["nutrition", "تغذیه"], ["support", "پشتیبانی"]];
const postopUi = {};
const postopFollowup = (c, fuLabel) => demo.state.followups.find(f => f.caseId === c.id && f.label === fuLabel);
const postopBlank = () => ({ labs: [], labNote: "", files: [], rx: POSTOP_RX.map(name => ({ name, dose: "", count: "" })), opinion: "", mentions: [] });
function postopDefaultStage(c) { const next = POSTOP_STAGES.find(([, , fu]) => { const f = postopFollowup(c, fu); return f && f.status !== "done"; }); return (next || POSTOP_STAGES[0])[0]; }
function postopStagesBox(c) {
  const box = el("section", undefined, "postop-stages"); box.dataset.caseId = c.id;
  const draw = () => {
    box.replaceChildren(el("h4", "ویزیت‌های بعد عمل"));
    if (!demo.state.surgeries.some(s => s.caseId === c.id && s.status === "completed")) { box.append(el("p", "بعد از ثبت انجام عمل، مراحل ویزیت اینجا باز می‌شود.", "muted")); return; }
    const cur = postopUi[c.id] ||= postopDefaultStage(c), tabs = el("div", undefined, "bt-tab-row postop-tabs"); tabs.setAttribute("role", "tablist");
    for (const [k, label, fu] of POSTOP_STAGES) { const f = postopFollowup(c, fu), st = c.postopStages?.[k], filled = st && (st.opinion || st.labs.length || st.labNote || st.rx.some(r => r.dose || r.count));
      const via = f && typeof svVia === "function" ? svVia(f) : "", b = action(`${label}${f ? ` · ${dayLabel(f.dueDate)}` : ""}${via ? ` · ${via}` : ""}${filled ? " ✓" : ""}`, () => { postopUi[c.id] = k; draw(); }, `bt-tab${f?.status === "done" ? " done" : ""}`); b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(k === cur)); tabs.append(b); }
    box.append(tabs, postopStageForm(c, cur, draw));
  };
  draw(); return box;
}
function postopStageForm(c, key, redraw) {
  const [, label] = POSTOP_STAGES.find(s => s[0] === key), st = structuredClone(c.postopStages?.[key] || postopBlank()), form = el("form", undefined, "bt-form postop-stage"), status = el("p", "", "data-message"); status.setAttribute("role", "status");
  const say = (t, bad) => { status.textContent = t; status.classList.toggle("warning", !!bad); };
  // ۱. آزمایش‌ها: مثل برگهٔ آزمایشگاه (آزمایش، نتیجه، واحد، محدودهٔ مرجع، وضعیت)
  const labs = el("fieldset", undefined, "bt-section lab-sheet-box"); labs.append(el("legend", `برگهٔ آزمایش ${label}`));
  const rule = LAB_RULE[key] || "optional", surg = demo.state.surgeries.filter(x => x.caseId === c.id && x.status === "completed").at(-1), surgDay = surg?.actualDate || surg?.date || "";
  const docs = typeof intake === "object" ? intake.docsFor(c.id).filter(d => d.docType === "blood") : [], preDocs = docs.filter(d => !surgDay || String(d.receivedAt || "").slice(0, 10) <= surgDay), postDocs = docs.filter(d => surgDay && String(d.receivedAt || "").slice(0, 10) > surgDay);
  const docLinks = list => { const w = el("div", undefined, "postop-files"); for (const d of list) { const url = d.fileId ? `/api/files/get?id=${encodeURIComponent(d.fileId)}` : d.remoteId ? `/api/integrations/site/file?id=${encodeURIComponent(d.remoteId)}` : ""; if (url) w.append(action(`${d.fileName || "آزمایش"} · ${jalaliText(String(d.receivedAt || "").slice(0, 10))}`, () => window.open(url, "_blank", "noopener"), "text-button")); } return w; };
  if (rule === "preop") { labs.append(el("p", "مکمل‌های این مرحله بر اساس آزمایش قبل عمل نوشته می‌شود.", "data-message")); labs.append(preDocs.length ? docLinks(preDocs) : el("p", "آزمایش قبل عملی در پرونده بارگذاری نشده است.", "muted")); }
  if (rule === "required") labs.append(el("p", `در این مرحله آزمایش تازه لازم است: پشتیبان بارگذاری کند یا بیمار از سایت بفرستد؛ نسخهٔ مکمل بر اساس همین آزمایش نوشته می‌شود.${postDocs.length ? ` (${faDigits(postDocs.length)} آزمایش از سایت رسیده)` : ""}`, `data-message${postDocs.length || st.files.length ? "" : " warning"}`), docLinks(postDocs));
  if (rule === "optional") labs.append(el("p", "آزمایش در این مرحله الزامی نیست؛ اگر انجام شده، نتیجه‌ها را وارد کنید.", "muted"));
  const sheet = el("table", undefined, "lab-sheet"), sh = el("thead"), shr = el("tr"), sb = el("tbody"); for (const h of ["آزمایش", "نتیجه", "واحد", "محدودهٔ مرجع", "وضعیت"]) shr.append(el("th", h)); sh.append(shr); sheet.append(sh, sb);
  st.labResults ||= {}; const resIn = {};
  for (const [name, unit, ref, lo, hi] of POSTOP_LAB_SHEET) { const tr = el("tr"), i = el("input"), flag = el("td", "", "lab-flag"); i.inputMode = "decimal"; i.maxLength = 12; i.value = st.labResults[name] || ""; i.setAttribute("aria-label", `نتیجهٔ ${name}`);
    const mark = () => { const v = Number(faToEn(i.value)); flag.textContent = !i.value ? "" : !Number.isFinite(v) ? "" : (lo != null && v < lo) ? "پایین" : (hi != null && v > hi) ? "بالا" : "طبیعی"; flag.className = `lab-flag ${flag.textContent === "طبیعی" ? "ok" : flag.textContent ? "bad" : ""}`; tr.classList.toggle("has-value", !!i.value); };
    i.addEventListener("input", mark); mark(); resIn[name] = i; const vtd = el("td"); vtd.append(i); tr.append(el("td", name, "lab-name"), vtd, el("td", unit, "lab-unit"), el("td", ref, "lab-ref"), flag); sb.append(tr); }
  const labNote = el("textarea"); labNote.maxLength = 1000; labNote.rows = 2; labNote.value = st.labNote; labNote.setAttribute("aria-label", "توضیح آزمایش");
  const files = el("div", undefined, "postop-files"), drawFiles = () => { files.replaceChildren(...st.files.map(f => action(f.name, () => window.open(`/api/files/get?id=${encodeURIComponent(f.id)}`, "_blank", "noopener"), "text-button"))); };
  const up = el("input"); up.type = "file"; up.accept = ".pdf,image/*"; up.setAttribute("aria-label", "بارگذاری برگهٔ آزمایش"); up.className = "preop-upload";
  up.addEventListener("change", async () => { const f = up.files[0]; if (!f) return; try { const id = await uploadPatientFile(f); st.files.push({ id, name: f.name.slice(0, 120), at: new Date().toISOString() }); drawFiles(); say("برگهٔ آزمایش بارگذاری شد؛ برای ماندن در پرونده «ثبت مرحله» را بزنید."); } catch (e) { say(e.message, true); } });
  const upl = el("label", undefined, "text-button preop-upload-label"); upl.append(document.createTextNode("بارگذاری برگهٔ آزمایش"), up); drawFiles();
  const sw = el("div", undefined, "lab-sheet-wrap"); sw.append(sheet); labs.append(sw, labelled("توضیح آزمایش", labNote, true), upl, files);
  const lg = { querySelectorAll: () => Object.entries(resIn).filter(([, i]) => i.value.trim()).map(([n]) => ({ value: n })) };
  // وزن همین ویزیت (برای نمودار روند کاهش وزن)
  const wv = el("input"); wv.inputMode = "decimal"; wv.placeholder = "کیلو"; wv.value = (c.weights || []).find(x => x.stage === key)?.weight || ""; wv.setAttribute("aria-label", `وزن در ویزیت ${label}`); labs.append(labelled(`وزن در ویزیت ${label}`, wv));
  // ۲. نسخه
  const rx = el("fieldset", undefined, "bt-section"), table = el("table", undefined, "bt-table rx-table"), tb = el("tbody"), hr = el("tr"); rx.append(el("legend", "نسخه"));
  for (const h of ["نام دارو", "دوز", "تعداد", ""]) hr.append(el("th", h)); const th = el("thead"); th.append(hr); table.append(th, tb);
  const rxRow = r => { const tr = el("tr"), cells = [["name", 80, "نام دارو"], ["dose", 40, "دوز"], ["count", 10, "تعداد"]].map(([k, max, t]) => { const td = el("td"), i = textInput(r[k], max); i.setAttribute("aria-label", t); i.addEventListener("input", () => { r[k] = i.value; }); td.append(i); return td; });
    const del = el("td"); del.append(action("حذف", () => { st.rx.splice(st.rx.indexOf(r), 1); tr.remove(); }, "text-button")); tr.append(...cells, del); tb.append(tr); };
  st.rx.forEach(rxRow); rx.append(el("div", undefined, "bt-table-scroll")); rx.lastChild.append(table);
  rx.append(action("ردیف دارو", () => { const r = { name: "", dose: "", count: "" }; st.rx.push(r); rxRow(r); }, "text-button"));
  // ۳. نظر پزشک (همان «نظر جراح در هر مرحله» در تب پزشک)
  const op = el("fieldset", undefined, "bt-section"), opinion = el("textarea"); opinion.maxLength = 1000; opinion.rows = 3; opinion.value = st.opinion; op.append(el("legend", "نظر پزشک"), labelled(`نظر پزشک در ویزیت ${label}`, opinion, true));
  const notes = (c.surgeonNotes || []).filter(n => n.stage === label); if (notes.length) op.append(dataTable(["تاریخ", "نظر", "ثبت‌کننده"], notes.slice().reverse().map(n => [timestamp(n.at), n.text, n.by || "—"]), ""));
  // ۴. هماهنگی بخش‌ها
  const co = el("fieldset", undefined, "bt-section"), unit = el("select"), msg = textInput("", 200); co.append(el("legend", "هماهنگی پذیرش، تغذیه و پشتیبانی"), el("small", "پیام به هر بخش در «ارجاع بین بخش‌ها» و کارهای همان بخش دیده می‌شود."));
  const sent = (st.mentions || []).map(id => deptReferrals().find(r => r.id === id)).filter(Boolean);
  if (sent.length) co.append(dataTable(["از", "به", "پیام", "تاریخ", "وضعیت"], sent.map(r => [units[r.from], units[r.to], r.note || r.reason, timestamp(r.at), r.status === "open" ? "باز" : `انجام شد${r.result ? ` · ${r.result}` : ""}`]), ""));
  options(unit, POSTOP_UNITS.map(([id, name]) => ({ id, name })), POSTOP_UNITS.find(([id]) => id !== refMyUnit())[0]); unit.setAttribute("aria-label", "بخش مقصد"); msg.placeholder = "مثلاً: جواب آزمایش آمد، ویزیت تغذیه هماهنگ شود"; msg.setAttribute("aria-label", "پیام هماهنگی");
  const send = action("ارسال به بخش", () => { try { if (!msg.value.trim()) throw new Error("پیام را بنویسید."); const me = refMyUnit(), from = me && me !== unit.value ? me : unit.value === "support" ? "reception" : "support";
    const r = addDeptReferral({ from, to: unit.value, personId: c.personId, reason: `ویزیت بعد عمل · ${label}`, note: msg.value }); const saved = (c.postopStages ||= {})[key] ||= postopBlank(); (saved.mentions ||= []).push(r.id); st.mentions = saved.mentions;
    if (typeof storeSoon === "function") storeSoon(); redraw(); } catch (e) { say(e.message, true); } }, "text-button");
  const row = el("div", undefined, "postop-mention"); row.append(unit, msg, send); co.append(row);
  form.append(labs, rx, op, co);
  const bar = el("div", undefined, "bt-actions cc-actions"), save = el("button", "ثبت مرحله", "refresh-button"); save.type = "submit"; bar.append(save); form.append(bar, status);
  form.addEventListener("submit", e => { e.preventDefault(); try {
    if ((LAB_RULE[key] || "") === "required" && st.rx.some(r => r.dose || r.count) && !Object.values(resIn).some(i => i.value.trim()) && !st.files.length && !postDocs.length) throw new Error("در این مرحله پیش از نوشتن نسخهٔ مکمل، آزمایش تازه را بارگذاری یا نتیجه‌ها را وارد کنید.");
    const by = typeof staffName === "function" ? staffName(internal.me) : "", at = new Date().toISOString(), text = opinion.value.trim();
    const prev = c.postopStages?.[key];
    (c.postopStages ||= {})[key] = { ...st, labs: [...lg.querySelectorAll()].map(i => i.value), labResults: Object.fromEntries(Object.entries(resIn).map(([n, i]) => [n, faToEn(i.value).trim()]).filter(([, v]) => v)), labNote: labNote.value.trim(), rx: st.rx.filter(r => r.name.trim()).map(r => ({ name: r.name.trim(), dose: r.dose.trim(), count: r.count.trim() })), opinion: text, mentions: prev?.mentions || st.mentions || [], by, at };
    if (text && text !== prev?.opinion) (c.surgeonNotes ||= []).push({ at, by, stage: label, text, result: "" });
    { const W = Number(faToEn(wv.value || "").replace(/[^\d.]/g, "")); if (W) { if (!(W > 35 && W < 350)) throw new Error("وزن معتبر نیست."); c.weights = (c.weights || []).filter(x => x.stage !== key); c.weights.push({ stage: key, date: todayISO, weight: W, by }); } }
    c.history?.push({ at, text: `ویزیت بعد عمل ${label} ثبت شد${by ? ` · ${by}` : ""}` });
    if (typeof storeSoon === "function") storeSoon(); redraw(); const m = document.querySelector(`.postop-stages[data-case-id="${c.id}"] .postop-stage [role=status]`); if (m) m.textContent = `ویزیت ${label} ثبت شد.`;
  } catch (err) { say(err.message, true); } });
  return form;
}
// جای نمایش: پروندهٔ پشتیبانی (پیگیری ویزیت)، تب جراح در «نظر پزشکان»، و نقشهٔ راه پروندهٔ بیمار.
supportCaseDetail = (orig => (card, template) => { const root = orig(card, template), c = demo.state.cases.find(x => x.id === card.caseId); if (c) (root.querySelector(".support-contact-history") || root.lastChild).before(postopStagesBox(c)); return root; })(supportCaseDetail);
sectionForm = (orig => (c, key) => { const f = orig(c, key); if (key !== "surgeon" || !demo.state.surgeries.some(s => s.caseId === c.id && s.status === "completed")) return f; const w = el("div"); w.append(f, postopStagesBox(c)); return w; })(sectionForm);
// خلاصهٔ فقط‌خواندنی برای نقشهٔ راه پرونده (ثبت در «پیگیری ویزیت» و تب جراح انجام می‌شود).
function postopStagesSummary(c) {
  const box = el("section", undefined, "postop-stages"); box.append(el("h4", "ویزیت‌های بعد عمل"));
  box.append(dataTable(["مرحله", "موعد", "آزمایش‌ها", "نسخه", "نظر پزشک", "هماهنگی"], POSTOP_STAGES.map(([k, label, fu]) => { const f = postopFollowup(c, fu), st = c.postopStages?.[k], refs = (st?.mentions || []).map(id => deptReferrals().find(r => r.id === id)).filter(Boolean);
    return [label, f ? `${dayLabel(f.dueDate)}${f.status === "done" ? " · انجام شد" : ""}` : "—", st?.labs?.length ? `${st.labs.join("، ")}${st.files?.length ? ` · ${faDigits(st.files.length)} فایل` : ""}` : "—", st?.rx?.some(r => r.dose || r.count) ? st.rx.filter(r => r.dose || r.count).map(r => `${r.name} ${r.dose}${r.count ? ` ×${r.count}` : ""}`).join("؛ ") : "—", st?.opinion || "—", refs.length ? `${faDigits(refs.filter(r => r.status === "open").length)} باز از ${faDigits(refs.length)}` : "—"]; }), ""));
  return box;
}
buildPatientRoadmap = (orig => c => { const root = orig(c), sec = [...root.querySelectorAll(".roadmap-block")].find(s => s.querySelector("h3")?.textContent.startsWith("۷.")), sc = patientCases(c).find(x => x.service === "surgery");
  if (sec && sc && demo.state.surgeries.some(s => s.caseId === sc.id && s.status === "completed")) { sec.classList.add("roadmap-wide"); sec.append(postopStagesSummary(sc)); } return root; })(buildPatientRoadmap);
// مسیر روشن ثبت ویزیت بعد عمل: از هر جا (پرونده، کارهای من) مستقیم به همان مرحله در «پیگیری ویزیت».
function openPostopStage(caseId, key) {
  if (key) postopUi[caseId] = key;
  navigateToView("supportvisits"); const o = byId("support-board-owner"); if (o) o.value = "all";
  supportBoardState.queue = "all"; supportBoardState.open = caseId; renderVisitBoard();
  setTimeout(() => document.querySelector(`#view-supportvisits .postop-stages[data-case-id="${caseId}"]`)?.scrollIntoView({ block: "start" }), 30);
}
postopStagesSummary = (orig => c => { const box = orig(c), rows = box.querySelectorAll("tbody tr");
  POSTOP_STAGES.forEach(([k], i) => { const tr = rows[i]; if (!tr || tr.querySelector(".bt-empty")) return; const td = el("td"); td.append(action("ثبت این مرحله", () => openPostopStage(c.id, k), "text-button")); tr.append(td); });
  box.querySelector("thead tr")?.append(el("th", "")); box.querySelector("h4").after(action("ثبت ویزیت بعد عمل (آزمایش، نسخه، نظر پزشک)", () => openPostopStage(c.id), "refresh-button postop-open")); return box; })(postopStagesSummary);
// «رفتن به بخش» در نقشهٔ راه: هر بخش با شمارهٔ خودش، با همین بیمار باز می‌شود (قبلاً بخش ۷ به‌خاطر کلمهٔ «عمل» به هماهنگی عمل می‌رفت).
{
  const rc = () => demo.state.cases.find(x => x.id === roadmapCaseId), of = svc => { const c = rc(); return c && (c.service === svc ? c : patientCases(c).find(x => x.service === svc)); };
  roadmapTargets.splice(0, roadmapTargets.length,
    [/^۱\./, () => { const c = rc(), l = c && (demo.state.leads.filter(x => x.personId === c.personId && x.service === c.service).at(-1) || demo.state.leads.filter(x => x.personId === c.personId).at(-1)); if (l) openOperatorLead(l, "patientfiles"); else navigateToView("saleswork"); }],
    [/^۲\./, () => { const c = rc(), a = c && demo.state.appointments.filter(x => x.personId === c.personId).sort((x, y) => x.date.localeCompare(y.date)).at(-1); navigateToView("appointments"); if (a) { bookingState.day = a.date; bookingState.month = jalaliMonthStart(a.date); byId("demo-date").value = a.date; } renderBooking(); }],
    [/^۳\./, () => openDoctorCase(roadmapCaseId, "surgeon")],
    [/^۴\./, () => openDoctorCase(roadmapCaseId, "surgeon")],
    [/^۵\./, () => { const a = of("ampoule"); if (a) ampState.open = a.id; navigateToView("ampoulefile"); renderAmpouleFile(); }],
    [/^۶\./, () => openUnifiedRoom(of("surgery")?.id || roadmapCaseId)],
    [/^۷\./, () => openPostopStage(of("surgery")?.id || roadmapCaseId)],
    [/زیبایی/, () => navigateToView("beautycalls")]);
}
