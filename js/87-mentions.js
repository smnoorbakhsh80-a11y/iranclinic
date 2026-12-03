"use strict";
// منشن در همهٔ بخش‌های اداری (گفت‌وگو، نامه، صورت‌جلسه، کارها، برنامه‌ها، گزارش واحد، ارجاع): با تایپ «@» یا دکمهٔ «منشن» فهرست افراد باز می‌شود؛
// انتخاب هر نفر «@نام» را در متن می‌گذارد. با ثبت فرم، برای هر نفر منشن‌شده یک اعلان (زنگ بالای صفحه) ساخته می‌شود.
const MENTION_VIEWS = new Set(["chat", "letters", "minutes", "workdesk", "planner", "unitreports", "referrals", "mydesk", "myagenda", "contentplan", "admin"]);
let mentionBox = null, mentionFor = null, mentionAt = -1, mentionSel = 0;
const mentionView = node => node?.closest?.(".view")?.id?.replace("view-", "");
// بخش‌های اداری: هر متن؛ بقیهٔ بخش‌ها (پرونده، کال‌سنتر، پشتیبانی، …): هر متن بلند (شرح، توضیح، یادداشت).
const mentionable = t => !!mentionView(t) && !t.closest(".data-tools, .list-filters, .lab-sheet, .rx-table") && (t instanceof HTMLTextAreaElement || (MENTION_VIEWS.has(mentionView(t)) && t instanceof HTMLInputElement && ["text", "search", ""].includes(t.type)));
function mentionClose() { mentionBox?.remove(); mentionBox = null; mentionFor = null; mentionAt = -1; }
function mentionPeople(q) { const n = normalizeDigits(q || "").trim(); return staff.filter(s => s.id !== internal.me && (!n || s.name.includes(n) || (units[s.unit] || "").includes(n))).slice(0, 12); }
function mentionInsert(s) { const t = mentionFor; if (!t) return; const v = t.value, start = mentionAt >= 0 ? mentionAt : t.selectionStart, end = t.selectionStart, ins = `@${s.name} `; t.value = v.slice(0, start) + ins + v.slice(end); const p = start + ins.length; t.focus(); t.setSelectionRange(p, p); t.dispatchEvent(new Event("input", { bubbles: true })); mentionClose(); }
function mentionOpen(t, q) {
  mentionFor = t; mentionBox?.remove(); mentionBox = el("div", undefined, "mention-pop"); mentionBox.setAttribute("role", "listbox"); mentionBox.setAttribute("aria-label", "انتخاب فرد برای منشن");
  const list = mentionPeople(q); mentionSel = Math.min(mentionSel, Math.max(0, list.length - 1));
  list.forEach((s, i) => { const b = action("", () => mentionInsert(s), `mention-item${i === mentionSel ? " sel" : ""}`); b.setAttribute("role", "option"); b.append(el("strong", s.name), el("small", units[s.unit] || "", "muted")); b.addEventListener("mousedown", e => e.preventDefault()); mentionBox.append(b); });
  if (!list.length) mentionBox.append(el("p", "کسی با این نام نیست.", "muted"));
  document.body.append(mentionBox); const r = t.getBoundingClientRect(); mentionBox.style.top = `${scrollY + r.bottom + 4}px`; mentionBox.style.left = `${Math.max(8, Math.min(innerWidth - 268, scrollX + r.right - 260))}px`;
}
document.addEventListener("input", e => { const t = e.target; if (!mentionable(t)) return; const v = t.value.slice(0, t.selectionStart), m = /(^|\s)@([^\s@]{0,20})$/.exec(v); if (!m) { if (mentionBox && mentionAt >= 0) mentionClose(); return; } mentionAt = t.selectionStart - m[2].length - 1; mentionOpen(t, m[2]); });
document.addEventListener("keydown", e => { if (!mentionBox || e.target !== mentionFor) return; const items = [...mentionBox.querySelectorAll(".mention-item")]; if (!items.length) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); mentionSel = (mentionSel + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length; items.forEach((b, i) => b.classList.toggle("sel", i === mentionSel)); }
  else if (e.key === "Enter") { e.preventDefault(); items[mentionSel]?.click(); } else if (e.key === "Escape") mentionClose(); });
document.addEventListener("mousedown", e => { if (mentionBox && !mentionBox.contains(e.target) && e.target !== mentionFor) mentionClose(); });
// دکمهٔ «منشن» کنار هر متن بلند بخش‌های اداری: فهرست بدون تایپ باز می‌شود
document.addEventListener("focusin", e => { const t = e.target; if (!mentionable(t) || t.dataset.mentionBtn) return; t.dataset.mentionBtn = "1"; if (!(t instanceof HTMLTextAreaElement)) return;
  const b = action("منشن", () => { mentionAt = -1; mentionSel = 0; t.focus(); mentionOpen(t, ""); }, "text-button mention-btn"); b.setAttribute("aria-label", "منشن کردن یک نفر"); b.addEventListener("mousedown", ev => ev.preventDefault()); t.after(b); });
