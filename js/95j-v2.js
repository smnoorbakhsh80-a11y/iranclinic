// نسخهٔ ۲ (۱۴۰۵/۰۹/۲۸): آمادگی عمل یک‌جا، عمل با نقص و هشدارش، صفحه‌های آزمایشی فقط در حالت نمایشی.

// ── ۱) «آمادگی عمل»: مدارک قبل عمل و مالی عمل در یک صفحه؛ «مالی عمل» از منو بیرون ولی از همین صفحه باز می‌شود ──
{
  const op = HUBS.find(h => h.id === "operation");
  if (op) {
    for (const g of op.g || []) g[1] = g[1].filter(v => v !== "patientfinance");
    op.v = op.v.filter(v => v !== "patientfinance");
    op.hidden = [...new Set([...(op.hidden || []), "patientfinance"])];
    const pre = (op.g || []).find(g => g[1].includes("preopcheck")); if (pre) pre[0] = "آمادگی عمل";
  }
  ALL_HUBS.splice(0, ALL_HUBS.length, ...HUBS, ...HUBS_FOOT);
  TAB_LABEL.preopcheck = "آمادگی عمل"; titles.preopcheck = "آمادگی عمل";
  // مالی هم این صفحه را می‌بیند (ثبت مالی عمل از همین‌جا)
  const pp = patientViewPerms.preopcheck; patientViewPerms.preopcheck = [...new Set([...(Array.isArray(pp) ? pp : [pp]), "finance-p"])];
  SUB_COUNT.preopcheck = () => demo.state.surgeries.filter(s => {
    if (s.status !== "planned") return false;
    try { return demo.surgeryGaps(s).some(g => g.kind === "finance" || g.kind === "docs"); } catch { return false; }
  }).length;
  const h2 = document.querySelector("#view-preopcheck h2"); if (h2) h2.textContent = "آمادگی عمل";
}

// ── ۲) صفحه‌های آزمایشی (سناریوها، تمرین مسیر، نقشهٔ یکپارچه) فقط در حالت نمایشی ──
const V2_DEMO_ONLY = new Set(["scenarios", "demowalkthrough", "integrationmap"]);
canView = (orig => function (view, ...a) {
  if (V2_DEMO_ONLY.has(view) && !session.demo) return false;
  return orig.call(this, view, ...a);
})(canView);

