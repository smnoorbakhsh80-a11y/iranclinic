"use strict";
// ورود کاربران، دسترسی بر اساس چارت سازمانی، «حساب من»، «پرداختی من» و «کاربران و دسترسی‌ها».
// اجرای واقعی: ورود با نام کاربری و رمز (سرور، auth.py)؛ منو و صفحه‌ها بر اساس دسترسی نقش؛ رمز موقت در اولین ورود عوض می‌شود.
// اجرای دمو: بدون رمز؛ «کاربر» بالای صفحه از روی همان چارت انتخاب می‌شود تا دسترسی هر نقش دیده شود.
// پرداختی: این پنل حقوق را نمی‌خواند و نگه نمی‌دارد؛ صفحهٔ «پرداختی من» خود اپ نوربخش را با ورود جداگانه‌اش باز می‌کند.

const session = { authorized: false, demo: true, user: null, roster: [], roles: {}, nbAppUrl: "" };
// دسترسی ← گروه منو یا صفحه
const permGroups = { sales: "nav-sales-items", booking: "nav-booking-items", reception: "nav-reception-items", doctor: "nav-doctor-items", support: "nav-support-items", beauty: "nav-beauty-items", club: "nav-club-items", fin: "nav-fin-items", marketing: "nav-marketing-items", reports: "nav-reports-items", tools: "nav-tools-items" };
// دسترسی هر صفحهٔ فضای بیمار (مستقل از گروه منو؛ چند دسترسی = هر کدام کافی است)
const patientViewPerms = { ccsalmani: "sales", ccmohseni: "sales", ccampoule: ["sales","ampoule"], surgeryleads: "sales", ampoulepool: ["sales","ampoule"], instagramleads: ["sales", "leadentry"], websiteintake: ["sales", "leadentry"], saleswork: "sales", consults: ["sales", "doctor"],
  appointments: ["booking","support","beauty"], clinicday: ["booking","beauty"], schedule: ["booking", "doctor", "reception"], reception: "reception", admitted: ["reception","beauty"], intake: "reception", billing: ["finance-p", "fin-reception"], patientaccount: ["finance-p", "fin-reception"],
  hospital: ["doctor", "surgery"], doctors: ["doctor", "surgery", "reception"], preopcheck: ["doctor", "reception", "preop", "surgery"], patientfinance: ["finance-p", "surgery"], doctor: ["doctor", "surgery"], surgerycontrol: ["finance-p", "surgery"],
  supportvisits: "support", postop: "support", nutrition: ["support", "sales"], groupsessions: "support", beautycalls: "beauty", beautyconsult: "beauty", beautysales: "beauty", beautyrepeat: "beauty", beautyfile: "beauty", ampoulefile: ["ampoule", "support", "doctor", "sales"], beautyentry: "beauty",
  club: "club", sms: "club", voip: ["club", "sales", "reception", "support"] };
