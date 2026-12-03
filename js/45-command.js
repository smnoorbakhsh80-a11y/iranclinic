"use strict";
// جست‌وجوی سریع (⌘K یا Ctrl+K): رفتن به هر صفحه از هر دو فضا، یا باز کردن پروندهٔ بیمار / لید کال‌سنتر با نام یا شماره.
// شماره فقط برای یافتن به‌کار می‌رود و در نتیجه‌ها نمایش داده نمی‌شود.

const commandNormal = v => normalizeDigits(String(v ?? "")).replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[‌\s]+/g, " ").trim().toLowerCase();
function commandPages() {
  const seen = new Set(), pages = [];
  for (const item of navItems) {
    const view = item.dataset.view; if (seen.has(view) || item.id === "manager-nav" || (typeof canView === "function" && !canView(view))) continue; seen.add(view);
    const space = item.closest("[data-space]")?.dataset.space || "patient";
    const group = item.closest(".nav-group")?.querySelector("[data-toggle-group]")?.firstChild?.textContent.replace(/^[۰-۹0-9]+\.\s*/, "").trim();
    pages.push({ kind: "page", text: item.querySelector("span:last-child")?.textContent || titles[view], sub: [spaceNames[space], group].filter(Boolean).join(" · "), run: () => navigateToView(view) });
  }
  return pages;
}
// جست‌وجوی هوشمند بیمار: نام (چند کلمه، بی‌توجه به ی/ي، ک/ك، فاصله و نیم‌فاصله، آ/ا)، موبایل (هر بخشی از آن، بی صفر اول)،
// کد ملی، شمارهٔ پرونده CRM، نوع و تاریخ عمل. نتیجه‌ها به ترتیب نزدیکی.
const commandLoose = v => commandNormal(v).replace(/آ/g, "ا").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/[إأ]/g, "ا");
function commandPatients(q) {
  const out = [], words = commandLoose(q).split(" ").filter(Boolean), digits = commandNormal(q).replace(/\D/g, "");
  if (!words.length) return out;
  for (const p of demo.people) {
    const cases = demo.state.cases.filter(c => c.personId === p.id), c = cases.at(-1), lead = demo.state.leads.filter(l => l.personId === p.id && l.owner).at(-1);
    const surg = demo.state.surgeries.filter(s => cases.some(k => k.id === s.caseId)).at(-1);
    const nc = p.nationalCode || cases.find(k => k.emr?.identity?.nationalCode)?.emr.identity.nationalCode || "", file = cases.find(k => k.crmPatientId)?.crmPatientId || "";
    const hay = commandLoose([p.name, surg?.type, surg ? sheetDate(surg.date) : "", demo.services[c?.service] || "", lead?.source || ""].join(" "));
    const phone = commandNormal(p.phone).replace(/\D/g, "");
    let score = 0;
    if (digits.length >= 4 && (phone.includes(digits.replace(/^0/, "")) || commandNormal(nc).includes(digits) || commandNormal(file) === digits)) score = digits.length >= 10 ? 100 : 60;
    else if (words.every(w => hay.includes(w))) score = commandLoose(p.name).startsWith(words[0]) ? 50 : 30;
    if (!score) continue;
    const sub = [c ? `پرونده · ${demo.services[c.service] || ""}` : lead ? `کال‌سنتر · ${lead.owner}` : "", surg ? `${surg.type} · ${jalaliText(surg.date)}` : "", p.phone ? faDigits(p.phone) : ""].filter(Boolean).join(" · ");
    const run = c ? () => openCase(c.id) : lead ? () => { const view = ownerView(lead.owner); (ccView[view] ||= { preset: "all", from: "", to: "", queue: "all", source: "all", open: null }).open = lead.id; ccView[view].mode = null; renderOperatorSheets(); navigateToView(view); } : null;
    if (run) out.push({ kind: "patient", text: p.name, sub, key: p.phone, score, run });
  }
  return out.sort((a, b) => b.score - a.score);
}
const commandActions = () => [
  { kind: "action", text: "لید جدید کال‌سنتر", sub: "ثبت سریع", run: () => { navigateToView(ownerView(staffName(internal.me)) || "ccsalmani"); byId(`${ownerView(staffName(internal.me)) || "ccsalmani"}-add`)?.click(); } },
  { kind: "action", text: "نوبت جدید", sub: "نوبت‌دهی مشترک", run: () => { navigateToView("appointments"); byId("demo-new-booking")?.click(); } },
  { kind: "action", text: "پذیرش جدید", sub: "ثبت پذیرش", run: () => navigateToView("reception") },
].filter(a => typeof canView !== "function" || canView(a.text.includes("لید") ? "ccsalmani" : a.text.includes("نوبت") ? "appointments" : "reception"));
{
  const dialog = el("dialog", undefined, "command"), input = el("input"), list = el("ul", undefined, "command-list"), hint = el("p", "↑ ↓ برای حرکت · Enter برای باز کردن · Esc برای بستن", "muted command-hint");
  input.type = "search"; input.placeholder = "نام، موبایل، کد ملی، شمارهٔ پرونده، نوع یا تاریخ عمل، یا نام صفحه…"; input.setAttribute("aria-label", "جست‌وجو"); list.setAttribute("role", "listbox");
  dialog.setAttribute("aria-label", "جست‌وجو و رفتن"); dialog.append(input, list, hint); document.body.append(dialog);
  let results = [], index = 0;
  const draw = () => {
    const q = commandNormal(input.value), match = r => !q || commandNormal(`${r.text} ${r.sub}`).includes(q) || (q.length >= 4 && /^\d+$/.test(q) && commandNormal(r.key).includes(q));
    const pages = commandPages().filter(match).slice(0, q ? 6 : 6), acts = commandActions().filter(match).slice(0, 3), patients = q ? commandPatients(input.value).slice(0, 10) : [];
    results = [...patients, ...acts, ...pages]; index = Math.min(index, Math.max(results.length - 1, 0));
    list.replaceChildren();
    const section = (label, rows) => { if (!rows.length) return; list.append(el("li", label, "command-group")); for (const r of rows) { const i = results.indexOf(r), li = el("li", undefined, `command-item${i === index ? " selected" : ""}`); li.setAttribute("role", "option"); li.setAttribute("aria-selected", String(i === index)); li.append(el("strong", r.text), el("small", r.sub)); li.addEventListener("click", () => go(i)); li.addEventListener("mousemove", () => { if (index !== i) { index = i; draw(); } }); list.append(li); } };
    section("بیماران", patients); section("کار سریع", acts); section(q ? "صفحه‌ها" : "رفتن سریع", pages);
    if (!results.length) list.append(el("li", "چیزی پیدا نشد.", "command-empty"));
  };
  const go = i => { const r = results[i]; if (!r) return; dialog.close(); try { r.run(); } catch (e) { console.warn(e); } };
  const open = () => { input.value = ""; index = 0; draw(); if (!dialog.open) dialog.showModal(); input.focus(); };
  input.addEventListener("input", () => { index = 0; draw(); });
  input.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); index = (index + (e.key === "ArrowDown" ? 1 : -1) + results.length) % Math.max(results.length, 1); draw(); list.querySelector(".selected")?.scrollIntoView({ block: "nearest" }); }
    if (e.key === "Enter") { e.preventDefault(); go(index); }
  });
  dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); });
  document.addEventListener("keydown", e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); open(); } });
  byId("command-open")?.addEventListener("click", open);
}
