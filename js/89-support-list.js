"use strict";
// «پیگیری ویزیت» به شکل «ثبت لید کال‌سنتر»: کادرهای صف (مرحله‌ها)، فیلتر، فهرست، و پروندهٔ عمودی بخش‌بندی‌شده.
// هر ویزیت بعد عمل سه حالت دارد: جلسهٔ گروهی، ویزیت فردی، یا نیامد. نیامدن در جلسهٔ گروهی ← بیمار خودکار به مرحلهٔ بعد با تگ قرمز؛
// اگر بین آن مرحله و مرحلهٔ بعد ویزیت فردی ثبت شود ← تگ قرمز برداشته می‌شود؛ اگر هیچ‌کدام نیامد ← قرمز می‌ماند.
const SV_STAGES = ["تماس ۷۲ ساعته", "ویزیت دو هفته", "ویزیت یک‌ونیم ماه", "ویزیت سه ماه", "هپی‌کال چهار ماه", "ویزیت شش ماه", "ویزیت نه ماه", "ویزیت یک‌سال"];
const svState = { queue: "due", owner: "all", q: "" };
const svContacts = () => (demo.state.postopContacts ||= []);
const svLayout = () => { try { return localStorage.getItem("sv-layout") || "list"; } catch { return "list"; } };
function svFollowups(caseId) { // یک ردیف برای هر مرحله (ردیف تکراری واردشده نادیده)
  const seen = new Set(); return demo.state.followups.filter(f => f.caseId === caseId).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate))).filter(f => !seen.has(f.label) && seen.add(f.label));
}
function svVia(f) {
  if (f.status !== "done") return "";
  if (f.missed) return /گروهی/.test(f.result || "") ? "نیامد (جلسهٔ گروهی)" : "نیامد";
  if (f.via) return f.via; if (/گروهی/.test(f.result || "")) return "گروهی"; if (/تماس|هپی/.test(f.label)) return "تماس"; return "فردی";
}
// ویزیت فردی بین مرحلهٔ ازدست‌رفته و مرحلهٔ بعد، تگ قرمز را برمی‌دارد.
function svSync() {
  for (const c of demo.state.cases) { const fus = svFollowups(c.id); if (!fus.length) continue;
    fus.forEach((f, i) => { if (!(f.status === "done" && f.missed)) return; const next = fus.slice(i + 1).find(x => x.status !== "done") || fus[i + 1];
      const hit = demo.state.appointments.find(a => (a.caseId === c.id || a.personId === c.personId) && a.status === "arrived" && ["postop", "supportvisit"].includes(typeof appointmentCategory === "function" ? appointmentCategory(a) : "") && a.date >= addDays(f.dueDate, -3) && (!next || a.date < next.dueDate));
      if (hit) { f.missed = false; f.via = "فردی"; f.result = `${f.result || ""} · جبران با ویزیت فردی ${jalaliText(hit.date)}`; c.history.push({ at: demo.now(), text: `${f.label}: با ویزیت فردی جبران شد` }); } }); }
}
// پذیرش ویزیت فردی: اگر بیمار مرحله‌ای را از دست داده و هنوز به مرحلهٔ بعد نرسیده، همان مرحله جبران می‌شود؛ وگرنه مرحلهٔ بعد انجام می‌شود.
advanceVisitStage = (orig => (caseId, result, missed = false) => { if (missed) return orig(caseId, result, missed);
  const fus = svFollowups(caseId), i = fus.findIndex(f => f.status === "done" && f.missed), nextOpen = fus.find(f => f.status !== "done");
  if (i >= 0 && (!nextOpen || todayISO < nextOpen.dueDate) && fus.slice(i + 1).every(f => f.status !== "done" || f.missed)) { const f = fus[i]; f.missed = false; f.via = "فردی"; f.result = `${f.result || ""} · جبران با ویزیت فردی`; demo.state.cases.find(c => c.id === caseId)?.history.push({ at: demo.now(), text: `${f.label}: با ویزیت فردی جبران شد` }); return f; }
  const f = orig(caseId, result, false); if (f) f.via = "فردی"; return f; })(advanceVisitStage);
