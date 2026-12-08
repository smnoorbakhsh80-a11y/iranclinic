"use strict";
// خواسته‌های پشتیبانی (۱۴۰۵/۰۹/۱۷): مدارک مورد انتظار هر مرحله، چند گزارش در پرونده با منشن، هپی‌کال با امتیاز و نتیجه.

// ── رفع باگ ذخیره‌سازی: مجموعه‌هایی که دیرهنگام ساخته می‌شدند باید پیش از دریافت از سرور وجود داشته باشند،
// وگرنه storeApply ثبت‌های ذخیره‌شده‌شان را کنار می‌گذارد (ارجاع بین بخش‌ها، جلسهٔ گروهی، تماس پشتیبانی، منشن و…).
// این فایل پیش از 64-store بارگذاری می‌شود. هر مجموعهٔ تازهٔ demo.state یا internal را همین‌جا اضافه کنید.
for (const k of ["beautyPhotos", "deptReferrals", "discountRequests", "importLinks", "plannedSessions", "postopContacts", "financeRequests", "caseReports", "stageDocPlans"]) demo.state[k] ||= [];
for (const k of ["beautyRepeatDone", "groupSessionTimes", "myAgenda", "siteImportKeys", "attendance", "overviewTargets", "surgeryDayHospitals"]) demo.state[k] ||= {};
internal.mentions ||= [];

const saId = p => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const saSave = () => { if (typeof storeSoon === "function") storeSoon(); };
const saStatus = () => { const p = el("p", "", "data-message"); p.setAttribute("role", "status"); return p; };
const saSay = (p, text, bad) => { p.textContent = text; p.classList.toggle("warning", !!bad); };
const saSection = (title, hint) => { const s = el("section", undefined, "panel sa-box"); s.append(el("h3", title)); if (hint) s.append(el("p", hint, "muted")); return s; };

// ── ۲. گزارش‌های پرونده: هر تعداد، با نام و زمان؛ «@» یا دکمهٔ «منشن» برای خبر کردن همکار ─────────────
const REPORT_KINDS = ["گزارش پشتیبانی", "علائم و مشکل بیمار", "تغذیه", "پیگیری لازم", "سایر"];
function caseReportsBox(c) {
  const box = saSection("گزارش‌های پرونده", "هر تعداد گزارش ثبت کنید. با نوشتن «@» یا دکمهٔ «منشن»، همکار اعلان می‌گیرد.");
  const list = el("ol", undefined, "sa-reports"), kind = el("select"), text = el("textarea"), status = saStatus();
  options(kind, REPORT_KINDS); kind.setAttribute("aria-label", "نوع گزارش"); text.maxLength = 1000; text.rows = 3; text.setAttribute("aria-label", "متن گزارش");
  const draw = () => {
    const legacy = demo.state.cases.filter(k => k.personId === c.personId).flatMap(k =>
      (k.staffReports || []).map(r => ({ ...r, kind: "گزارش پرونده", by: staffName(r.by) })));
    const reports = demo.state.caseReports.filter(r => r.personId === c.personId);
    const rows = [...new Map([...legacy, ...reports].map(r => [JSON.stringify([r.at, r.by, r.text]), r])).values()]
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));
    list.replaceChildren(...rows.map(r => { const li = el("li"); li.append(el("strong", r.kind), el("small", ` · ${r.by} · ${timestamp(r.at)}`, "muted"), el("p", r.text)); return li; }));
    if (!rows.length) list.append(el("li", "هنوز گزارشی ثبت نشده.", "muted"));
  };
  const add = action("ثبت گزارش", () => {
    const v = text.value.trim(); if (!v) return saSay(status, "متن گزارش را بنویسید.", true);
    demo.state.caseReports.push({ id: saId("rep"), caseId: c.id, personId: c.personId, kind: kind.value, text: v, by: staffName(internal.me), at: demo.now() });
    text.value = ""; saSave(); draw(); saSay(status, "گزارش ثبت شد.");
  });
  box.append(labelled("نوع گزارش", kind), labelled("متن گزارش", text, true), add, status, list); draw(); return box;
}