// ثبت منشن‌ها: هر فرمی در بخش‌های اداری که ارسال شود، نام‌های @دار متنش اعلان می‌گیرند (گفت‌وگو منشن خودش را دارد).
const mentionLog = () => (internal.mentions ||= []);
function mentionScan(root) { const view = mentionView(root); if (!view || view === "chat") return;
  for (const t of root.querySelectorAll("textarea, input[type=text], input:not([type])")) { const v = t.value || ""; if (!v.includes("@") || t.closest(".lab-sheet, .rx-table")) continue;
    for (const s of staff) if (s.id !== internal.me && v.includes(`@${s.name}`)) { const key = `${s.id}|${view}|${v.slice(0, 80)}`; if (mentionLog().some(m => m.key === key)) continue; mentionLog().push({ id: `mn-${mentionLog().length + 1}-${Date.now().toString(36)}`, key, to: s.id, from: internal.me, view, text: v.slice(0, 140), at: new Date().toISOString() }); } } }
document.addEventListener("submit", e => mentionScan(e.target), true);
document.addEventListener("click", e => { const b = e.target.closest?.("button"); if (b && /ارسال|ثبت|ذخیره|نهایی|افزودن|ابلاغ/.test(b.textContent || "")) { const f = b.closest("form, .panel, article, section"); if (f) mentionScan(f); } }, true);
myNotifications = (orig => () => { const out = orig(), me = internal.me; for (const m of mentionLog()) if (m.to === me) out.push({ id: `mn:${m.id}`, at: m.at, text: `${staffName(m.from)} شما را در «${titles?.[m.view] || m.view}» منشن کرد: ${m.text.slice(0, 60)}`, go: () => navigateToView(m.view) }); return out.sort((a, b) => String(b.at).localeCompare(String(a.at))); })(myNotifications);

// «نظر و اقدام من»: هر فرد دخیل در نامه، کار یا صورت‌جلسه نظر یا اقدام خودش را ثبت می‌کند (با @ برای منشن). بقیه فقط می‌خوانند.
const REMARK_TYPES = ["نظر", "اقدام انجام شد", "در حال انجام", "نیاز به کمک / تصمیم", "مخالفت یا اصلاح"];
function remarksBox(obj, people, status) {
  const box = el("fieldset", undefined, "bt-section remarks"), list = (obj.remarks ||= []); box.append(el("legend", `نظر و اقدام افراد (${faDigits(list.length)})`));
  const ol = el("ol", undefined, "remark-list"); for (const r of list) { const li = el("li", undefined, `remark ${r.type === "اقدام انجام شد" ? "done" : r.type.startsWith("نیاز") ? "need" : ""}`); li.append(el("strong", staffName(r.by)), el("span", r.type, "remark-type"), el("p", r.text), el("small", timestamp(r.at), "muted")); ol.append(li); }
  if (!list.length) ol.append(el("li", "هنوز نظر یا اقدامی ثبت نشده.", "muted")); box.append(ol);
  const me = internal.me, canAdd = people.includes(me) || (staff.find(s => s.id === me)?.unit === "management");
  if (!canAdd) { box.append(el("small", "فقط افراد همین مورد می‌توانند نظر و اقدام ثبت کنند.", "muted")); return box; }
  const row = el("div", undefined, "remark-add"), type = el("select"), text = el("textarea"); options(type, REMARK_TYPES, "نظر"); type.setAttribute("aria-label", "نوع"); text.maxLength = 500; text.rows = 2; text.placeholder = "نظر یا اقدام شما (برای منشن @ بزنید)"; text.setAttribute("aria-label", "نظر یا اقدام من");
  row.append(type, text, action("ثبت نظر و اقدام", () => { if (!text.value.trim()) { text.setAttribute("aria-invalid", "true"); return; } list.push({ by: me, type: type.value, text: text.value.trim(), at: new Date().toISOString() }); mentionScan(box); if (typeof storeSoon === "function") storeSoon(); box.replaceWith(remarksBox(obj, people, status)); if (status) message(status, "نظر و اقدام شما ثبت شد."); }, "refresh-button"));
  box.append(row); return box;
}
letterRecord = (orig => l => { const rec = orig(l); try { rec.append(remarksBox(l, [...letterParticipants(l)], "letters-status")); } catch {} return rec; })(letterRecord);
minutesRecord = (orig => m => { const rec = orig(m); try { rec.append(remarksBox(m, [m.chair, ...(m.attendees || []), m.owner].filter(Boolean), "minutes-status")); } catch {} return rec; })(minutesRecord);
adminRecord = (orig => t => { const rec = orig(t); try { (rec.querySelector(".bt-actions") || null) ? rec.querySelector(".bt-actions").before(remarksBox(t, [t.createdBy, ...(t.assignees || [])].filter(Boolean), "admin-status")) : rec.append(remarksBox(t, [t.createdBy, ...(t.assignees || [])].filter(Boolean), "admin-status")); } catch {} return rec; })(adminRecord);
// اعلان: نظر و اقدام تازهٔ دیگران روی موردی که من در آن دخیلم
myNotifications = (orig => () => { const out = orig(), me = internal.me;
  const push = (obj, people, label, go) => { if (!people.includes(me)) return; for (const r of obj.remarks || []) if (r.by !== me) out.push({ id: `rm:${label}:${r.at}`, at: r.at, text: `${staffName(r.by)} در «${label}»: ${r.type} · ${r.text.slice(0, 50)}`, go }); };
  for (const l of internal.letters || []) push(l, [...letterParticipants(l)], l.subject, () => { lettersState.open = l.id; navigateToView("letters"); });
  for (const t of tasks || []) push(t, [t.createdBy, ...(t.assignees || [])], t.title, () => openTask(t.id));
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at))); })(myNotifications);