function svRows() {
  return demo.state.cases.flatMap(c => { const s = demo.state.surgeries.filter(x => x.caseId === c.id && x.status === "completed").at(-1); if (!s) return [];
    const fus = svFollowups(c.id), next = fus.find(f => f.status !== "done"), red = fus.filter(f => f.status === "done" && f.missed);
    return [{ c, s, fus, next, red, owner: s.supportOwner || "تعیین نشده", due: next?.dueDate || "" }]; });
}
function svTag(r) {
  if (!r.next) return el("span", "دوره کامل شد", "tag success");
  if (r.red.length) return el("span", `جاماند: ${r.red.map(f => f.label.replace("ویزیت ", "")).join("، ")}`, "tag map-missing");
  if (r.due < todayISO) return el("span", "عقب‌افتاده", "tag cc-tag-due"); if (r.due === todayISO) return el("span", "موعد امروز", "tag cc-tag-new");
  return el("span", "در انتظار موعد", "tag cc-tag-follow");
}
function svMatch(r, q) { if (q === "all") return true; if (q === "due") return !!r.next && r.due <= todayISO; if (q === "red") return r.red.length > 0; if (q === "done") return !r.next; return r.next?.label === q; }
renderVisitBoard = (orig => function () {
  const root = byId("support-visit-board"), view = byId("view-supportvisits"); if (!root) return;
  svSync(); const layout = svLayout();
  view?.classList.toggle("sv-list", layout === "list" || !!supportBoardState.open);
  const toggle = () => { const box = el("div", undefined, "booking-period cc-layout"); for (const [k, t] of [["list", "فهرست"], ["board", "ستون‌های میزیتو"]]) { const b = action(t, () => { try { localStorage.setItem("sv-layout", k); } catch {} supportBoardState.open = null; renderVisitBoard(); }, `sched-weekday${layout === k ? " active" : ""}`); b.setAttribute("aria-pressed", String(layout === k)); box.append(b); } return box; };
  if (layout === "board" && !supportBoardState.open) { orig(); byId("support-visit-filters")?.append(toggle()); return; }
  byId("support-visit-filters")?.remove(); root.replaceChildren();
  if (supportBoardState.open) { const c = demo.state.cases.find(x => x.id === supportBoardState.open); if (c) { root.append(action("بازگشت به فهرست", () => { supportBoardState.open = null; renderVisitBoard(); }, "text-button cc-back"), svRecord(c)); return; } supportBoardState.open = null; }
  const all = svRows(), owners = [...new Set(all.map(r => r.owner))].sort(), cnt = q => all.filter(r => svMatch(r, q) && (svState.owner === "all" || r.owner === svState.owner)).length;
  const strip = el("div", undefined, "cc-queue-boxes sv-boxes");
  for (const [k, t] of [["due", "موعد تا امروز"], ["red", "جامانده (قرمز)"], ...SV_STAGES.map(l => [l, l.replace("ویزیت ", "")]), ["done", "دوره کامل"], ["all", "همه"]]) { const n = cnt(k), b = action("", () => { svState.queue = k; renderVisitBoard(); }, `booking-box${svState.queue === k ? " active" : ""}${n ? "" : " zero"}${k === "red" ? " sv-red" : ""}`); b.append(el("span", t), el("strong", n.toLocaleString("fa-IR"))); b.setAttribute("aria-pressed", String(svState.queue === k)); strip.append(b); }
  const bar = el("div", undefined, "panel list-filters"), ol = el("label", "پشتیبان"), os = el("select"); options(os, [{ id: "all", name: "همهٔ پشتیبان‌ها" }, ...owners.map(o => ({ id: o, name: o }))], svState.owner); ol.append(os); os.addEventListener("change", () => { svState.owner = os.value; renderVisitBoard(); });
  const ql = el("label", "جست‌وجو"), q = el("input"); q.value = svState.q; q.placeholder = "نام یا موبایل"; q.addEventListener("change", () => { svState.q = q.value; renderVisitBoard(); }); ql.append(q); bar.append(ol, ql, toggle());
  root.append(strip, bar);
  const t = normalizeDigits(svState.q).trim(), shown = all.filter(r => svMatch(r, svState.queue) && (svState.owner === "all" || r.owner === svState.owner) && (!t || person(r.c.personId).includes(t) || normalizeDigits(String(demo.people.find(p => p.id === r.c.personId)?.phone || "")).includes(t))).sort((a, b) => (a.due || "9").localeCompare(b.due || "9"));
  const wrap = el("div", undefined, "panel list-table"), table = el("table", undefined, "bt-table"), th = el("thead"), hr = el("tr"), tb = el("tbody"); for (const h of ["نام", "عمل", "پشتیبان", "مرحلهٔ بعد", "موعد", "آخرین ویزیت", "وضعیت"]) hr.append(el("th", h)); th.append(hr); table.append(th, tb); wrap.append(table);
  for (const r of shown.slice(0, 500)) { const last = r.fus.filter(f => f.status === "done").at(-1); rowWith(tb, person(r.c.personId), () => { supportBoardState.open = r.c.id; renderVisitBoard(); window.scrollTo({ top: 0 }); }, [`${r.s.type || ""} · ${jalaliText(r.s.actualDate || r.s.date)}`, r.owner, r.next?.label || "—", r.due ? jalaliText(r.due) : "—", last ? `${last.label.replace("ویزیت ", "")} · ${svVia(last)}` : "—", svTag(r)]).dataset.caseId = r.c.id; }
  if (!shown.length) emptyRow(tb, "بیماری در این صف نیست.", 7);
  root.append(wrap);
})(renderVisitBoard);
// «ثبت نتیجهٔ ویزیت» در نمای میزیتو هم پروندهٔ همین بیمار را باز می‌کند، نه تماس‌های روزانه.
openVisitResult = card => { supportBoardState.open = card.caseId; renderVisitBoard(); window.scrollTo({ top: 0 }); };