// ── ۳. هپی‌کال: نتیجه، امتیاز ۰ تا ۱۰ (همان NPS)، ارجاع و نتیجهٔ ارجاع ─────────────
const NPS_HELP = "NPS (شاخص توصیهٔ کلینیک): از بیمار می‌پرسیم «از ۰ تا ۱۰ چقدر کلینیک را به دوستانتان پیشنهاد می‌کنید؟». ۹ و ۱۰ = مروج (راضی که معرفی می‌کند)، ۷ و ۸ = خنثی، ۰ تا ۶ = منتقد (ناراضی). NPS = درصد مروج‌ها منهای درصد منتقدها؛ از ۱۰۰- تا ۱۰۰+. بالای ۵۰ خوب است و منفی یعنی ناراضی‌ها بیشترند.";
const HC_RESULTS = ["راضی بود", "پیشنهاد یا انتقاد داشت", "نارضایتی دارد", "پاسخ نداد", "تماس دوباره لازم است"];
const HC_REFERRALS = [["", "ارجاع ندارد"], ["beauty", "ارجاع به زیبایی"]]; // مقصدهای مجاز ارجاع در مدل: زیبایی و پشتیبانی
const hcScore = v => { const t = normalizeDigits(String(v || "")).trim(); if (!t) return null; const n = Number(t); if (!Number.isInteger(n) || n < 0 || n > 10) throw Error("امتیاز رضایت عددی از ۰ تا ۱۰ است."); return n; };
// امتیاز در همان فهرست NPS باشگاه می‌نشیند؛ عمداً recordNps صدا زده نمی‌شود تا از یک تماس تلفنی پیامک خودکار به بیمار نرود.
function hcAfterSave(contact, personId, score, to) {
  if (score !== null) { contact.score = score; if (typeof club === "object") club.data.nps.push({ personId, score, date: todayISO, via: "happycall" }); }
  if (to) { contact.referral = to; try { demo.refer(personId, to, `هپی‌کال · ${contact.by}`.slice(0, 60), contact.note || "", "surgery"); } catch (e) { contact.referralError = e.message; } }
}
const hcScoreInput = () => { const i = el("input"); i.inputMode = "numeric"; i.maxLength = 2; i.placeholder = "اختیاری"; return i; };
const hcReferralSelect = () => { const s = el("select"); options(s, HC_REFERRALS.map(([id, name]) => ({ id, name })), ""); return s; };
function happyCallBox(c) {
  const box = saSection("هپی‌کال", "تماس پیگیری رضایت. امتیاز ۰ تا ۱۰ همان سؤال NPS است و در گزارش پشتیبانی جمع می‌شود.");
  box.append(el("details", undefined, "nps-help")); box.lastChild.append(el("summary", "NPS چیست؟"), el("p", NPS_HELP));
  const res = el("select"), score = hcScoreInput(), ref = hcReferralSelect(), note = el("textarea"), status = saStatus(), table = el("div", undefined, "bt-table-scroll");
  options(res, [{ id: "", name: "انتخاب کنید" }, ...HC_RESULTS], ""); note.maxLength = 300; note.rows = 2;
  const draw = () => {
    const rows = demo.state.postopContacts.filter(x => x.kind === "happy" && (x.personId || demo.state.cases.find(k => k.id === x.caseId)?.personId) === c.personId).sort((a, b) => b.at.localeCompare(a.at));
    table.replaceChildren(dataTable(["تاریخ", "ثبت‌کننده", "نتیجه", "امتیاز", "شرح", "ارجاع", "نتیجهٔ ارجاع"], rows.map(x => {
      let outcome = x.referral ? x.referralResult || "" : "—";
      if (x.referral && !x.referralResult) { const wrap = el("span"), i = textInput("", 120); i.setAttribute("aria-label", "نتیجهٔ ارجاع"); wrap.append(i, action("ثبت نتیجه", () => { if (!i.value.trim()) return; x.referralResult = i.value.trim(); saSave(); draw(); }, "text-button")); outcome = wrap; }
      return [jalaliText(String(x.at).slice(0, 10)), x.by || x.owner || "—", x.result, x.score === undefined ? "—" : faDigits(x.score), x.note || "—", HC_REFERRALS.find(r => r[0] === (x.referral || ""))[1], outcome];
    }), "هپی‌کالی ثبت نشده."));
  };
  const save = action("ثبت هپی‌کال", () => {
    try {
      if (!res.value) throw Error("نتیجهٔ تماس را انتخاب کنید.");
      const s = hcScore(score.value), contact = { id: saId("hc"), caseId: c.id, personId: c.personId, kind: "happy", stage: "", owner: staffName(internal.me), result: res.value, note: note.value.trim(), nextDate: "", at: demo.now(), by: staffName(internal.me) };
      demo.state.postopContacts.push(contact); hcAfterSave(contact, c.personId, s, ref.value);
      res.value = ""; score.value = ""; ref.value = ""; note.value = ""; saSave(); draw(); saSay(status, contact.referralError ? `تماس ثبت شد، ولی ارجاع ثبت نشد: ${contact.referralError}` : "هپی‌کال ثبت شد.", !!contact.referralError);
    } catch (e) { saSay(status, e.message, true); }
  });
  const grid = el("div", undefined, "bt-grid"); grid.append(labelled("نتیجهٔ تماس", res), labelled("امتیاز رضایت (۰ تا ۱۰)", score), labelled("ارجاع", ref), labelled("شرح", note, true));
  box.append(grid, save, status, table); draw(); return box;
}

