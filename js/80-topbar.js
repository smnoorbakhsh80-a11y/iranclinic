"use strict";
// بالای صفحه: زنگ اعلان (منشن، ارجاع به بخش من، نامه، کار سپرده‌شده) و منوی آدمک (حساب من، رمز، پرداختی من، خروج).
// اعلانِ دیده‌شده در همین مرورگر نگه داشته می‌شود؛ اگر اجازه داده شود، اعلان تازه به‌صورت اعلان مرورگر هم می‌آید.
const notifKey = () => `clinic-notif-seen:${session.user?.username || internal.me}`;
const readSeen = () => { try { return JSON.parse(localStorage.getItem(notifKey()) || "{}"); } catch { return {}; } };
const writeSeen = v => { try { localStorage.setItem(notifKey(), JSON.stringify(v)); } catch {} };
function myNotifications() {
  const me = internal.me, unit = staff.find(s => s.id === me)?.unit, out = [];
  for (const c of internal.chats || []) for (const m of c.messages) if ((m.mentions || []).includes(me) && !m.readBy?.[me]) out.push({ id: `m:${m.id}`, at: m.at, text: `${staffName(m.from)} شما را در «${chatName(c)}» منشن کرد: ${m.text.slice(0, 60)}`, go: () => { chatState.open = c.id; navigateToView("chat"); } });
  for (const r of demo.state.deptReferrals || []) { if (r.status === "open" && r.to === unit) out.push({ id: `r:${r.id}`, at: r.at, text: `ارجاع از ${units[r.from]}: ${person(r.personId)} · ${r.reason}`, go: () => { refState.open = r.id; refState.to = "mine"; navigateToView("referrals"); } });
    if (r.status === "done" && r.from === unit && r.doneAt) out.push({ id: `rd:${r.id}`, at: r.doneAt, text: `ارجاع شما به ${units[r.to]} انجام شد: ${person(r.personId)}${r.result ? ` · ${r.result}` : ""}`, go: () => { refState.open = r.id; refState.to = "sent"; navigateToView("referrals"); } }); }
  for (const l of typeof myInbox === "function" ? myInbox().filter(letterUnread) : []) out.push({ id: `l:${l.id}:${letterLastAt(l)}`, at: letterLastAt(l), text: `نامه: ${l.subject} · از ${staffName(l.thread.at(-1)?.from || l.from)}`, go: () => { lettersState.box = "inbox"; lettersState.open = l.id; navigateToView("letters"); } });
  for (const t of typeof tasks === "object" ? tasks : []) if (t.status !== "done" && t.assignees.includes(me) && t.createdBy !== me) out.push({ id: `t:${t.id}`, at: t.createdAt, text: `کار تازه از ${staffName(t.createdBy)}: ${t.title}`, go: () => openTask(t.id) });
  // مدرک تازه‌ای که بیمار از پنل بیمار فرستاده: فقط برای کارشناس کال‌سنترِ مسئول همان بیمار (مالک آخرین لیدش).
  for (const x of typeof intake === "object" ? intake.data.docs : []) {
    if (x.source !== "portal" || !x.personId || (x.status !== "pending" && x.status !== "unmatched")) continue;
    const lead = demo.state.leads.filter(l => l.personId === x.personId).at(-1), mine = typeof leadsMyOwner === "function" ? leadsMyOwner() : "";
    if (!lead?.owner || mine !== lead.owner) continue;
    out.push({ id: `d:${x.id}`, at: x.receivedAt, text: `مدرک تازه از پنل بیمار: ${person(x.personId)} · ${intake.docTypes.find(t => t.id === x.docType)?.name || "مدرک"}`, go: () => { const c = x.caseId && demo.state.cases.find(k => k.id === x.caseId); if (c && typeof openCase === "function") openCase(c.id); else navigateToView(x.status === "unmatched" ? "intake" : "patientfiles"); } });
  }
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
{
  const actions = document.querySelector(".topbar-actions"), avatar = actions?.querySelector(".avatar");
  if (actions && avatar) {
    const bell = el("button", undefined, "notif-bell"); bell.type = "button"; bell.setAttribute("aria-label", "اعلان‌ها"); bell.setAttribute("aria-expanded", "false");
    bell.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>';
    const badge = el("span", "", "notif-badge"); badge.hidden = true; bell.append(badge);
    const panel = el("div", undefined, "topbar-pop notif-pop"); panel.hidden = true; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "اعلان‌ها");
    avatar.before(bell); actions.append(panel);
    const me = el("button", undefined, "avatar-btn"); me.type = "button"; me.setAttribute("aria-label", "حساب کاربری من"); me.setAttribute("aria-expanded", "false"); me.append(...avatar.childNodes); avatar.replaceWith(me);
    const mpop = el("div", undefined, "topbar-pop me-pop"); mpop.hidden = true; mpop.setAttribute("role", "menu"); actions.append(mpop);
    const close = () => { panel.hidden = mpop.hidden = true; bell.setAttribute("aria-expanded", "false"); me.setAttribute("aria-expanded", "false"); };
    const drawNotifs = () => { const seen = readSeen(), items = myNotifications(); panel.replaceChildren(el("strong", "اعلان‌ها"));
      if ("Notification" in window && Notification.permission === "default") panel.append(action("نمایش اعلان روی صفحهٔ کامپیوتر", () => Notification.requestPermission(), "text-button"));
      for (const n of items.slice(0, 25)) { const b = action("", () => { close(); n.go(); }, `notif-item${seen[n.id] ? "" : " new"}`); b.append(el("span", n.text), el("small", timestamp(n.at), "muted")); panel.append(b); }
      if (!items.length) panel.append(el("p", "اعلان تازه‌ای نیست.", "muted")); };
    const refresh = () => { if (!session.user && !session.demo) return; const seen = readSeen(), items = myNotifications(), fresh = items.filter(n => !seen[n.id]);
      badge.hidden = !fresh.length; badge.textContent = faDigits(fresh.length > 99 ? "99+" : fresh.length);
      // اعلان مرورگر فقط برای مورد تازه‌ای که قبلاً اعلام نشده
      if ("Notification" in window && Notification.permission === "granted") for (const n of fresh) if (!seen[`pushed:${n.id}`]) { try { new Notification("پرتال کلینیک", { body: n.text, tag: n.id }); } catch {} seen[`pushed:${n.id}`] = 1; writeSeen(seen); }
      if (!panel.hidden) drawNotifs(); };
    bell.addEventListener("click", () => { const open = panel.hidden; close(); if (!open) return; drawNotifs(); panel.hidden = false; bell.setAttribute("aria-expanded", "true"); const seen = readSeen(); for (const n of myNotifications()) seen[n.id] = seen[n.id] || 1; writeSeen(seen); badge.hidden = true; });
    me.addEventListener("click", () => { const open = mpop.hidden; close(); if (!open) return; mpop.replaceChildren();
      const u = session.user || {}; mpop.append(el("strong", staffName(internal.me) || u.name || "کاربر"), el("small", [u.username && `نام کاربری: ${u.username}`, u.role && `نقش: ${({ manager: "مدیر", owner: "دکتر" })[u.role] || u.role}`].filter(Boolean).join(" · "), "muted"));
      for (const [t, v] of [["حساب من و تغییر رمز", "account"], ["پرداختی من", "payroll"]]) mpop.append(action(t, () => { close(); navigateToView(v); }, "me-item"));
      if (!session.demo) mpop.append(action("خروج", async () => { await api("/api/auth/logout", {}); location.reload(); }, "me-item danger"));
      mpop.hidden = false; me.setAttribute("aria-expanded", "true"); });
    document.addEventListener("mousedown", e => { if (!actions.contains(e.target)) close(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
    setInterval(refresh, 20000); document.addEventListener("internal:changed", refresh); document.addEventListener("clinic:view", refresh); setTimeout(refresh, 3000);
  }
}