function svRecord(c) {
  const r = svRows().find(x => x.c.id === c.id) || { fus: svFollowups(c.id), red: [], s: {}, owner: "تعیین نشده" }, rec = el("article", undefined, "panel cc-record bt-form sv-record");
  rec.dataset.caseId = c.id; rec.dataset.personId = c.personId;
  rec.append(recordHead(person(c.personId), `${r.s.type || ""} · ${jalaliText(r.s.actualDate || r.s.date)} · پشتیبان ${r.owner}${r.next ? ` · مرحلهٔ بعد: ${r.next.label} (${jalaliText(r.next.dueDate)})` : ""}`, svTag(r)));
  // مراحل همین بیمار: سبز = آمد (گروهی/فردی)، قرمز = نیامد، پررنگ = مرحلهٔ جاری
  const steps = el("ol", undefined, "record-steps sv-steps"); for (const f of r.fus) { const via = svVia(f), li = el("li", `${f.label.replace("ویزیت ", "")}${via ? ` · ${via}` : ""}`, f.status === "done" ? (f.missed ? "missed" : "done") : f === r.next ? "current" : ""); steps.append(li); } rec.append(steps);
  // ۱. ویزیت‌ها: نحوهٔ حضور و دسترسی به پرونده بر اساس گروهی یا فردی
  const v = section(rec, "ویزیت‌های بعد عمل", "حضور هر مرحله: جلسهٔ گروهی، ویزیت فردی، یا نیامد."), vt = el("table", undefined, "bt-table"), vh = el("tr"), vb = el("tbody"); for (const h of ["مرحله", "موعد", "وضعیت", "نحوهٔ حضور", "پرونده"]) vh.append(el("th", h)); const vth = el("thead"); vth.append(vh); vt.append(vth, vb);
  for (const f of r.fus) { const tr = el("tr", undefined, f.missed ? "sv-missed" : ""), via = svVia(f), go = el("td"), sess = (demo.state.plannedSessions || []).find(s => s.members.some(m => m.caseId === c.id) && GS_FU[s.stage] === f.label), appt = demo.state.appointments.filter(a => (a.caseId === c.id || a.personId === c.personId) && ["postop", "supportvisit"].includes(typeof appointmentCategory === "function" ? appointmentCategory(a) : "")).find(a => a.date >= addDays(f.dueDate, -10) && a.date <= addDays(f.dueDate, 30));
    if (sess) go.append(action("جلسهٔ گروهی", () => { gsCal.open = sess.id; gsCal.person = null; navigateToView("groupsessions"); renderGroupSessions(); }, "text-button"));
    if (appt) go.append(action(`نوبت فردی ${jalaliText(appt.date)}`, () => openCase(c.id), "text-button"));
    if (!sess && !appt) go.append(el("span", "—", "muted"));
    tr.append(el("td", f.label), el("td", jalaliText(f.dueDate)), el("td", f.status === "done" ? (f.missed ? "نیامد" : "انجام شد") : f === r.next ? "مرحلهٔ جاری" : "آینده"), el("td", via || "—"), go); vb.append(tr); }
  const vw = el("div", undefined, "list-table bt-wide"); vw.append(vt); v.append(vw);
  { const wc = typeof weightCurveGroup === "function" ? weightCurveGroup(c) : null; if (wc) { const f = el("fieldset", undefined, "bt-section"); f.append(el("legend", "روند کاهش وزن"), wc); rec.append(f); } }
  // ۲. آزمایش، نسخه و نظر پزشک هر مرحله
  if (typeof postopStagesBox === "function") { const sec = el("fieldset", undefined, "bt-section sv-stages"); sec.append(el("legend", "آزمایش، نسخهٔ مکمل و نظر پزشک")); sec.append(postopStagesBox(c)); rec.append(sec); }
  // ۳. ثبت تماس: نتیجه، و ادامهٔ مسیر (نوبت فردی، جلسهٔ گروهی، تعیین پشتیبان)
  const g = section(rec, "ثبت تماس", "نتیجه را انتخاب کنید؛ مسیر بعدی همان‌جا باز می‌شود."), res = el("select");
  const kind = field(g, "نوع تماس", finSel([["followup", "پیگیری ویزیت"], ["happy", "هپی‌کال (پیگیری رضایت)"]], "followup"));
  const outcomes = [["", "انتخاب کنید"], ["satisfied", "راضی بود"], ["dissatisfied", "نارضایتی دارد"], ["individual", "نوبت ویزیت فردی می‌گیرد"], ["group", "در جلسهٔ گروهی شرکت می‌کند"], ["inlist", "در فهرست جلسهٔ گروهی هست"], ["noanswer", "پاسخ نداد"], ["notcoming", "این مرحله نمی‌آید"], ["noowner", "پشتیبان نداشت (تعیین پشتیبان)"], ["other", "سایر"]];
  options(res, outcomes.map(([id, name]) => ({ id, name })), ""); field(g, "نتیجهٔ تماس", res);
  const own = el("select"); options(own, demo.supportOwners, demo.supportOwners.includes(r.owner) ? r.owner : demo.supportOwners[0]); const ownF = field(g, "پشتیبان", own);
  const nd = dateInput(""); nd.dataset.date = "1"; nd.placeholder = "خالی = بدون تماس بعدی"; field(g, "تاریخ تماس بعدی", nd);
  const note = el("textarea"); note.maxLength = 300; note.rows = 2; field(g, "شرح تماس", note, true);
  const sync = () => { ownF.closest(".bt-field").classList.toggle("sv-hl", res.value === "noowner"); }; res.addEventListener("change", sync); sync();
  const save = action("ثبت تماس", () => { try { if (!res.value) throw new Error("نتیجهٔ تماس را انتخاب کنید."); const label = outcomes.find(o => o[0] === res.value)[1], next = readDate(nd) || "";
    svContacts().push({ id: `svc-${svContacts().length + 1}-${Date.now().toString(36)}`, caseId: c.id, kind: kind.value, stage: r.next?.label || "", owner: own.value, result: label, note: note.value.trim(), nextDate: next, at: demo.now(), by: typeof staffName === "function" ? staffName(internal.me) : "" });
    c.history.push({ at: demo.now(), text: `تماس پشتیبانی (${r.next?.label || "—"}): ${label}${note.value.trim() ? ` · ${note.value.trim()}` : ""}` });
    if (res.value === "noowner" || own.value !== r.owner) { if (r.s) r.s.supportOwner = own.value; for (const f of r.fus) if (f.status !== "done") f.owner = own.value; }
    if (typeof storeSoon === "function") storeSoon();
    if (res.value === "individual") { beginCaseBooking(c.id, "support"); return; }
    if (res.value === "group") { const st = Number(Object.entries(GS_FU).find(([, l]) => l === r.next?.label)?.[0] || 0), sess = (demo.state.plannedSessions || []).filter(s => s.stage === st && !s.held && s.date >= todayISO).sort((a, b) => a.date.localeCompare(b.date))[0];
      if (sess) { if (!sess.members.some(m => m.caseId === c.id)) sess.members.push({ caseId: c.id, personId: c.personId, surgery: r.s.actualDate || r.s.date, due: r.next.dueDate }); message("support-board-status", `به جلسهٔ ${jalaliText(sess.date)} اضافه شد.`); renderVisitBoard(); return; }
      gsCal.stage = String(st || 14); gsCal.pick = r.next?.dueDate || todayISO; gsCal.month = jalaliMonthStart(gsCal.pick); navigateToView("groupsessions"); renderGroupSessions(); message("groupsessions-status", "جلسه‌ای برای این مرحله تعریف نشده؛ همین‌جا بسازید."); return; }
    renderVisitBoard(); message("support-board-status", "تماس ثبت شد."); } catch (e) { message("support-board-status", e.message, true); } }, "refresh-button");
  const bar = el("div", undefined, "bt-actions"); bar.append(save); g.append(bar);
  // ۴. سوابق تماس
  const h = section(rec, "سوابق تماس"), rows = [...svContacts().filter(x => x.caseId === c.id).map(x => [x.at, [x.kind === "happy" ? "هپی‌کال" : "", x.stage].filter(Boolean).join(" · ") || "—", x.owner, x.result, x.note || "—", x.nextDate ? jalaliText(x.nextDate) : "—"]), ...demo.state.supportLogs.filter(l => l.caseId === c.id).map(l => [l.date, l.category || "—", l.owner, l.callType || "—", l.note || "—", l.nextAction || "—"])].sort((a, b) => String(b[0]).localeCompare(String(a[0])));
  const hw = el("div", undefined, "bt-wide"); hw.append(dataTable(["تاریخ", "مرحله/موضوع", "پشتیبان", "نتیجه", "شرح", "بعدی"], rows.map(x => [jalaliText(String(x[0]).slice(0, 10)), ...x.slice(1)]), "تماسی ثبت نشده.")); h.append(hw);
  // ۵. خلاصهٔ بالینی (بسته، برای مراجعه)
  const sum = el("details", undefined, "auto-fields sv-summary"); sum.append(el("summary", "خلاصهٔ بالینی و نظر پزشکان")); sum.append(careSummary(c)); rec.append(sum);
  const ab = el("div", undefined, "bt-actions cc-actions"); ab.append(action("پروندهٔ کامل بیمار", () => openCase(c.id), "text-button")); rec.append(ab);
  return rec;
}
// جلسهٔ گروهی «برگزار شد»: هر کس حضورش ثبت نشده، «نیامد» حساب می‌شود و با تگ قرمز به مرحلهٔ بعد می‌رود.
document.addEventListener("click", e => { const b = e.target.closest?.("#groupsessions-root .gs-session .bt-actions button"); if (!b || b.textContent !== "برگزار شد") return; const s = (demo.state.plannedSessions || []).find(x => x.id === gsCal.open); if (!s || s.checks?.some(x => !x)) return; for (const m of s.members) if (!s.attendance?.[m.caseId]) gsAttend(s, m, "absent"); }, true);