// ── ۱. مدارک مورد انتظار هر مرحلهٔ بعد عمل: انتخاب نوع، وضعیت دریافت و بارگذاری همان‌جا ─────────────
// پیش‌فرض فقط همان قاعدهٔ موجود آزمایش اجباری است (۳ و ۹ ماه)؛ بقیه را پشتیبان برای هر بیمار انتخاب می‌کند.
const SA_DOC_DEFAULT = { "ویزیت سه ماه": ["blood"], "ویزیت نه ماه": ["blood"] };
const saPlan = (caseId, stage) => demo.state.stageDocPlans.find(p => p.caseId === caseId && p.stage === stage)?.types ?? SA_DOC_DEFAULT[stage] ?? [];
function saSetPlan(caseId, stage, types) { const id = `sdp-${caseId}-${SV_STAGES.indexOf(stage)}`, p = demo.state.stageDocPlans.find(x => x.id === id); if (p) p.types = types; else demo.state.stageDocPlans.push({ id, caseId, stage, types }); }
const saDocs = (caseId, stage) => intake.data.docs.filter(d => d.caseId === caseId && d.stage === stage && d.status !== "rejected");
const saTypeName = id => intake.docTypes.find(t => t.id === id)?.name || id;
const saMissing = (caseId, stage) => saPlan(caseId, stage).filter(t => !saDocs(caseId, stage).some(d => d.docType === t));
function stageDocsBox(c) {
  const box = saSection("مدارک هر مرحله", "برای هر مرحله مشخص کنید چه مدرکی انتظار می‌رود؛ «مانده» یعنی هنوز بارگذاری نشده.");
  const body = el("div"), status = saStatus(), open = new Set();
  const draw = () => {
    body.replaceChildren();
    for (const stage of SV_STAGES) {
      const f = demo.state.followups.find(x => x.caseId === c.id && x.label === stage), plan = saPlan(c.id, stage), missing = saMissing(c.id, stage), docs = saDocs(c.id, stage);
      const d = el("details", undefined, "sa-stage"); d.dataset.stage = stage; d.open = open.has(stage); d.addEventListener("toggle", () => d.open ? open.add(stage) : open.delete(stage));
      const sum = el("summary"); sum.append(el("strong", stage), el("small", f ? ` · ${jalaliText(f.dueDate)}` : "", "muted"), " ",
        tagOf(!plan.length ? ["مدرکی تعیین نشده", "neutral"] : missing.length ? [`مانده: ${missing.map(saTypeName).join("، ")}`, f && f.dueDate <= todayISO ? "map-missing" : "cc-tag-due"] : ["کامل", "success"]));
      const checks = el("div", undefined, "bt-checks");
      for (const t of intake.docTypes) { const l = el("label", undefined, "bt-check"), i = el("input"); i.type = "checkbox"; i.value = t.id; i.checked = plan.includes(t.id); l.append(i, el("span", t.name)); checks.append(l);
        i.addEventListener("change", () => { saSetPlan(c.id, stage, [...checks.querySelectorAll("input:checked")].map(x => x.value)); saSave(); open.add(stage); draw(); }); }
      const files = el("ul", undefined, "sa-files"); for (const doc of docs) { const li = el("li"), url = fileUrl(doc), a = url ? el("a", doc.fileName || "فایل") : el("span", doc.fileName || "فایل"); if (url) { a.href = url; a.target = "_blank"; a.rel = "noopener"; } li.append(`${saTypeName(doc.docType)}: `, a); files.append(li); }
      const type = el("select"); options(type, intake.docTypes.map(t => ({ id: t.id, name: t.name })), missing[0] || intake.docTypes[0].id); type.setAttribute("aria-label", `نوع مدرک ${stage}`);
      const file = el("input"); file.type = "file"; file.accept = ".pdf,image/*"; file.setAttribute("aria-label", `فایل مدرک ${stage}`);
      file.addEventListener("change", async () => { const f2 = file.files[0]; if (!f2) return; try { const fileId = await uploadPatientFile(f2);
          intake.data.docs.push({ id: saId("doc"), remoteId: "", fileId, caseId: c.id, personId: c.personId, stage, docType: type.value, fileName: f2.name.slice(0, 120), mime: f2.type, size: f2.size, receivedAt: demo.now(), status: "approved", by: staffName(internal.me) });
          saSave(); open.add(stage); draw(); saSay(status, "مدرک ذخیره شد.");
        } catch (e) { saSay(status, e.message, true); } });
      const bar = el("div", undefined, "list-filters"); bar.append(type, file);
      d.append(sum, checks, files, bar); body.append(d);
    }
  };
  box.append(body, status); draw(); return box;
}