// قوتی (room-fin): فقط دیدن چک، اقساط، شرکت‌ها و صرافی، تحلیل ماهانهٔ عمل و بنچمارک؛ ثبت مالی همچنان فقط برای نقش‌های مالی.
const permViews = { targets: "desk", auditlog: "*", demowalkthrough: "*", integrationmap: "*", scenarios: "*", "fin-cheques": ["fin", "room-fin"], "fin-installments": ["fin", "room-fin"], "fin-treasury": ["fin", "room-fin"], "fin-surgerymonth": ["fin"], "fin-reports": ["fin", "room-fin"], mgmtreport: ["reports"], benchmark: ["reports", "room-fin"], contentsheet:"marketing", adsmanual:"marketing", reportsmgmt:"reports", ...patientViewPerms, mydesk: "desk", referrals: "desk", myagenda: "desk", myreport: "desk", inbox: "inbox", overview: "overview", workdesk: "workdesk", admin: "admin", planner: "planner", minutes: "minutes", chat: "chat", letters: "letters", unitreports: "unitreports", planner: "planner", minutes: "minutes", chat: "chat", letters: "letters", unitreports: "unitreports", payroll: "payroll", account: "account", users: "*", scenarios: "*", demowalkthrough: "*", integrationmap: "*" };
function rosterFor(staffId) { return session.roster.find(r => r.staffId === staffId); }
function permsFor(staffId) {
  if (!session.demo && session.user && (session.user.role !== "manager" || staffId === session.user.staffId)) return session.user.perms;
  const r = rosterFor(staffId); if (r) return r.perms;
  const unit = staff.find(s => s.id === staffId)?.unit; // کارمند نمایشی بیرون از چارت
  return unit === "management" ? ["*"] : ["desk", "inbox", "patientfiles", "workdesk", "admin", "planner", "minutes", "chat", "letters", "unitreports", "payroll", "account", ...Object.entries(roleGroups[unit] ? Object.fromEntries(Object.entries(permGroups).filter(([, g]) => roleGroups[unit].includes(g))) : {}).map(([p]) => p)];
}
const can = (perm, who = internal.me) => { const p = permsFor(who); return p.includes("*") || p.includes(perm); };
function viewPerm(view) {
  if (permViews[view]) return permViews[view];
  const item = document.querySelector(`.nav-item[data-view="${view}"]:not(.nav-narrow *)`), gid = item?.closest(".nav-group-items")?.id;
  if (gid === "nav-mail-items") return "chat";
  return Object.entries(permGroups).find(([, g]) => g === gid)?.[0] || (item ? "desk" : "*");
}
function canView(view) { if (view === "overview" && session.authorized && !session.demo) return session.user?.role === "manager"; if (internal.me === "abdollahi" && ["ccampoule","ampoulepool","saleswork"].includes(view)) return true; if (view === "patientfiles") return can("patientfiles"); const pv = patientViewPerms[view]; if (Array.isArray(pv)) return pv.some(p => can(p)); if (view === "fin-pettycash" && typeof fin === "object" && fin.boxes.some(b => b.holder === internal.me)) return true; const perm = viewPerm(view); return Array.isArray(perm) ? perm.some(p => can(p)) : can(perm); }
// منوها: گروه‌ها و آیتم‌های بالایی بر اساس دسترسی
function applyPermNav() {
  // هر آیتم با دسترسی خودش؛ گروهی که هیچ آیتم مجاز ندارد پنهان می‌شود.
  for (const item of document.querySelectorAll(".nav-subitem[data-view]")) item.hidden = !canView(item.dataset.view);
  for (const g of document.querySelectorAll(".nav-group")) { const gid = g.querySelector("[data-toggle-group]")?.getAttribute("aria-controls"); g.hidden = ![...g.querySelectorAll(".nav-subitem[data-view]")].some(i => !i.hidden); }
  for (const item of document.querySelectorAll(".nav-list > .nav-item[data-view]")) item.hidden = !canView(item.dataset.view);
  const sw = byId("nav-show-all"); if (sw) sw.hidden = true; // دسترسی با نقش است، نه با دکمه
}
// جلوگیری از باز شدن صفحهٔ خارج از دسترسی (لینک مستقیم، جست‌وجو، دکمهٔ مرحلهٔ بعد)
document.addEventListener("clinic:view", e => { if (!canView(e.detail)) { setTimeout(() => { navigateToView("mydesk"); message("mydesk-status", `«${titles[e.detail] || e.detail}» در دسترسی نقش شما نیست؛ اگر لازم است از مدیر بخواهید.`, true); }); } applyPermNav(); });

