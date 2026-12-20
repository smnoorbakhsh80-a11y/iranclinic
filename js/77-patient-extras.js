"use strict";
// افزوده‌های پرونده (درخواست مدیر ۱۴۰۵/۰۹/۰۸): مدارک از مرحلهٔ کال‌سنتر، نظر جراح در هر ویزیت، ثبت در دانشگاه ایران، رنگ بیمارستان‌ها.
async function uploadPatientFile(file) {
  if (file.size > 10 * 1024 * 1024) throw Error("حجم فایل بیش از ۱۰ مگابایت است.");
  const b64 = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = no; r.readAsDataURL(file); });
  const res = await fetch("/api/files/upload", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fileName: file.name, mime: file.type, contentBase64: b64 }) });
  const j = await res.json().catch(() => ({})); if (!res.ok) throw Error(j.error || "بارگذاری نشد."); return j.id;
}
const fileUrl = d => d.fileId ? `/api/files/get?id=${encodeURIComponent(d.fileId)}` : d.remoteId ? `/api/integrations/site/file?id=${encodeURIComponent(d.remoteId)}` : "";
// بخش مدارک برای هر شخص (حتی پیش از پرونده): نوع مدرک + بارگذاری + فهرست
function personDocsBox(personId) {
  const box = el("fieldset", undefined, "bt-section person-docs"); box.append(el("legend", "مدارک بیمار"));
  const draw = () => {
    box.querySelectorAll(".pd-body").forEach(n => n.remove()); const body = el("div", undefined, "pd-body");
    const docs = intake.data.docs.filter(d => d.personId === personId && d.status !== "rejected");
    const list = el("ul", undefined, "pd-list"); for (const d of docs.slice().reverse()) { const li = el("li"); const u = fileUrl(d); li.append(el("strong", intake.docTypes.find(t => t.id === d.docType)?.name || "مدرک"), document.createTextNode(` · ${jalaliText(String(d.receivedAt).slice(0, 10))} · ${intake.statusNames[d.status] || d.status} `)); if (u) li.append(action("دیدن", () => window.open(u, "_blank", "noopener"), "text-button")); list.append(li); }
    if (!docs.length) list.append(el("li", "هنوز مدرکی نیست.", "muted"));
    const type = el("select"); options(type, intake.docTypes.map(t => ({ id: t.id, name: t.name }))); type.setAttribute("aria-label", "نوع مدرک");
    const inp = el("input"); inp.type = "file"; inp.accept = ".pdf,image/*"; inp.className = "preop-upload"; const lab = el("label", undefined, "text-button preop-upload-label"); lab.append(document.createTextNode("بارگذاری مدرک"), inp);
    inp.addEventListener("change", async () => { const f = inp.files[0]; if (!f) return; try { const id = await uploadPatientFile(f); const c = demo.state.cases.filter(x => x.personId === personId).at(-1);
      intake.data.docs.push({ id: `doc-${globalThis.clinicId ? globalThis.clinicId(() => ++intake.data.seq) : ++intake.data.seq}`, remoteId: "", fileId: id, caseId: c?.id || null, personId, docType: type.value, fileName: f.name.slice(0, 120), mime: f.type, size: f.size, receivedAt: demo.now(), status: "approved", by: staffName(internal.me), reviewedAt: demo.now(), source: "manual" });
      const dt = intake.docTypes.find(t => t.id === type.value); if (c && dt?.check != null && c.service === "surgery") try { demo.setMizitoTask(c.id, dt.check, true); } catch {}
      draw(); if (typeof storeSoon === "function") storeSoon(); } catch (e) { alertLine(box, e.message); } });
    const bar = el("div", undefined, "pd-bar"); bar.append(type, lab); body.append(list, bar); box.append(body);
  };
  draw(); return box;
}
const alertLine = (box, text) => { box.querySelector(".pd-err")?.remove(); box.append(el("p", text, "data-message warning pd-err")); };