// ── ۳) عمل با نقص: هشدار در پرونده، در روز جراحی، و کار «امروز من» (مدارک ← فروش، مالی ← مالی) ──
const v2Gaps = s => { try { return demo.surgeryGaps(s); } catch { return []; } };
const v2SurgeriesOf = caseId => demo.state.surgeries.filter(s => s.caseId === caseId && s.status !== "cancelled");
function v2GapBanner(caseId) {
  const rows = v2SurgeriesOf(caseId).map(s => ({ s, g: v2Gaps(s) })).filter(r => r.g.length);
  if (!rows.length) return null;
  const box = el("div", undefined, "data-message warning v2-gaps"); box.setAttribute("role", "status");
  for (const { s, g } of rows) {
    const line = el("p");
    line.append(el("strong", s.status === "completed" ? `عمل ${jalaliText(s.actualDate || s.date)} با نقص ثبت شده: ` : `عمل ${jalaliText(s.date)}: `), document.createTextNode(g.map(x => x.text).join("، ")));
    if (g.some(x => x.kind === "finance") && canView("patientfinance")) line.append(" ", action("ثبت مالی", () => openPatientFinance(s.id), "text-button"));
    if (g.some(x => x.kind === "docs") && canView("preopcheck") && s.status === "planned") line.append(" ", action("مدارک", () => { preopState.open = s.id; navigateToView("preopcheck"); }, "text-button"));
    box.append(line);
  }
  return box;
}
// پروندهٔ بیمار: هشدار بالای پروندهٔ بازشده
renderCases = (orig => function (...a) {
  const out = orig.apply(this, a);
  try {
    const root = byId("view-patientfiles"); root.querySelectorAll(".v2-gaps").forEach(x => x.remove());
    if (selectedCaseId) { const b = v2GapBanner(selectedCaseId), host = byId("demo-case-list"); if (b && host) host.prepend(b); }
  } catch {}
  return out;
})(renderCases);
// روز جراحی: نقص روی کارت هر عمل دیده شود (جلوی ثبت را نمی‌گیرد)
renderDoctor = (orig => function (...a) {
  const out = orig.apply(this, a);
  try {
    for (const card of document.querySelectorAll("#demo-doctor-records .demo-record[data-surgery-id]")) {
      const s = demo.state.surgeries.find(x => x.id === card.dataset.surgeryId), g = s ? v2Gaps(s) : [];
      if (!g.length || card.querySelector(".v2-gap-tag")) continue;
      card.append(el("span", `هشدار: ${g.map(x => x.text).join("، ")} — ثبت عمل ممکن است و هشدار در پرونده می‌ماند.`, "tag cc-tag-due v2-gap-tag"));
    }
  } catch {}
  return out;
})(renderDoctor);
deskTasks = (orig => function (...a) {
  const out = orig.apply(this, a), unit = myUnit();
  if (!["finance", "callcenter"].includes(unit)) return out;
  const lead = unit === "finance" || ["sales_lead", "finance_lead"].includes(session.user?.role) || !session.user;
  for (const s of demo.state.surgeries) {
    if (s.status !== "completed") continue; // پیش از عمل را صفحهٔ «آمادگی عمل» و صف‌های موجود نشان می‌دهند
    const g = v2Gaps(s).filter(x => (unit === "finance" ? x.unit === "finance" : x.unit === "sales"));
    if (!g.length) continue;
    const c = demo.state.cases.find(x => x.id === s.caseId); if (!c) continue;
    const j = demo.state.journeys.find(x => x.personId === c.personId && x.service === c.service);
    if (!lead && j?.owner && j.owner !== myName()) continue;
    out.push({ k: unit === "finance" ? "internal" : "docs", p: c.personId, title: unit === "finance" ? "عمل انجام‌شده بدون مالی" : undefined,
      sub: g.map(x => x.text).join("، "), when: `عمل ${jalaliText(s.actualDate || s.date)}`, act: unit === "finance" ? "ثبت مالی" : "پرونده",
      run: () => unit === "finance" ? openPatientFinance(s.id) : openCase(c.id) });
  }
  return out;
})(deskTasks);

// ── ۴) عنوان صفحه = عنوان منو؛ نام افراد از عنوان‌ها برداشته شد و نام فرایند آمد (E9) ──
{
  Object.assign(TAB_LABEL, { hospital: "هماهنگی عمل", leads: "همهٔ لیدها", instagramleads: "لیدهای اینستاگرام", websiteintake: "لیدهای سایت", contentsheet: "شیت محتوا", unitreports: "گزارش روزانهٔ واحدها", "fin-reports": "گزارش‌های مالی", doctor: "روز جراحی و تأیید عمل", surgerycontrol: "کنترل اقلام عمل", consults: "مشاوره‌ها" });
  for (const h of ALL_HUBS) for (const g of h.g || []) g[0] = g[0].replace("اتاق قوتی و پزشکان", "هماهنگی عمل و پزشکان").replace(/^اتاق قوتی$/, "هماهنگی عمل");
  const views = new Set(ALL_HUBS.flatMap(h => h.v));
  for (const v of views) {
    if (!TAB_LABEL[v]) continue;
    titles[v] = TAB_LABEL[v];
    const h2 = document.querySelector(`#view-${v} > .section-heading h2, #view-${v} > .sheet-heading h2, #view-${v} > .section-heading > div > h2`);
    if (h2) { h2.textContent = TAB_LABEL[v]; h2.classList.add("v2-dup-title"); } // عنوان بالای صفحه همین را نشان می‌دهد؛ تکرارش پنهان است
  }
}
