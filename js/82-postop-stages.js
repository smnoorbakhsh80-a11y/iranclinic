"use strict";
// ویزیت‌های بعد عمل (۲ هفته تا یک سال): هر مرحله جای جدا دارد برای آزمایش‌ها و جواب آن، نسخه (مثل برگهٔ نسخهٔ مطب: نام دارو، دوز، تعداد)،
// نظر پزشک، و هماهنگی پذیرش، تغذیه و پشتیبانی. هر هماهنگی یک «ارجاع بین بخش‌ها» است و در کارهای همان بخش و زنگ اعلان دیده می‌شود.
const POSTOP_STAGES = [["2w", "۲ هفته بعد عمل", "ویزیت دو هفته"], ["6w", "۱.۵ ماه", "ویزیت یک‌ونیم ماه"], ["3m", "۳ ماه", "ویزیت سه ماه"], ["6m", "۶ ماه", "ویزیت شش ماه"], ["9m", "۹ ماه", "ویزیت نه ماه"], ["12m", "یک سال", "ویزیت یک‌سال"]];
const POSTOP_LABS = ["CBC", "فریتین و آهن", "ویتامین D", "ویتامین B12", "فولیک اسید", "آلبومین و پروتئین", "کلسیم و PTH", "قند ناشتا / HbA1c", "چربی خون", "TSH", "آنزیم‌های کبدی", "کراتینین"];
// داروهای چاپی برگهٔ نسخهٔ مطب؛ دوز و تعداد را پزشک در هر مرحله می‌نویسد.
const POSTOP_RX = ["Tab multi vitamin mineral nextyle+ lutein", "Pearl vit D 50000", "Amp nurobion", "Cap omega 3 1000 golden seas", "Tab calcitrate Eurovital"];
const POSTOP_RX_FA = [
  "قرص مولتی‌ویتامین و مواد معدنی نکستایل + لوتئین",
  "پرل ویتامین دی ۵۰٬۰۰۰",
  "آمپول نوروبیون",
  "کپسول امگا ۳ ۱۰۰۰ گلدن سیز",
  "قرص کلسی‌سیترات یوروویتال",
];