// ── جایگاه‌ها: برگهٔ «پشتیبانی» در پروندهٔ بیمار + همان بخش‌ها در پروندهٔ پشتیبانی ─────────────
const saBoxes = c => [caseReportsBox(c), happyCallBox(c), ...(c.service === "surgery" ? [stageDocsBox(c)] : [])];
buildPatientOverview = (orig => function (c) {
  const root = orig(c), tabs = root.querySelector(".bt-tab-row"), content = root.lastElementChild; if (!tabs || !content) return root;
  const b = action("پشتیبانی", () => { patientOverviewTab = "support"; renderCases(); }, "bt-tab"); b.setAttribute("aria-selected", String(patientOverviewTab === "support")); tabs.append(b);
  if (patientOverviewTab === "support") content.replaceChildren(...saBoxes(c));
  return root;
})(buildPatientOverview);

svRecord = (orig => function (c) {
  const rec = orig(c);
  // هپی‌کال در «ثبت تماس» موجود: با انتخاب نوع «هپی‌کال» امتیاز و ارجاع هم گرفته می‌شود.
  const save = [...rec.querySelectorAll("button")].find(b => b.textContent === "ثبت تماس"), kind = [...rec.querySelectorAll("select")].find(s => [...s.options].some(o => o.value === "happy"));
  if (save && kind) {
    const score = hcScoreInput(), ref = hcReferralSelect(), f1 = labelled("امتیاز رضایت (۰ تا ۱۰)", score), f2 = labelled("ارجاع", ref); f1.classList.add("sa-happy"); f2.classList.add("sa-happy");
    kind.closest("label, .bt-field").after(f1, f2); const sync = () => { f1.hidden = f2.hidden = kind.value !== "happy"; }; kind.addEventListener("change", sync); sync();
    let before = 0, value = null;
    save.addEventListener("click", e => { before = demo.state.postopContacts.length; try { value = kind.value === "happy" ? hcScore(score.value) : null; } catch (err) { e.stopImmediatePropagation(); message("support-board-status", err.message, true); } }, true);
    save.addEventListener("click", () => { if (demo.state.postopContacts.length <= before || kind.value !== "happy") return; const x = demo.state.postopContacts.at(-1); x.personId = c.personId; hcAfterSave(x, c.personId, value, ref.value); saSave(); });
  }
  const bar = rec.querySelector(".cc-actions");
  const extra = [caseReportsBox(c), stageDocsBox(c)]; if (bar) bar.before(...extra); else rec.append(...extra);
  return rec;
})(svRecord);

// امتیاز پایین هپی‌کال گم نشود: صف میز کار پشتیبانی و مدیر (۳۰ روز اخیر).
deskQueues = (orig => function () {
  const Q = orig();
  try { const since = new Date(Date.parse(`${todayISO}T12:00:00Z`) - 30 * 864e5).toISOString().slice(0, 10), n = demo.state.postopContacts.filter(x => x.kind === "happy" && x.score !== undefined && x.score <= 6 && String(x.at).slice(0, 10) >= since).length;
    if (n && (typeof canView !== "function" || canView("supportvisits"))) Q.push({ title: "هپی‌کال با امتیاز ۰ تا ۶", n, view: "supportvisits", hint: "بیمار ناراضی؛ پیگیری کنید (۳۰ روز اخیر)" });
  } catch {}
  return Q;
})(deskQueues);
