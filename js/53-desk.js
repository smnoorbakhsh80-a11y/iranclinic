"use strict";
// «کارهای امروز من» برای هر نقش + منوی هر نقش. هر صف شمارش و دکمهٔ رفتن به همان صفحه دارد؛ مدیر «سلامت عملیات» همهٔ بخش‌ها را می‌بیند.
// منوی فضای بیمار فقط گروه‌های واحد کاربر را نشان می‌دهد؛ «همهٔ بخش‌ها» برای وقتی که کاری بیرون از واحد لازم است.

const roleGroups = {
  callcenter: ["nav-sales-items", "nav-booking-items", "nav-club-items"],
  reception: ["nav-booking-items", "nav-reception-items", "nav-reception-items"],
  room: ["nav-reception-items", "nav-doctor-items", "nav-reception-items"],
  support: ["nav-support-items", "nav-reception-items", "nav-club-items"],
  nutrition: ["nav-support-items", "nav-reception-items"],
  marketing: ["nav-sales-items", "nav-club-items"],
  finance: ["nav-reception-items", "nav-reception-items", "nav-booking-items"],
  beauty: ["nav-beauty-items", "nav-club-items", "nav-reception-items"],
};
const deskState = { showAll: false };
const myUnit = () => staff.find(s => s.id === internal.me)?.unit || "management";
function applyRoleNav() {
  if (typeof applyPermNav === "function") return applyPermNav(); // دسترسی از نقش کاربر (56-auth)
  const unit = myUnit(), allowed = roleGroups[unit], nav = document.querySelector('.nav-list[data-space="patient"]'); if (!nav) return;
  for (const g of nav.querySelectorAll(".nav-group")) { const id = g.querySelector("[data-toggle-group]")?.getAttribute("aria-controls"); const managerOnly = g.dataset.roleGroup === "manager"; g.hidden = !deskState.showAll && ((managerOnly && unit !== "management") || (!!allowed && !allowed.includes(id))); }
  let t = byId("nav-show-all"); if (!t) { t = action("", () => { deskState.showAll = !deskState.showAll; applyRoleNav(); }, "text-button nav-show-all"); t.id = "nav-show-all"; nav.querySelector(".more-menu")?.append(t); }
  t.hidden = unit === "management"; t.textContent = deskState.showAll ? "فقط بخش‌های واحد من" : "نمایش همهٔ بخش‌ها";
}
const myName = () => staffName(internal.me);
const dayOf = x => String(x || "").slice(0, 10);
function deskQueues() {
  const st = demo.state, unit = myUnit(), me = internal.me, name = myName(), t = todayISO, Q = [];
  const q = (title, items, view, hint = "", prep) => { if (typeof canView !== "function" || canView(view)) Q.push({ title, n: Array.isArray(items) ? items.length : items, view, hint, prep }); };
  const myThreads = inbox.data.threads.filter(x => x.assignee === me && x.status !== "closed");
  // برنامه‌های «اهداف و برنامه‌ریزی»: مرحلهٔ بعدیِ برنامه‌های من که موعدش امروز یا گذشته است، و یادآورهای امروز.
  { const ments = (internal.chats || []).flatMap(c => c.messages.filter(m => (m.mentions || []).includes(me) && !m.readBy?.[me]).map(m => ({ c, m }))); if (ments.length) Q.push({ title: "شما را در گفت‌وگو منشن کرده‌اند", n: ments.length, view: "chat", hint: ments.slice(0, 2).map(x => `${staffName(x.m.from)}: ${x.m.text.slice(0, 40)}`).join(" · ") }); }
  // ارجاع‌های باز به بخش من (صفحهٔ «ارجاع بین بخش‌ها»)
  { const refs = (demo.state.deptReferrals || []).filter(r => r.status === "open" && (r.assignee ? r.assignee === me : r.to === unit)); if (refs.length) Q.push({ title: "ارجاع از بخش‌های دیگر به بخش من", n: refs.length, view: "referrals", hint: refs.slice(0, 3).map(r => `${units[r.from]}: ${r.reason}`).join(" · ") }); }
  const myPlans = (internal.plans || []).filter(p => p.owner === me && p.steps?.some(s => !s.done));
  const planDue = myPlans.filter(p => { const nx = p.steps.find(s => !s.done); return nx?.due && nx.due <= t; });
  const planRem = (internal.plans || []).filter(p => p.owner === me && (p.reminders || []).some(r => !r.fired && String(r.at || r.date || "").slice(0, 10) <= t));
  if (planDue.length || planRem.length) Q.push({ title: "برنامه‌های من (اهداف و برنامه‌ریزی)", n: new Set([...planDue, ...planRem]).size, view: "planner", hint: planDue.slice(0, 3).map(p => `${p.title}: ${p.steps.find(s => !s.done)?.text || ""}`).join(" · ") });
  if (unit === "callcenter" || me === "abdollahi") {
    const mine = l => l.owner === name || (me === "abdollahi" && l.owner === "مسئول آمپول");
    q("لید تازه بدون تماس و نوبت", st.leads.filter(l => mine(l) && l.result === "نیاز به پیگیری" && !st.appointments.some(a => a.personId === l.personId) && !st.salesFollowups.some(f => f.leadId === l.id && f.status !== "open")), "saleswork");
    q("پیگیری فروش سررسیدشده", st.salesFollowups.filter(f => f.status === "open" && f.dueAt <= demo.now() && mine(st.leads.find(l => l.id === f.leadId) || {})), "saleswork");
    q("عدم حضور برای نوبت مجدد", st.appointments.filter(a => a.status === "no_show" && mine(st.leads.find(l => l.id === a.leadId) || a) && !st.appointments.some(b => b.personId === a.personId && b.date > a.date)), "saleswork");
    q("تماس بی‌پاسخ برای تماس برگشتی", voip.data.callbacks.filter(b => b.status === "open" && [name, me].includes(b.owner || b.assignee)), "voip");
    // نوبت عمل قوتی برای لیدهای من + پیگیری مدارک قبل عمل (آزمایش، آندوسکوپی، سونو، اکو…) با کال‌سنتر است.
    const myCase = s => { const c = st.cases.find(c => c.id === s.caseId); return c && st.leads.some(l => l.personId === c.personId && l.service === "surgery" && mine(l)); };
    const upcoming = st.surgeries.filter(s => s.status === "planned" && s.date >= t && myCase(s));
    q("نوبت عمل تازه برای بیماران من", upcoming.filter(s => s.date <= addDaysIso(t, 30)), "preopcheck", "تاریخ عمل را به بیمار اطلاع دهید");
    q("مدارک قبل عمل ناقص (آزمایش، آندوسکوپی، …)", upcoming.filter(s => /اسلیو|بای/.test(s.type) && demo.mizitoChecklist(s.caseId).filter(i => i.index !== undefined && !i.done).length), "preopcheck");
  }
  if (me === "owner" || me === "ghouti") {
    q("مشاوره‌های من", (st.consults || []).filter(c => c.status === "open" && c.owner === name && (!c.date || c.date <= t)), "consults", "", () => { Object.assign(consultsState, {ready:true, preset:"all", from:"", to:"", open:null, status:"open", type:"all"}); });
  }
  if (unit === "reception") {
    q("نوبت امروز منتظر حضور", st.appointments.filter(a => a.date === t && a.status === "booked"), "clinicday");
    q("حاضرشده بدون پذیرش", st.appointments.filter(a => a.status === "arrived" && !st.receptions.some(r => r.appointmentId === a.id)), "reception");
    q("پذیرش منتظر صندوق", st.receptions.filter(r => !r.invoice && !r.importedHistorical && !fin.data.bills.some(b => b.appointmentId === r.appointmentId)), "billing", "", () => { billState.status = "open"; billState.preset = "all"; });
    q("مدرک سایت منتظر بررسی", intake.data.docs.filter(x => x.status === "pending"), "intake");
  }
  if (unit === "room") {
    const planned = st.surgeries.filter(s => s.status === "planned");

    q("قبل عمل ناقص (۷ روز آینده)", planned.filter(s => s.date >= t && s.date <= addDaysIso(t, 7) && /اسلیو|بای/.test(s.type) && (demo.state.cases.find(c => c.id === s.caseId)?.mizitoChecklist || []).filter(Boolean).length < 8), "preopcheck");
    q("عمل گذشته با ایراد (تأیید انجام، مالی، اقلام)", fin.surgeryControl().filter(x => x.issues.length && !st.surgeries.find(s => s.id === (x.surgery?.id || x.id))?.importedHistorical), "surgerycontrol", "سوابق واردشدهٔ آبان در صفحهٔ کنترل عمل دیده می‌شوند");
  }
  if (unit === "support" || unit === "nutrition") {
    if (unit !== "nutrition") {
      q("پیگیری ویزیت سررسیدشده", st.followups.filter(f => f.status !== "done" && f.dueDate <= t && (unit === "management" || f.owner === name)), "supportvisits");
      q("کار باشگاه (آمپول در خطر، NPS پایین)", club.data.tasks.filter(x => x.status === "open" && x.owner === "support" && x.due <= t), "club", "", () => { clubState.tab = "tasks"; });
    }
    if (unit === "nutrition") q("ویزیت تغذیه باز", (st.nutritionVisits || []).filter(v => v.status === "open" && v.dueDate <= t), "nutrition");
  }
  if (unit === "beauty") {
    const mine = c => c.seller === name || c.seller === me;
    q("پیگیری زیبایی امروز و عقب‌افتاده", beauty.data.calls.filter(c => mine(c) && c.nextDate && c.nextDate <= t), "beautycalls", "", () => { beautyState.view = "due"; });
    q("موعد تکرار خدمت زیبایی (یک هفتهٔ آینده و گذشته)", typeof beautyRepeatList === "function" ? beautyRepeatList().filter(x => !x.contacted && x.left <= 7) : [], "beautyrepeat");
    q("رزرو زیبایی منتظر نتیجه", beauty.data.calls.filter(c => mine(c) && c.serviceStatus === "رزرو شد" && c.bookedDate < t), "beautycalls", "", () => { beautyState.view = "booked"; });
    q("تماس مشاور پوست و مو (باشگاه)", club.data.tasks.filter(x => x.status === "open" && x.owner === "beauty" && x.due <= t), "club", "", () => { clubState.tab = "tasks"; });
  }
  if (unit === "finance") {
    q("عمل رزروشده بدون مالی", st.surgeries.filter(s => s.status === "planned" && !s.finance), "patientfinance");
    q("درخواست اقساط از مشاورهٔ قوتی", (st.financeRequests || []).filter(r => r.status === "open"), "fin-installments", "بیمار برای پرداخت قسطی به مالی ارجاع شده");
    q("تنخواه منتظر تأیید", fin.data.costs.filter(c => c.approval?.status === "pending"), "fin-pettycash");
    q("چک سررسیدگذشته (معوق)", fin.overdueCheques(), "fin-cheques");
    q("چک با سررسید امروز تا چند روز آینده", fin.dueCheques(), "fin-cheques");
    q("قسط سررسیدگذشته", fin.data.installments.filter(i => i.status !== "paid" && i.dueDate < t), "fin-installments");
    q("درخواست عودت ودیعه", fin.data.deposits.flatMap(d2 => d2.refunds.filter(r => r.status === "requested" || r.status === "pending")), "fin-deposits");
    q("فاکتور بیمارستانی وصول‌نشده", fin.data.companyInvoices.filter(x => x.status !== "settled"), "fin-treasury");
    q("ثبت خودکار مالی ناموفق", fin.syncErrors(), "fin-vouchers");
    q("کسری انبار (فاکتور خرید ثبت نشده)", fin.negativeStock(), "inv-products");
  }
  if (unit === "marketing") {
    q("محتوای امروز و عقب‌افتاده", internal.content.filter(c => c.owner === me && c.date && c.date <= t && !/منتشر/.test(c.status || "")), "contentplan");
  }
  if (me === "manager") {
    q("هشدار اتوماسیون مسیر بیمار", pa.diagnose(), "reportsmgmt", "از قواعد قبل عمل، تغذیه، مشاوره و پشتیبانی");
    q("نامهٔ منتظر تصمیم من", awaitingMyDecision(), "letters");
  }
  return Q;
}
const addDaysIso = (iso, n) => { const x = new Date(`${iso}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
function renderDesk() {
  const root = byId("mydesk-root"); if (!root) return; root.replaceChildren(); fin.sync(); club.sync(); beauty.sync();
  const unit = myUnit(), Q = deskQueues(), todo = Q.filter(x => x.n), idle = Q.filter(x => !x.n);
  root.append(el("p", `${myName()} · ${units[unit]} — ${todo.length ? `${faDigits(todo.reduce((a, x) => a + x.n, 0))} کار در ${faDigits(todo.length)} صف` : "کاری در صف شما نیست."}`, "data-message"));
  const grid = el("div", undefined, "desk-grid");
  for (const x of todo) { const card = el("article", undefined, "panel desk-card"); card.append(el("strong", faDigits(x.n)), el("span", x.title), ...(x.hint ? [el("small", x.hint, "muted")] : []), action("رفتن", () => { x.prep?.(); navigateToView(x.view); }, "text-button")); card.addEventListener("click", e => { if (!e.target.closest("button")) card.querySelector(".text-button").click(); }); grid.append(card); }
  root.append(grid);
  if (idle.length) root.append(el("p", `بدون کار: ${idle.map(x => x.title).join("، ")}`, "muted"));
  const internalTodo = (typeof myTaskBuckets === "function" ? myTaskBuckets() : null);
  if (internalTodo) { const n = Object.values(internalTodo).reduce((a, v) => a + (Array.isArray(v) ? v.length : 0), 0); if (n) root.append(action(`${faDigits(n)} کار داخلی و نامه در «میز کار» داخلی`, () => navigateToView("workdesk"), "text-button")); }
}
document.addEventListener("clinic:view", e => { if (e.detail === "mydesk") renderDesk(); applyRoleNav(); });
byId("internal-me")?.addEventListener("change", () => { deskState.showAll = false; applyRoleNav(); if (location.hash === "#mydesk") renderDesk(); });
applyRoleNav(); if (location.hash === "#mydesk") renderDesk();

// عنوان تکراری: عنوان صفحه بالای صفحه هست؛ عنوان هم‌نام داخل بخش پنهان می‌شود (توضیح زیر آن می‌ماند).
document.addEventListener("clinic:view", e => { const v = byId(`view-${e.detail}`), h = v?.querySelector(":scope > .section-heading h2"); if (h) h.classList.toggle("visually-hidden", h.textContent.trim() === (titles[e.detail] || "").trim()); });