// برگهٔ آزمایش: [نام، واحد، محدودهٔ مرجع برگهٔ آزمایشگاه ساره، نوع ورودی اختیاری]
// Reference intervals transcribed from the supplied Sareh report; the patient's own report takes precedence.
const POSTOP_LAB_SHEET = [
  ["هموگلوبین (Hb)", "g/dL", "12.1–15.1"], ["RBC", "10⁶/µL", "4.2–5.4"],
  ["MCV", "fL", "77–96"], ["MCHC", "g/dL", "30–38"], ["RDW-CV", "", "11–14.5"],
  ["ESR (1h)", "mm/h", "0–20"], ["CRP", "mg/L", "در برگهٔ مرجع درج نشده", "text"],
  ["فریتین", "ng/mL", "20–110"], ["آهن سرم", "µg/dL", "39–149"],
  ["ویتامین D", "ng/mL", "30–70 (کافی)"], ["ویتامین B12", "pg/mL", "211–911"],
  ["فولیک اسید", "ng/mL", "در برگهٔ مرجع درج نشده"], ["آلبومین", "g/dL", "3.5–5"],
  ["کلسیم", "mg/dL", "8.5–10.5"], ["Magnesium", "mg/dL", "1.8–2.6"], ["Zinc", "µg/dL", "77–114"],
  ["PTH", "pg/mL", "سرم 18.5–88.0؛ پلاسما 18.4–80.1"], ["قند ناشتا (FBS)", "mg/dL", "70–115"],
  ["HbA1c", "%", "< 5.6"], ["کلسترول تام", "mg/dL", "< 200"], ["تری‌گلیسرید", "mg/dL", "< 200"],
  ["HDL", "mg/dL", "کم‌خطر >65؛ مرزی 45–65؛ پرخطر <45"], ["TSH", "µIU/mL", "0.4–5"],
  ["ALT", "U/L", "< 32"], ["AST", "U/L", "< 31"], ["کراتینین", "mg/dL", "0.6–1.3"],
];
function labResultFields(root, saved = {}) {
  const table = el("table", undefined, "lab-sheet"), head = table.createTHead().insertRow(), body = table.createTBody(), fields = {};
  for (const h of ["آزمایش", "نتیجه", "واحد", "محدودهٔ مرجع"]) head.append(el("th", h));
  for (const [name, unit, reference, kind] of POSTOP_LAB_SHEET) {
    const row = body.insertRow(), input = el("input"), cell = el("td"), ref = el("td", reference, "lab-ref");
    input.inputMode = kind || "decimal"; input.maxLength = 40; input.value = saved[name] ?? "";
    input.setAttribute("aria-label", `نتیجهٔ ${name}`); ref.dir = "auto";
    const mark = () => row.classList.toggle("has-value", Boolean(input.value.trim()));
    input.addEventListener("input", mark); mark(); fields[name] = input; cell.append(input);
    row.append(el("td", name, "lab-name"), cell, el("td", unit, "lab-unit"), ref);
  }
  const wrap = el("div", undefined, "lab-sheet-wrap"); wrap.append(table);
  root.append(el("small", "مرجع: برگهٔ آزمایشگاه ساره. برای تفسیر، بازهٔ مرجع خود بیمار ملاک است.", "muted"), wrap);
  return () => ({ ...saved, ...Object.fromEntries(Object.entries(fields).map(([name, input]) => [name, faToEn(input.value).trim()])) });
}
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
  const expected = el("textarea"); expected.rows = 2; expected.maxLength = 500; expected.setAttribute("aria-label", "مدارک مورد انتظار این مرحله");
  expected.value = st.expectedDocuments || "";
  expected.placeholder = "مثلاً برگهٔ آزمایش، نسخه یا گزارش ویزیت";
  labs.append(labelled("مدارک مورد انتظار این مرحله", expected, true));
  const readLabs = labResultFields(labs, st.labResults);
  const labNote = el("textarea"); labNote.maxLength = 1000; labNote.rows = 2; labNote.value = st.labNote; labNote.setAttribute("aria-label", "توضیح آزمایش");
  const files = el("div", undefined, "postop-files"), drawFiles = () => { files.replaceChildren(...st.files.map(f => action(f.name, () => window.open(`/api/files/get?id=${encodeURIComponent(f.id)}`, "_blank", "noopener"), "text-button"))); };
  const up = el("input"); up.type = "file"; up.accept = ".pdf,image/*"; up.setAttribute("aria-label", "بارگذاری برگهٔ آزمایش"); up.className = "preop-upload";
  up.addEventListener("change", async () => { const f = up.files[0]; if (!f) return; try { const id = await uploadPatientFile(f); st.files.push({ id, name: f.name.slice(0, 120), at: new Date().toISOString() }); drawFiles(); say("برگهٔ آزمایش بارگذاری شد؛ برای ماندن در پرونده «ثبت مرحله» را بزنید."); } catch (e) { say(e.message, true); } });
  const upl = el("label", undefined, "text-button preop-upload-label"); upl.append(document.createTextNode("بارگذاری برگهٔ آزمایش"), up); drawFiles();
  labs.append(labelled("توضیح آزمایش", labNote, true), upl, files);
  // وزن همین ویزیت (برای نمودار روند کاهش وزن)
  const wv = el("input"); wv.inputMode = "decimal"; wv.placeholder = "کیلو"; wv.value = (c.weights || []).find(x => x.stage === key)?.weight || ""; wv.setAttribute("aria-label", `وزن در ویزیت ${label}`); labs.append(labelled(`وزن در ویزیت ${label}`, wv));
  // ۲. نسخه
  const rx = el("fieldset", undefined, "bt-section"), table = el("table", undefined, "bt-table rx-table"), tb = el("tbody"), hr = el("tr"); rx.append(el("legend", "نسخه"));
  for (const h of ["نام دارو", "دوز", "تعداد", ""]) hr.append(el("th", h)); const th = el("thead"); th.append(hr); table.append(th, tb);
  const rxRow = r => { const tr = el("tr"), cells = [["name", 80, "نام دارو"], ["dose", 40, "دوز"], ["count", 10, "تعداد"]].map(([k, max, t]) => { const td = el("td"), i = textInput(r[k], max); i.setAttribute("aria-label", t); i.addEventListener("input", () => { r[k] = i.value; }); td.append(i); if (k === "name") {
      const fa = el("small", "", "rx-persian");
      const translate = () => { fa.textContent = POSTOP_RX_FA[POSTOP_RX.findIndex(n => n.toLowerCase() === i.value.trim().toLowerCase())] || ""; };
      i.addEventListener("input", translate); translate(); td.append(fa);
    } return td; });
    const del = el("td"); del.append(action("حذف", () => { st.rx.splice(st.rx.indexOf(r), 1); tr.remove(); }, "text-button")); tr.append(...cells, del); tb.append(tr); };
  st.rx.forEach(rxRow); rx.append(el("div", undefined, "bt-table-scroll")); rx.lastChild.append(table);
  rx.append(action("ردیف دارو", () => { const r = { name: "", dose: "", count: "" }; st.rx.push(r); rxRow(r); }, "text-button"));
  // ۳. نظر پزشک (همان «نظر جراح در هر مرحله» در تب پزشک)
  const op = el("fieldset", undefined, "bt-section"), opinion = el("textarea"); opinion.maxLength = 1000; opinion.rows = 3; opinion.value = st.opinion; op.append(el("legend", "نظر پزشک"), labelled(`نظر پزشک در ویزیت ${label}`, opinion, true));
  const notes = (c.surgeonNotes || []).filter(n => n.stage === label); if (notes.length) op.append(dataTable(["تاریخ", "نظر", "ثبت‌کننده"], notes.slice().reverse().map(n => [timestamp(n.at), n.text, n.by || "—"]), ""));
  // ۴. هماهنگی بخش‌ها
  const co = el("fieldset", undefined, "bt-section"), recipient = el("select"), msg = textInput("", 200);
  co.append(el("legend", "هماهنگی پذیرش، تغذیه و پشتیبانی"));
  const colleagues = staff.filter(p => p.id !== internal.me && POSTOP_UNITS.some(([id]) => id === p.unit));
  options(recipient, [{ id:"", name:"انتخاب همکار" }, ...colleagues.map(p => ({id:p.id,name:p.name}))], "");
  recipient.setAttribute("aria-label", "همکار مقصد");
  msg.setAttribute("aria-label", "پیام هماهنگی");
  const send = action("ارسال به همکار", () => { try {
    const target = colleagues.find(p => p.id === recipient.value);
    if (!target || !msg.value.trim()) throw Error("همکار را انتخاب کنید و پیام را بنویسید.");
    const r = addDeptReferral({ from: refMyUnit(), to: target.unit, assignee: target.id, personId: c.personId, reason: `ویزیت بعد عمل · ${label}`, note: msg.value });
    const saved = (c.postopStages ||= {})[key] ||= postopBlank();
    (saved.mentions ||= []).push(r.id); st.mentions = saved.mentions;
    storeSoon(); msg.value = ""; showMessages(); say("پیام ثبت شد.");
  } catch (e) { say(e.message, true); } }, "text-button");
  const row = el("div", undefined, "postop-mention"), history = el("div", undefined, "postop-history");
  const showMessages = () => {
    const sent = (st.mentions || []).map(id => deptReferrals().find(r => r.id === id)).filter(Boolean).reverse();
    history.replaceChildren(...sent.map(r => {
      const entry = el("article", undefined, "panel");
      entry.append(el("strong", `${r.by || units[r.from]} به ${r.assignee ? staffName(r.assignee) : units[r.to]}`), el("small", timestamp(r.at)), el("p", r.note || r.reason));
      if (r.result) entry.append(el("p", `${r.doneBy || units[r.to]} · ${r.result}`));
      return entry;
    }));
  };
  row.append(recipient, msg, send); co.append(row, history); showMessages();
  form.append(labs, rx, op, co);
  const bar = el("div", undefined, "bt-actions cc-actions"), save = el("button", "ثبت مرحله", "refresh-button"); save.type = "submit"; bar.append(save); form.append(bar, status);
  form.addEventListener("submit", e => { e.preventDefault(); try {
    const resultValues = readLabs();
    if ((LAB_RULE[key] || "") === "required" && st.rx.some(r => r.dose || r.count) && !Object.values(resultValues).some(v => String(v).trim()) && !st.files.length && !postDocs.length) throw new Error("در این مرحله پیش از نوشتن نسخهٔ مکمل، آزمایش تازه را بارگذاری یا نتیجه‌ها را وارد کنید.");
    const by = typeof staffName === "function" ? staffName(internal.me) : "", at = new Date().toISOString(), text = opinion.value.trim();
    const prev = c.postopStages?.[key];
    const labResults = Object.fromEntries(Object.entries(resultValues).filter(([, v]) => v));
    const legacyLabs = (st.labs || []).filter(name => !POSTOP_LAB_SHEET.some(([key]) => key === name));
    (c.postopStages ||= {})[key] = { ...st, labs: [...new Set([...legacyLabs, ...Object.keys(labResults)])], labResults, labNote: labNote.value.trim(), expectedDocuments: expected.value.trim(), rx: st.rx.filter(r => r.name.trim()).map(r => ({ name: r.name.trim(), dose: r.dose.trim(), count: r.count.trim() })), opinion: text, mentions: prev?.mentions || st.mentions || [], by, at };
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
