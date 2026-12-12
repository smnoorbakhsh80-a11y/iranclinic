"use strict";
// مدارک دریافتی از سایت: لینک اختصاصی هر بیمار ← بارگذاری در سایت (افزونهٔ integrations/wordpress-icos-intake.php)
// ← پرتال فهرست را می‌کشد و مدرک «منتظر بررسی» در پروندهٔ بیمار می‌نشیند ← تأیید = تیک همان مورد چک‌لیست قبل عمل؛
// رد = علت لازم و پیامک بالینی «ارسال دوباره». هستهٔ بدون DOM بین BEGIN/END؛ آزمون: intake.test.cjs.

// BEGIN INTAKE MODEL
function createIntake(d, today) {
  const st = d.state;
  if (st.intake) return st.intake.api;
  const I = st.intake = { links: [], docs: [], seq: 0, settings: { siteBase: "https://example-clinic-site.ir/upload", linkDays: 14 }, lastPull: "" };
  const fail = m => { throw new Error(m); };
  // نگاشت نوع مدرک به ردیف چک‌لیست قبل عمل (۸ مورد mizitoChecklistLabels).
  const docTypes = [["endoscopy", "اندوسکوپی", 0], ["sono", "سونوگرافی", 1], ["blood", "آزمایش خون", 2], ["echo", "اکو / قلب", 3], ["body", "بادی‌آنالیز", 4], ["selfie", "سلفی", 6], ["endo-ok", "تأییدیهٔ اندو", 7], ["other", "سایر مدارک", null]].map(([id, name, check]) => ({ id, name, check }));
  const mimes = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic"];
  const MAX = 10 * 1024 * 1024;
  const addDays = (iso, n) => { const t = new Date(`${iso}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const statusNames = { pending: "منتظر بررسی", approved: "تأییدشده", rejected: "ردشده", unmatched: "بدون پرونده" };
  function createLink(caseId, token) {
    const c = st.cases.find(x => x.id === caseId) || fail("پرونده پیدا نشد."); if (c.service !== "surgery") fail("لینک مدارک فقط برای پروندهٔ جراحی است.");
    if (!/^[A-Za-z0-9_-]{24,64}$/.test(String(token || ""))) fail("توکن لینک باید تصادفی و دست‌کم ۲۴ نویسه باشد.");
    for (const l of I.links.filter(l => l.caseId === caseId && l.active)) l.active = false; // هر بیمار یک لینک فعال
    const l = { token, caseId, personId: c.personId, createdAt: today(), expires: addDays(today(), I.settings.linkDays), active: true };
    I.links.push(l); c.history.push({ at: d.now(), text: "لینک بارگذاری مدارک ساخته شد" }); return { ...l, url: `${I.settings.siteBase}?t=${token}` };
  }
  // ردیف رسیده از سایت (بدون نام و شماره؛ فقط توکن). توکن ناشناخته یا منقضی رد می‌شود.
  // بدون لینک: بیمار در سایت شمارهٔ موبایل و کد ملی را وارد می‌کند؛ مدرک با همین دو به پروندهٔ همان بیمار می‌نشیند.
  // اگر یکتا پیدا نشد (یا موبایل و کد ملی به دو نفر اشاره کنند)، «بدون پرونده» می‌ماند تا پذیرش دستی وصل کند.
  const digits = v => String(v ?? "").replace(/[۰-۹]/g, c => "۰۱۲۳۴۵۶۷۸۹".indexOf(c)).replace(/\D/g, "");
  const mobile = v => { const x = digits(v); return /^0?9\d{9}$/.test(x) ? `0${x.slice(-10)}` : (/^989\d{9}$/.test(x) ? `0${x.slice(2)}` : ""); };
  function matchPerson(phone, nationalCode) {
    const ph = mobile(phone), nc = digits(nationalCode).padStart(10, "0").slice(-10), hasNc = digits(nationalCode).length >= 8;
    const ncOf = p => { const raw = digits(p.nationalCode || st.cases.find(c => c.personId === p.id && c.emr?.identity?.nationalCode)?.emr.identity.nationalCode || ""); return raw ? raw.padStart(10, "0").slice(-10) : ""; };
    const byPh = ph ? d.people.filter(p => mobile(p.phone) === ph) : [], byNc = hasNc ? d.people.filter(p => ncOf(p) === nc) : [];
    if (byPh.length && byNc.length) { const both = byPh.filter(p => byNc.includes(p)); return both.length === 1 ? both[0] : null; }
    const one = byPh.length ? byPh : byNc; if (one.length !== 1) return null;
    // کد ملی واردشده با کد ملیِ ثبت‌شدهٔ همان بیمار نخواند ← بدون پرونده تا پذیرش بررسی کند.
    if (hasNc && ncOf(one[0]) && ncOf(one[0]) !== nc) return null; return one[0];
  }
  const caseOf = personId => { const cs = st.cases.filter(c => c.personId === personId); return cs.find(c => c.service === "surgery") || cs.at(-1) || null; };
  function receive(row) {
    if (row.id && I.docs.some(x => x.remoteId === row.id)) return null;
    if (row.portalPerson) {
      // از پنل بیمار: بیمار با موبایل + کد ملی وارد شده؛ شخص معلوم است و فایل روی همین سرور است.
      const p = d.people.find(x => x.id === row.portalPerson) || fail("بیمار پنل پیدا نشد."), t = docTypes.find(x => x.id === row.docType) || docTypes.at(-1);
      if (!/^[0-9a-f]{24}$/.test(String(row.fileId || ""))) fail("شناسهٔ فایل معتبر نیست.");
      if (!mimes.includes(row.mime)) fail("فقط PDF یا عکس پذیرفته می‌شود."); const size = Number(row.size); if (!(size > 0 && size <= MAX)) fail("حجم فایل باید کمتر از ۱۰ مگابایت باشد.");
      const c = caseOf(p.id), doc = { id: `doc-${globalThis.clinicId ? globalThis.clinicId(() => ++I.seq) : ++I.seq}`, remoteId: String(row.id || ""), fileId: row.fileId, source: "portal", caseId: c?.id || null, personId: p.id, docType: t.id, fileName: String(row.fileName || "فایل").replace(/[^\p{L}\p{N}._ -]/gu, "").slice(0, 120), mime: row.mime, size, receivedAt: String(row.receivedAt || d.now()), status: c ? "pending" : "unmatched" };
      I.docs.push(doc); if (c) c.history.push({ at: d.now(), text: `مدرک «${t.name}» از پنل بیمار رسید؛ منتظر بررسی` }); return doc;
    }
    if (!row.token) {
      const t = docTypes.find(x => x.id === row.docType) || fail("نوع مدرک معتبر نیست.");
      if (!mimes.includes(row.mime)) fail("فقط PDF یا عکس پذیرفته می‌شود."); const size = Number(row.size); if (!(size > 0 && size <= MAX)) fail("حجم فایل باید کمتر از ۱۰ مگابایت باشد.");
      const p = matchPerson(row.phone, row.nationalCode), c = p ? caseOf(p.id) : null;
      const doc = { id: `doc-${globalThis.clinicId ? globalThis.clinicId(() => ++I.seq) : ++I.seq}`, remoteId: String(row.id || ""), caseId: c?.id || null, personId: c ? p.id : null, docType: t.id, fileName: String(row.fileName || "فایل").replace(/[^\p{L}\p{N}._ -]/gu, "").slice(0, 120), mime: row.mime, size, receivedAt: String(row.receivedAt || d.now()), status: c ? "pending" : "unmatched", claimed: { phone: mobile(row.phone), nationalCode: digits(row.nationalCode).slice(0, 10) } };
      I.docs.push(doc); if (c) c.history.push({ at: d.now(), text: `مدرک «${t.name}» از سایت رسید (با موبایل و کد ملی)؛ منتظر بررسی` }); return doc;
    }
    const l = I.links.find(x => x.token === row.token) || fail("لینک بارگذاری شناخته نشد.");
    if (!l.active || l.expires < today()) fail("لینک بارگذاری منقضی یا غیرفعال است.");
    const t = docTypes.find(x => x.id === row.docType) || fail("نوع مدرک معتبر نیست.");
    if (!mimes.includes(row.mime)) fail("فقط PDF یا عکس پذیرفته می‌شود."); const size = Number(row.size); if (!(size > 0 && size <= MAX)) fail("حجم فایل باید کمتر از ۱۰ مگابایت باشد.");
    const doc = { id: `doc-${globalThis.clinicId ? globalThis.clinicId(() => ++I.seq) : ++I.seq}`, remoteId: String(row.id || ""), caseId: l.caseId, personId: l.personId, docType: t.id, fileName: String(row.fileName || "فایل").replace(/[^\p{L}\p{N}._ -]/gu, "").slice(0, 80), mime: row.mime, size, receivedAt: row.receivedAt || d.now(), status: "pending" };
    I.docs.push(doc); st.cases.find(c => c.id === l.caseId).history.push({ at: d.now(), text: `مدرک «${t.name}» از سایت رسید؛ منتظر بررسی` }); return doc;
  }
  function pull(rows) { const added = [], errors = []; for (const r of rows || []) { try { const x = receive(r); if (x) added.push(x); } catch (e) { errors.push(e.message); } } return { added, errors }; }
  function review(docId, { decision, note = "", by = "" }) {
    const doc = I.docs.find(x => x.id === docId) || fail("مدرک پیدا نشد."); if (doc.status !== "pending") fail("این مدرک قبلاً بررسی شده است.");
    if (!["approve", "reject"].includes(decision)) fail("تأیید یا رد را انتخاب کنید."); if (!String(by).trim()) fail("بررسی‌کننده مشخص نیست.");
    if (decision === "reject" && !String(note).trim()) fail("برای رد مدرک، علت را بنویسید تا برای بیمار پیامک شود.");
    const t = docTypes.find(x => x.id === doc.docType), c = st.cases.find(x => x.id === doc.caseId);
    Object.assign(doc, { status: decision === "approve" ? "approved" : "rejected", note: String(note).trim(), by, reviewedAt: d.now() });
    if (decision === "approve" && t.check !== null) d.setMizitoTask(doc.caseId, t.check, true);
    c.history.push({ at: d.now(), text: `مدرک «${t.name}» ${decision === "approve" ? "تأیید شد" : `رد شد: ${doc.note}`} · ${by}` });
    return doc;
  }
  function linkDoc(docId, caseId) {
    const doc = I.docs.find(x => x.id === docId) || fail("مدرک پیدا نشد."), c = st.cases.find(x => x.id === caseId) || fail("پرونده را انتخاب کنید.");
    if (doc.status !== "unmatched") fail("این مدرک از قبل به پرونده وصل است.");
    Object.assign(doc, { caseId: c.id, personId: c.personId, status: "pending" }); c.history.push({ at: d.now(), text: "مدرک سایت به‌صورت دستی به پرونده وصل شد؛ منتظر بررسی" }); return doc;
  }
  // مدارک پرونده + مدارکی که پیش از ساخت پرونده (مرحلهٔ کال‌سنتر) برای همان شخص ثبت شده‌اند.
  const docsFor = caseId => { const c = d.state.cases.find(x => x.id === caseId); return I.docs.filter(x => x.caseId === caseId || (!x.caseId && c && x.personId === c.personId && x.status !== "unmatched")); };
  const api = { docTypes, mimes, statusNames, settings: I.settings, data: I, createLink, receive, pull, review, docsFor, linkDoc, matchPerson };
  I.api = api; return api;
}
// END INTAKE MODEL

// ── صفحهٔ «مدارک دریافتی از سایت» (پذیرش و پرونده‌ها) ─────────────────
const intake = createIntake(demo, () => todayISO);
const intakeState = { status: null, tab: "queue" };
const randomToken = () => { const b = new Uint8Array(24); crypto.getRandomValues(b); return Array.from(b, x => x.toString(16).padStart(2, "0")).join(""); };
function sendUploadLink(caseId) {
  const l = intake.createLink(caseId, randomToken());
  const s = typeof club === "object" ? club.queueSms(l.personId, "upload-link", { extra: { "لینک": l.url } }) : null; club?.dispatch();
  return { l, s };
}
function renderIntake() {
  const root = byId("intake-root"); if (!root) return; root.replaceChildren();
  clubTabs(root, { queue: "مدارک سایت", portal: "درخواست‌های پنل بیمار", links: "لینک بیماران", setup: "اتصال سایت" }, intakeState.tab, k => { intakeState.tab = k; renderIntake(); });
  if (intakeState.tab === "queue") {
    if (!intakeState.status) intakeState.status = intake.data.docs.some(x => x.status === "unmatched") ? "unmatched" : "pending";
    const bar = el("div", undefined, "panel list-filters"); bar.append(selectFilter("وضعیت", [["unmatched", "بدون پرونده (وصل دستی)"], ["pending", "منتظر بررسی"], ["approved", "تأییدشده"], ["rejected", "ردشده"], ["all", "همه"]], intakeState.status, v => { intakeState.status = v; renderIntake(); }), action("دریافت مدارک تازه از سایت", pullSite)); root.append(bar);
    const docs = intake.data.docs.filter(x => intakeState.status === "all" || x.status === intakeState.status).slice().reverse();
    const body = finTable(root, ["بیمار", "مدرک", "فایل", "رسید", "وضعیت", "بررسی"], [], ""); body.replaceChildren();
    for (const doc of docs) {
      const tr = el("tr"), t = intake.docTypes.find(x => x.id === doc.docType);
      for (const c of [doc.personId ? person(doc.personId) : "بدون پرونده", `${t.name}${t.check !== null ? " · تیک چک‌لیست" : ""}`, `${doc.fileName} (${faDigits(Math.ceil(doc.size / 1024))} ک.ب)`, jalaliText(String(doc.receivedAt).slice(0, 10)), `${intake.statusNames[doc.status]}${doc.note ? ` · ${doc.note}` : ""}`]) tr.append(el("td", c));
      const td = el("td"); tr.append(td); body.append(tr);
      if (doc.fileId) td.append(action("دیدن فایل", () => window.open(`/api/files/get?id=${encodeURIComponent(doc.fileId)}`, "_blank", "noopener"), "text-button"));
      else if (doc.remoteId) td.append(action("دیدن فایل", () => window.open(`/api/integrations/site/file?id=${encodeURIComponent(doc.remoteId)}`, "_blank", "noopener"), "text-button"));
      if (doc.status === "unmatched") {
        // پیدا کردن بیمار با نام یا موبایل و وصل کردن مدرک به پرونده‌اش
        const q = textInput(doc.claimed?.phone || "", 40), pick = el("select"); q.placeholder = "نام یا موبایل بیمار"; q.setAttribute("aria-label", "جست‌وجوی بیمار"); options(pick, [{ id: "", name: "اول جست‌وجو کنید" }]);
        const find = () => { const t = normalizeDigits(q.value).trim(); const hits = t.length < 3 ? [] : demo.people.filter(p => String(p.name || "").includes(t) || normalizeDigits(String(p.phone || "")).includes(t)).slice(0, 20); const cs = hits.flatMap(p => demo.state.cases.filter(c => c.personId === p.id).map(c => ({ id: c.id, name: `${p.name} · ${demo.services[c.service] || c.service}` }))); options(pick, cs.length ? cs : [{ id: "", name: "پیدا نشد" }]); };
        q.addEventListener("change", find);
        td.append(q, action("جست‌وجو", find, "text-button"), pick, action("وصل به پرونده", () => guarded("intake-status", () => { intake.linkDoc(doc.id, pick.value); renderIntake(); message("intake-status", "مدرک به پرونده وصل شد و در پروندهٔ بیمار منتظر بررسی است."); }), "text-button"));
        if (doc.claimed?.phone || doc.claimed?.nationalCode) tr.children[0].textContent = `بدون پرونده · موبایل ${faDigits(doc.claimed.phone || "—")} · کد ملی ${faDigits(doc.claimed.nationalCode || "—")}`;
      }
      if (doc.status === "pending") {
        const note = textInput("", 120); note.placeholder = "علت رد"; note.setAttribute("aria-label", "علت رد");
        td.append(action("تأیید", () => guarded("intake-status", () => { intake.review(doc.id, { decision: "approve", by: staffName(internal.me) }); renderIntake(); message("intake-status", t.check !== null ? `تأیید شد؛ «${t.name}» در چک‌لیست قبل عمل تیک خورد.` : "تأیید شد."); }), "text-button"), note,
          action("رد و پیامک", () => guarded("intake-status", () => { intake.review(doc.id, { decision: "reject", note: note.value, by: staffName(internal.me) }); club?.queueSms(doc.personId, "reupload", { extra: { "مدرک": t.name, "علت": note.value.trim() } }); club?.dispatch(); renderIntake(); message("intake-status", "رد شد و پیامک ارسال دوباره در صف رفت."); }), "text-button"));
      }
    }
    if (!docs.length) emptyRow(body, "مدرکی با این وضعیت نیست. بعد از بارگذاری بیمار در سایت، اینجا می‌نشیند.", 6);
  }
  if (intakeState.tab === "portal" && typeof renderPatientRequests === "function") renderPatientRequests(root);
  if (intakeState.tab === "links") {
    const cases = demo.state.cases.filter(c => c.service === "surgery");
    finTable(root, ["بیمار", "لینک فعال", "مدارک", ""], cases.map(c => { const l = intake.data.links.find(x => x.caseId === c.id && x.active), ds = intake.docsFor(c.id); return [person(c.personId), l ? `تا ${jalaliText(l.expires)}` : "—", ds.length ? ds.map(x => `${intake.docTypes.find(t => t.id === x.docType).name}: ${intake.statusNames[x.status]}`).join("، ") : "—", action(l ? "لینک تازه و پیامک" : "ساخت لینک و پیامک", () => guarded("intake-status", () => { const r = sendUploadLink(c.id); renderIntake(); message("intake-status", `لینک ساخته شد${r.s ? (r.s.status === "blocked" ? ` (پیامک متوقف: ${r.s.reason})` : " و پیامک در صف رفت") : ""}.`); }), "text-button")]; }), "پروندهٔ جراحی نیست.");
    if (typeof demo.state.cases[0] === "object") root.append(el("p", "برای تمرین در دمو: «شبیه‌سازی بارگذاری» یک آزمایش خون برای آخرین لینک می‌فرستد.", "muted"), action("شبیه‌سازی بارگذاری", () => guarded("intake-status", () => { const l = intake.data.links.filter(x => x.active).at(-1); if (!l) throw new Error("اول برای یک بیمار لینک بسازید."); intake.receive({ token: l.token, docType: "blood", fileName: "azmayesh.pdf", mime: "application/pdf", size: 240000 }); intakeState.tab = "queue"; renderIntake(); message("intake-status", "یک مدرک نمونه رسید."); }), "text-button"));
  }
  if (intakeState.tab === "setup") {
    root.append(el("p", "۱) افزونهٔ integrations/wordpress-icos-intake.php را در سایت نصب کنید و برگه‌ای با کد [icos_upload] بسازید. ۲) کلید را فقط با wp-cli در سایت و در متغیر محیطی CLINIC_SITE_TOKEN رایانهٔ پرتال بگذارید؛ نشانی ‎…/wp-json/icos/v1 را در CLINIC_SITE_INTAKE_URL. ۳) نشانی برگهٔ بارگذاری را پایین وارد کنید. روی سایت هیچ نام یا شماره‌ای از بیمار ثبت نمی‌شود؛ فقط توکن تصادفی.", "data-message"));
    const f = el("form", undefined, "panel bt-form"), g = section(f, "تنظیمات"), base = field(g, "نشانی برگهٔ بارگذاری در سایت", textInput(intake.settings.siteBase, 200)), days = field(g, "اعتبار لینک (روز)", textInput(String(intake.settings.linkDays), 3));
    actionsBar(f, submitButton("ذخیره")); f.addEventListener("submit", e => { e.preventDefault(); guarded("intake-status", () => { if (!/^https:\/\/[^\s?#]+$/.test(base.value.trim())) throw new Error("نشانی باید با https شروع شود و پارامتر نداشته باشد."); const n = Number(normalizeDigits(days.value)); if (!(n >= 1 && n <= 60)) throw new Error("اعتبار ۱ تا ۶۰ روز."); Object.assign(intake.settings, { siteBase: base.value.trim(), linkDays: n }); message("intake-status", "ذخیره شد."); }); }); root.append(f);
  }
}
async function pullSite() {
  try { const r = await fetch("/api/integrations/site/uploads?since=" + encodeURIComponent(intake.data.lastPull), { credentials: "same-origin" }); const j = await r.json(); if (!r.ok) throw new Error(j.error || "اتصال برقرار نشد."); const res = intake.pull(j); if (j.length) intake.data.lastPull = j.map(x => x.receivedAt).sort().at(-1); renderIntake(); message("intake-status", `${faDigits(res.added.length)} مدرک تازه${res.errors.length ? ` · ${faDigits(res.errors.length)} ردیف نامعتبر` : ""}.`); }
  catch (e) { message("intake-status", /دمو|demo/i.test(e.message) ? "در اجرای دمو اتصال سایت شبیه‌سازی می‌شود (تب «لینک بیماران»)." : e.message, true); }
}
document.addEventListener("clinic:view", e => { if (e.detail === "intake") renderIntake(); });
if (location.hash === "#intake") renderIntake();