// اجرای واقعی: همهٔ نمونه‌های ساختگی دمو پاک می‌شود (پیام، نامه، گزارش، محتوا، کار، برنامه، صورتجلسه، رقیب نمونه،
// مشاوره و تغذیهٔ نمونه، تماس‌های ساختگی وویپ، موجودی اول دورهٔ ساختگی). گروه‌های گفت‌وگو می‌مانند. پیامک تا وصل شدن درگاه ارسال نمی‌شود.
function clearDemoSamples() {
  for (const k of ["letters", "reports", "decisions", "content", "plans", "minutes", "competitors"]) if (Array.isArray(internal[k])) internal[k].length = 0;
  for (const c of internal.chats) c.messages.length = 0; internal.read = {};
  tasks.length = 0;
  const st = demo.state; for (const k of ["consults", "nutritionVisits", "productPurchases", "automationLog"]) if (Array.isArray(st[k])) st[k].length = 0; st.groupSessions = {}; st.preopLog = {};
  voip.data.calls.length = 0; voip.data.callbacks.length = 0; club.settings.gateway = "off";
  // موجودی اول دوره باید با انبارگردانی واقعی ثبت شود
  fin.data.moves.length = 0; fin.data.vouchers.length = 0; for (const y of fin.fiscalYears) y.lastRefNo = 0;
}
// ── ورود (اجرای واقعی) ─────────────────────────────────────────
const api = async (path, body) => { const r = await fetch(path, body ? { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { credentials: "same-origin" }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "درخواست انجام نشد."); return j; };
function loginScreen(mustChange = false, notice = "") {
  let box = byId("login-screen"); if (box) box.remove();
  box = el("div", undefined, "login-screen"); box.id = "login-screen"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
  const card = el("form", undefined, "panel login-card"), msg = el("p", "", "data-message"); msg.setAttribute("role", "status");
  card.append(el("h2", mustChange ? "ساخت رمز شخصی" : "ورود به پرتال کلینیک"), el("p", mustChange ? "رمز موقت را با رمز شخصی خودتان عوض کنید: دست‌کم ۱۲ نویسه، با حرف و عدد." : "نام کاربری و رمزی که مدیر داده را وارد کنید.", "muted"));
  const inp = (label, type, auto) => { const l = el("label", undefined, "bt-field"), i = el("input"); i.type = type; i.autocomplete = auto; i.required = true; l.append(el("span", label), i); card.append(l); return i; };
  const a = mustChange ? inp("رمز موقت یا فعلی", "password", "current-password") : inp("نام کاربری", "text", "username"), b = inp(mustChange ? "رمز تازه" : "رمز", "password", mustChange ? "new-password" : "current-password"), c = mustChange ? inp("تکرار رمز تازه", "password", "new-password") : null;
  const go = el("button", mustChange ? "ذخیرهٔ رمز" : "ورود", "refresh-button"); go.type = "submit"; card.append(go, msg); box.append(card); document.body.append(box); a.focus();
  if (!mustChange) card.append(action("رمزم را فراموش کرده‌ام", () => recoveryScreen(card, a.value), "text-button"));
  msg.textContent = notice;
  card.addEventListener("submit", async e => { e.preventDefault(); go.disabled = true; try {
    if (mustChange) { if (b.value !== c.value) throw new Error("تکرار رمز با رمز تازه یکی نیست."); await api("/api/auth/password", { old: a.value, new: b.value }); }
    else { const r = await api("/api/auth/login", { username: a.value, password: b.value }); if (r.user.mustChange) { loginScreen(true); return; } }
    location.reload();
  } catch (err) { msg.textContent = err.message; msg.classList.add("warning"); go.disabled = false; } });
}
function recoveryScreen(previous, username = "", confirm = false) {
  const form = el("form", undefined, "panel login-card"), status = el("p", "", "data-message");
  status.setAttribute("role", "status");
  form.append(el("h2", "بازیابی رمز"));
  const input = (label, type, autocomplete, max) => {
    const i = el("input"); i.type = type; i.autocomplete = autocomplete; i.maxLength = max; i.required = true;
    const wrapper = el("label", undefined, "bt-field"); wrapper.append(el("span", label), i); form.append(wrapper); return i;
  };
  const user = input("نام کاربری", "text", "username", 32); user.value = username; user.readOnly = confirm;
  let code, password, repeat;
  if (confirm) {
    status.textContent = "اگر شمارهٔ بازیابی حساب ثبت شده باشد، کد پیامک می‌شود. کد تا ۱۰ دقیقه اعتبار دارد.";
    code = input("کد ۸ رقمی پیامک", "text", "one-time-code", 8); code.inputMode = "numeric";
    password = input("رمز تازه (۱۲ نویسه یا بیشتر، با حرف و عدد)", "password", "new-password", 128); password.minLength = 12;
    repeat = input("تکرار رمز تازه", "password", "new-password", 128);
  }
  const submit = submitButton(confirm ? "ثبت رمز تازه" : "دریافت کد");
  form.append(submit, status);
  if (confirm) form.append(action("تغییر نام کاربری یا درخواست دوباره", () => recoveryScreen(form, user.value), "text-button"));
  form.append(action("بازگشت به ورود", () => loginScreen(), "text-button"));
  previous.replaceWith(form);
  (confirm ? code : user).focus();
  form.addEventListener("submit", async e => {
    e.preventDefault(); submit.disabled = true;
    try {
      if (confirm) {
        if (password.value !== repeat.value) throw new Error("تکرار رمز با رمز تازه یکی نیست.");
        await api("/api/auth/recovery/confirm", { username: user.value, code: code.value, password: password.value });
        loginScreen(false, "رمز تازه ثبت شد. دوباره وارد شوید.");
      } else {
        await api("/api/auth/recovery/request", { username: user.value.trim() });
        if (form.isConnected) recoveryScreen(form, user.value.trim(), true);
      }
    } catch (err) { status.textContent = err.message; status.classList.add("warning"); }
    finally { submit.disabled = false; }
  });
}
async function startSession() {
  try { const me = await api("/api/auth/me"); Object.assign(session, { demo: !!me.demo, user: me.user || null, roster: me.roster || [], roles: me.roles || {}, nbAppUrl: me.nbAppUrl || "" });
    // اجرای واقعی: فهرست کارکنان همان کاربران فعال سرور است (افراد نمایشی و حذف‌شده در انتخاب‌ها نمی‌آیند)
    if (!me.demo && Array.isArray(me.staff) && me.staff.length) { for (const s of staff) staffFormer.set(s.id, s.name); staff.length = 0; for (const s of me.staff) if (!staff.some(x => x.id === s.id)) staff.push({ id: s.id, name: s.name, unit: s.unit }); } }
  catch { document.body.classList.add("auth-locked"); loginScreen(false); return; }
  if (!session.demo) {
    if (!session.user) { document.body.classList.add("auth-locked"); loginScreen(false); return; }
    if (session.user.mustChange) { document.body.classList.add("auth-locked"); loginScreen(true); return; }
    // کاربر واقعی: «کاربر» بالای صفحه قفل است؛ مدیر برای دیدن میز دیگران همچنان می‌تواند عوض کند.
    if (!staff.some(s => s.id === session.user.staffId)) staff.push({ id: session.user.staffId, name: session.user.name, unit: session.user.unit });
    // دادهٔ واقعی: هیچ دادهٔ نمایشی (تماس ساختگی وویپ) نمی‌ماند؛ پیامک تا وصل شدن درگاه ارسال نمی‌شود؛ اطلاعات آبان بارگذاری می‌شود.
    clearDemoSamples();
    // بارگذاری سریع‌تر: همهٔ درخواست‌های مستقل از همین حالا موازی شروع می‌شوند؛ پردازش همچنان به همان ترتیب قبلی است.
    { const pre = new Map(), u = session.user, mgr = u.role === "manager", has = p => mgr || (u.perms || []).includes(p);
      const pf = url => pre.set(url, fetch(url, { credentials: "same-origin", cache: "no-store" }));
      pf("/api/aban-review"); pf("/api/crm-reception-spec"); pf("/api/integrations/status"); pf("/api/store/pull?since=0");
      if (has("fin") || has("beauty")) pf("/api/finance-snapshot?period=1405-08");
      if (has("marketing")) pf("/api/ads-sheet");
      const realFetch = window.fetch.bind(window);
      window.fetch = (url, opts) => { const key = typeof url === "string" ? url : ""; if (pre.has(key) && !(opts && opts.method && opts.method !== "GET")) { const p = pre.get(key); pre.delete(key); return p.catch(() => realFetch(url, opts)); } return realFetch(url, opts); };
      setTimeout(() => pre.clear(), 60000); }
    session.aban = typeof loadAbanWorkflow === "function" ? await loadAbanWorkflow() : null;
    // اگر دادهٔ پایه کامل نیامد، یک بار دیگر از نو (پیش از روشن شدن ذخیره).
    if (!session.aban && typeof loadAbanWorkflow === "function") { await new Promise(r => setTimeout(r, 1500)); session.aban = await loadAbanWorkflow(); }
    // درگاه پیامک واقعی (پیام رسان) فقط اگر کلید روی سرور تنظیم شده باشد؛ هر پیام از سرور با قواعد باشگاه ارسال می‌شود.
    try { const ist = await api("/api/integrations/status"); if (ist.sms) { club.settings.gateway = "server"; club.setGateway(m => { const p = demo.people.find(x => x.id === m.personId); if (!p?.phone) return { status: "failed", reason: "بیمار شمارهٔ موبایل ندارد" }; api("/api/integrations/sms/send", { id: m.id, to: p.phone, text: m.text, line: m.line }).then(r => { m.status = r.status === "sent" ? "sent" : "failed"; }).catch(e => { m.status = "failed"; m.reason = e.message; }); return { status: "sent" }; }); } } catch { }
    // داشبورد مالی مدیر (مبنای مالی) با همین ورود باز می‌شود؛ رمز جداگانه لازم نیست.
    if (session.user.role === "manager" && typeof restoreManagerSession === "function") restoreManagerSession();
    if (typeof loadCrmReceptionSpec === "function") session.crmReception = await loadCrmReceptionSpec();
    if (["manager"].includes(session.user.role) || session.user.perms.includes("fin") || session.user.perms.includes("beauty")) session.finance = typeof loadFinanceSnapshot === "function" ? await loadFinanceSnapshot() : null;
    document.body.classList.add("real-session"); // اجرای واقعی: انتخاب کاربر و دکمهٔ نام تکراری پنهان؛ فقط منوی آدمک
    const sel = byId("internal-me"); internal.me = session.user.staffId; if (sel) { if (![...sel.options].some(o => o.value === internal.me)) sel.append(new Option(session.user.name, internal.me)); sel.value = internal.me; sel.disabled = session.user.role !== "manager"; sel.dispatchEvent(new Event("change")); }
    // ذخیرهٔ دائمی: بعد از ساخت همهٔ دادهٔ پایه، ثبت‌های ذخیره‌شده روی آن می‌نشیند و از این به بعد هر تغییر ذخیره می‌شود.
    if (typeof storeInit === "function") session.store = await storeInit();
    if (typeof ads === "object") Object.values(ads.data.sources).forEach(rememberAdSource);
  } else {
    // دمو: فهرست «کاربر» همان چارت سازمانی است (بدون رمز)
    const sel = byId("internal-me"); if (sel) { for (const r of session.roster) if (!staff.some(s => s.id === r.staffId)) staff.push({ id: r.staffId, name: r.name, unit: r.unit }); options(sel, staff.map(x => { const r = rosterFor(x.id); return { id: x.id, name: r ? `${r.name} · ${r.roleName}` : `${x.name} · ${units[x.unit] || ""} (نمایشی)` }; }), internal.me); }
  }
  const btn = byId("manager-entry"); // دکمهٔ قدیمی «ورود مدیر» ← حساب من
  if (btn && /ورود مدیر/.test(btn.textContent)) { btn.textContent = session.demo ? "حساب من" : session.user.name; btn.onclick = ev => { ev.preventDefault(); ev.stopImmediatePropagation(); navigateToView("account"); }; }
  session.authorized = true;
  // برچسب محیط (درخواست مالی ۱۴۰۵/۰۹/۲۱): «آزمایشی» فقط در دمو؛ در پنل اصلی روشن است که ثبت‌ها واقعی و دائمی‌اند.
  { const live = !session.demo, brand = document.querySelector(".brand small"), foot = document.querySelector(".sidebar-bottom span:last-child");
    if (brand) brand.textContent = live ? "محیط عملیاتی" : "دمو · دادهٔ ساختگی";
    if (foot) foot.textContent = live ? "ثبت‌ها واقعی‌اند و روی سرور ذخیره می‌شوند" : "دمو: دادهٔ ساختگی؛ چیزی ذخیره نمی‌شود";
    document.body.classList.toggle("env-live", live); }
  document.body.classList.remove("session-pending");
  if (!session.demo) {
    const refresh = (key, request, views) => request().then(result => {
      session[key] = result;
      const view = location.hash.slice(1).split("/")[0];
      if (views.includes(view) && !document.activeElement?.closest("form")) internalRenderers[view]?.();
    }).catch(() => {});
    if (can("fin")) {
      refresh("uploads", loadFinanceUploads, ["fin-payroll", "fin-bankrec", "fin-pettycash"]);
    }
    if (can("marketing")) refresh("ads", loadAdsSheet, ["adsmanual"]);
  }
  document.body.classList.toggle("overview-allowed", session.demo || session.user?.role === "manager");
  const active = location.hash.slice(1).split("/")[0] || "mydesk";
  applyPermNav(); if (!location.hash || !canView(active)) navigateToView("mydesk");
  else if (active === "mydesk") renderDesk();
  else if (active === "beautyfile" && typeof renderBeautyFile === "function") renderBeautyFile();
}

// ── صفحه‌ها ────────────────────────────────────────────────
const permNames = { overview: "نمای کلی", sales: "کال‌سنتر و فروش", booking: "نوبت‌دهی", reception: "پذیرش و پرونده‌ها", doctor: "عمل", support: "پشتیبانی و تغذیه", "finance-p": "مالی بیمار (صندوق)", beauty: "زیبایی", club: "باشگاه و پیامک", fin: "مالی و انبار", marketing: "محتوا و تبلیغات", reports: "گزارش‌ها", tools: "تنظیمات و اتصال‌ها" };
function renderAccount() {
  const root = byId("account-root"); if (!root) return; root.replaceChildren();
  const u = session.user, r = u || rosterFor(internal.me), name = r?.name || staffName(internal.me);
  repCards(root, [["نام", name], ["نقش", r?.roleName || units[staff.find(s => s.id === internal.me)?.unit] || "—"], ["عنوان شغلی", r?.title || "—"], ["آخرین ورود", u?.lastLogin ? faDigits(u.lastLogin.replace("T", " ").slice(0, 16)) : "—"]]);
  root.append(el("h3", "بخش‌هایی که می‌بینید"), el("p", can("*") ? "همهٔ بخش‌ها (مدیر)." : Object.entries(permNames).filter(([k]) => can(k)).map(([, v]) => v).join("، ") || "کارهای داخلی، گفت‌وگو و نامه", "muted"));
  if (session.demo) { root.append(el("p", "این اجرای دمو است و رمز ندارد. در اجرای واقعی، هر نفر با نام کاربری و رمز خودش وارد می‌شود و رمز موقت را در اولین ورود عوض می‌کند.", "data-message")); return; }
  const f = el("form", undefined, "panel bt-form"), g = section(f, "تغییر رمز", "دست‌کم ۱۲ نویسه، با حرف و عدد؛ رمز را به کسی ندهید.");
  const o = field(g, "رمز فعلی", Object.assign(el("input"), { type: "password", autocomplete: "current-password" })), n = field(g, "رمز تازه", Object.assign(el("input"), { type: "password", autocomplete: "new-password" })), n2 = field(g, "تکرار رمز تازه", Object.assign(el("input"), { type: "password", autocomplete: "new-password" }));
  actionsBar(f, submitButton("ذخیرهٔ رمز"), action("خروج", async () => { await api("/api/auth/logout", {}); location.reload(); }, "text-button"));
  f.addEventListener("submit", async e => { e.preventDefault(); try { if (n.value !== n2.value) throw new Error("تکرار رمز یکی نیست."); await api("/api/auth/password", { old: o.value, new: n.value }); f.reset(); message("account-status", "رمز عوض شد."); } catch (err) { message("account-status", err.message, true); } });
  root.append(f);
}
function renderPayroll() {
  const root = byId("payroll-root"); if (!root) return; root.replaceChildren();
  const u = session.user, nb = u?.nbUsername;
  // درخواست مدیر ۱۴۰۵/۰۹/۰۸: پرداختی هر نفر از حقوق ماهِ بارگذاری‌شده در پنل (ساخته از شیت حقوق)، نه اپ نوربخش.
  root.append(el("p", "", "data-message"));
  {
    if (session.demo) { root.append(el("p", "در اجرای دمو پرداختی نمایش داده نمی‌شود.", "panel data-message")); return; }
    // بدون اپ نوربخش: ردیف خود کاربر از حقوق ماهِ بارگذاری‌شده در پنل (فقط همان نفر می‌بیند).
    root.querySelector("p")?.remove(); root.append(el("p", "حقوق و پرداختی شما از «حقوق پرسنل» واحد مالی؛ فقط خودتان می‌بینید.", "muted"));
    api("/api/payroll/mine").then(r => { if (!r.months?.length) { root.append(el("p", "برای شما هنوز حقوقی ثبت نشده یا نام شما در شیت حقوق پیدا نشد؛ به واحد مالی بگویید.", "panel data-message")); return; }
      for (const m of r.months) { const rows = m.columns.filter(c => m.values[c]).map(c => [c, /ساعت|تعداد/.test(c) ? faDigits(m.values[c]) : `${Number(m.values[c]).toLocaleString("fa-IR")} ریال`]); root.append(el("h3", `${m.month} · ${m.unit}`), el("p", m.rule, "muted"), dataTable(["عنوان", "مقدار"], rows, "مقداری نیست."), ...(m.note ? [el("p", m.note, "muted")] : [])); }
    }).catch(e => root.append(el("p", e.message, "panel data-message warning"))); return;
  }
  root.append(action("باز کردن در پنجرهٔ جدا", () => window.open(session.nbAppUrl, "_blank", "noopener"), "text-button"));
  const frame = el("iframe", undefined, "payroll-frame"); frame.src = session.nbAppUrl; frame.title = "پرداختی من (اپ نوربخش)"; frame.referrerPolicy = "no-referrer"; frame.setAttribute("sandbox", "allow-scripts allow-forms allow-same-origin allow-popups"); root.append(frame);
}
let usersCache = [], lastTemp = null;
async function renderUsers() {
  const root = byId("users-root"); if (!root) return; root.replaceChildren();
  if (!can("*")) { root.append(el("p", "فقط مدیر.", "panel data-message warning")); return; }
  root.append(el("h3", "دسترسی هر نقش (از چارت سازمانی و شرح کار)"));
  const roleRows = Object.entries(session.roles).map(([k, name]) => { const ps = (session.roster.find(r => r.role === k)?.perms) || null; return [name, ps ? (ps.includes("*") ? "همه" : Object.entries(permNames).filter(([p]) => ps.includes(p)).map(([, v]) => v).join("، ") || "فقط کارهای داخلی") : "—", session.roster.filter(r => r.role === k).map(r => r.name).join("، ") || "—"]; });
  if (session.demo) { finTable(root, ["نقش", "بخش‌های قابل‌دسترسی (به‌جز کارهای داخلی، پیام، پرونده و پرداختی من که برای همه هست)", "افراد چارت"], roleRows, ""); root.append(el("p", "در اجرای واقعی، کاربرها با دستور «python3 server.py users init» از همین چارت ساخته می‌شوند. رمز موقت هر نفر فقط یک بار نمایش داده می‌شود و در اولین ورود عوض می‌شود. در دمو رمزی ساخته نمی‌شود.", "data-message")); return; }
  try { usersCache = await api("/api/auth/users"); } catch (e) { root.append(el("p", e.message, "panel data-message warning")); return; }
  if (lastTemp) { root.append(el("p", `رمز موقت ${lastTemp[0]}: ${lastTemp[1]} — فقط همین یک بار نمایش داده می‌شود؛ به خود فرد بدهید.`, "panel data-message warning")); lastTemp = null; }
  const roleOpts = Object.entries(session.roles);
  const body = finTable(root, ["نام", "نام کاربری", "نقش", "عنوان", "نوربخش", "همراه بازیابی", "وضعیت", "آخرین ورود", ""], [], ""); body.replaceChildren();
  for (const u of usersCache) {
    const tr = el("tr"), role = finSel(roleOpts, u.role), nb = textInput(u.nbUsername || "", 32); role.setAttribute("aria-label", "نقش"); nb.setAttribute("aria-label", "نام کاربری نوربخش"); nb.placeholder = "nb…";
    const recovery = textInput(u.recoveryPhone || "", 11); recovery.inputMode = "numeric"; recovery.setAttribute("aria-label", "شمارهٔ همراه بازیابی");
    const td = x => { const c = el("td"); typeof x === "object" ? c.append(x) : c.textContent = x; tr.append(c); };
    td(u.name); td(u.username); td(role); td(u.title || "—"); td(nb); td(recovery); td(!u.active ? "غیرفعال" : u.locked ? "قفل (رمز اشتباه)" : u.mustChange ? "منتظر رمز شخصی" : "فعال"); td(u.lastLogin ? faDigits(u.lastLogin.slice(0, 16).replace("T", " ")) : "—");
    const acts = el("span"); acts.append(action("ذخیره", async () => { try { await api("/api/auth/users/update", { username: u.username, role: role.value, nbUsername: nb.value.trim(), recoveryPhone: recovery.value.trim() }); renderUsers(); message("users-status", "ذخیره شد."); } catch (e) { message("users-status", e.message, true); } }, "text-button"), action("رمز موقت تازه", async () => { try { const r = await api("/api/auth/users/reset", { username: u.username }); lastTemp = [u.username, r.tempPassword]; renderUsers(); } catch (e) { message("users-status", e.message, true); } }, "text-button"), action(u.active ? "غیرفعال" : "فعال", async () => { try { await api("/api/auth/users/update", { username: u.username, active: !u.active }); renderUsers(); } catch (e) { message("users-status", e.message, true); } }, "text-button"));
    td(acts); body.append(tr);
  }
  const f = el("form", undefined, "panel bt-form"), g = section(f, "کاربر تازه", "نام کاربری انگلیسی؛ رمز موقت ساخته و یک بار نمایش داده می‌شود."), un = field(g, "نام کاربری", textInput("", 32)), nm = field(g, "نام", textInput("", 60)), rl = field(g, "نقش", finSel(roleOpts, "support")), sid = field(g, "شناسهٔ کارمند در پنل (اختیاری)", textInput("", 32)), tt = field(g, "عنوان شغلی", textInput("", 120));
  actionsBar(f, submitButton("ساخت کاربر")); f.addEventListener("submit", async e => { e.preventDefault(); try { const r = await api("/api/auth/users/create", { username: un.value.trim(), name: nm.value.trim(), role: rl.value, staffId: sid.value.trim() || un.value.trim(), title: tt.value.trim() }); lastTemp = [un.value.trim(), r.tempPassword]; renderUsers(); } catch (err) { message("users-status", err.message, true); } });
  root.append(f);
  finTable(root, ["نقش", "بخش‌ها"], roleRows.map(r => [r[0], r[1]]), "");
}
document.addEventListener("clinic:view", e => { if (e.detail === "account") renderAccount(); if (e.detail === "payroll") renderPayroll(); if (e.detail === "users") renderUsers(); });
byId("internal-me")?.addEventListener("change", applyPermNav);
// نشست بعد از بارگذاری همهٔ فایل‌ها شروع می‌شود؛ روی اتصال کند، پاسخ ورود ممکن بود پیش از رسیدن بارگذار دادهٔ آبان (90-polish) برسد.
const beginSession = () => startSession().then(() => { const v = location.hash.slice(1); if (v === "account") renderAccount(); if (v === "payroll") renderPayroll(); if (v === "users") renderUsers(); });
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", beginSession, { once: true }); else beginSession();