// رنگ ثابت هر بیمارستان (در تقویم‌ها و فهرست‌ها)
const hospitalPalette = ["#1f6feb", "#8250df", "#bf3989", "#1a7f37", "#9a6700", "#cf222e", "#0969da", "#6e7781"];
const hospitalColor = name => { const known = { "فرهیختگان": 0, "عرفان نیایش": 1, "هاشمی رفسنجانی": 2, "فیاض بخش": 3, "میلاد": 4 }; const k = Object.keys(known).find(x => String(name || "").includes(x)); if (k) return hospitalPalette[known[k]]; let h = 0; for (const ch of String(name || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return hospitalPalette[h % hospitalPalette.length]; };
function paintHospitals(root = document) {
  for (const n of root.querySelectorAll(".sched-day.on small:first-of-type, .calendar-patients, [data-hospital]")) { const name = n.dataset.hospital || n.textContent; const c = hospitalColor(name); n.style.color = c; }
  for (const b of root.querySelectorAll(".sched-day.on")) { const h = b.querySelector("small")?.textContent; if (h) { b.style.borderColor = hospitalColor(h); b.style.background = `${hospitalColor(h)}14`; } }
  for (const b of root.querySelectorAll(".calendar-day.filled[data-day]")) { const s = demo.state.surgeries.find(x => x.date === b.dataset.day && x.status !== "cancelled"); if (s) { b.style.borderColor = hospitalColor(s.location); b.style.boxShadow = `inset 0 -4px 0 ${hospitalColor(s.location)}`; } }
  for (const td of root.querySelectorAll("td")) { if (td.children.length || td.dataset.hp) continue; const t = td.textContent.trim(); if (/^(فرهیختگان|عرفان نیایش|هاشمی رفسنجانی|فیاض بخش|میلاد)/.test(t)) { td.dataset.hp = "1"; td.textContent = ""; const s = el("span", t, "hosp-tag"); s.style.background = `${hospitalColor(t)}1a`; s.style.color = hospitalColor(t); td.append(s); } }
}
{ let p = false; const paint = () => { p = false; const v = document.querySelector(".view.active"); if (v) paintHospitals(v); }; document.addEventListener("clinic:view", () => requestAnimationFrame(paint)); new MutationObserver(() => { if (!p) { p = true; requestAnimationFrame(paint); } }).observe(document.querySelector("main") || document.body, { childList: true, subtree: true }); }

// ویزیت فردی بعد عمل (پذیرش حضوری) ← مرحلهٔ بازِ بعدیِ پیگیری ویزیت انجام‌شده و بیمار به ستون بعد می‌رود.
function advanceVisitStage(caseId, result, missed = false) {
  const surg = demo.state.surgeries.filter(s => s.caseId === caseId && s.status === "completed").at(-1); if (!surg) return null;
  const f = demo.state.followups.filter(x => x.surgeryId === surg.id && x.periodUnit !== "hours" && x.status !== "done").sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))[0]; if (!f) return null;
  f.status = "done"; f.missed = missed; f.doneAt = demo.now(); f.result = result; demo.state.cases.find(c => c.id === caseId)?.history.push({ at: demo.now(), text: `${f.label}: ${result}` }); return f;
}
demo.admit = (orig => (id, ...rest) => { const r = orig(id, ...rest); try { const a = demo.state.appointments.find(x => x.id === id), cat = a && (typeof appointmentCategory === "function" ? appointmentCategory(a) : a.category || ""); if (a && ["postop", "supportvisit"].includes(cat)) advanceVisitStage(r.caseId, "ویزیت حضوری فردی"); } catch {} return r; })(demo.admit);
// چک‌لیست حضور در ویزیت‌های بعد عمل (در پروندهٔ پشتیبانی): انجام‌شده سبز، شرکت‌نکرده قرمز.
function visitAttendance(c) {
  const surg = demo.state.surgeries.filter(s => s.caseId === c.id && s.status === "completed").at(-1), box = el("div", undefined, "visit-attend"); if (!surg) return box;
  box.append(el("strong", "حضور در ویزیت‌های بعد عمل"));
  const ul = el("ul"); for (const f of demo.state.followups.filter(x => x.surgeryId === surg.id && x.periodUnit !== "hours").sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))) { const li = el("li", `${f.label} · ${jalaliText(f.dueDate)} · ${f.status !== "done" ? "در انتظار" : f.missed ? "شرکت نکرد" : "حضور داشت"}`, f.status !== "done" ? "wait" : f.missed ? "missed" : "ok"); ul.append(li); }
  box.append(ul); return box;
}
if (typeof supportExtras === "function") supportExtras = (orig => c => { const box = orig(c); box.prepend(visitAttendance(c)); return box; })(supportExtras);

// «ثبت در دانشگاه ایران» برای بیماران عمل‌شده؛ فیلتر «عمل‌شده · ثبت‌نشده در دانشگاه» در فهرست پرونده‌ها.
const caseOperated = c => demo.state.surgeries.some(s => demo.state.cases.find(k => k.id === s.caseId)?.personId === c.personId && s.status === "completed");
if (typeof buildIdentityBlock === "function") buildIdentityBlock = (orig => c => { const box = orig(c); if (caseOperated(c)) { const l = el("label", undefined, `uni-reg${c.uniRegistered ? " done" : ""}`), i = el("input"); i.type = "checkbox"; i.checked = !!c.uniRegistered;
  i.addEventListener("change", () => { c.uniRegistered = i.checked ? { at: demo.now(), by: staffName(internal.me) } : null; c.history.push({ at: demo.now(), text: i.checked ? "در دانشگاه ایران ثبت شد" : "ثبت دانشگاه ایران برداشته شد" }); l.classList.toggle("done", i.checked); if (typeof storeSoon === "function") storeSoon(); });
  l.append(i, document.createTextNode(c.uniRegistered ? ` ثبت در دانشگاه ایران · ${jalaliText(String(c.uniRegistered.at).slice(0, 10))}` : " ثبت در دانشگاه ایران (هنوز ثبت نشده)")); box.append(l); } return box; })(buildIdentityBlock);
