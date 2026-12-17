// دور هفتم (۱۴۰۵/۰۹/۲۶): منوی مرحله‌ای، روز جراحی جدا، پذیرش، نمرهٔ لید، نوبت‌های پرتال بیمار، هم‌گامی صف تماس.

// ── منو: «روز جراحی و تأیید عمل» دوباره بخش جدا؛ پزشکان از پذیرش بیرون و کنار اتاق قوتی ──
{
  const at = id => HUBS.findIndex(h => h.id === id), rec = HUBS[at("reception")], op = HUBS[at("operation")];
  Object.assign(rec, hubG([["نوبت و پذیرش", ["appointments", "admitted", "patientfiles", "schedule"]], ["صندوق", ["billing", "patientaccount"]]]), { hidden: ["clinicday", "reception", "intake"] });
  Object.assign(op, { t: "جراحی و اتاق عمل", ic: "user" }, hubG([["اتاق قوتی و پزشکان", ["hospital", "doctors"]], ["پیش از عمل", ["preopcheck", "patientfinance"]]]));
  if (at("surgeryday") < 0) HUBS.splice(at("operation") + 1, 0, { id: "surgeryday", t: "روز جراحی", ic: "heart-pulse", ...hubG([["روز جراحی", ["doctor", "surgerycontrol"]]]) });
  TAB_LABEL.doctor = "روز جراحی و تأیید عمل";
  // فهرست کامل بخش‌ها هم تازه شود تا هر صفحه بخش درست خودش را پیدا کند (بخش حذف‌شدهٔ قدیمی دیگر پیدا نشود).
  ALL_HUBS.splice(0, ALL_HUBS.length, ...HUBS, ...HUBS_FOOT);
  if (typeof DEPARTMENT_REPORTS === "object" && DEPARTMENT_REPORTS.operation) DEPARTMENT_REPORTS.surgeryday = DEPARTMENT_REPORTS.operation;
  if (typeof renderProtoNav === "function" && document.querySelector("#p-nav [data-hub]")) renderProtoNav();
}

// ── منوی مرحله‌ای (صفحهٔ پهن): اول منوی اصلی با نام همهٔ بخش‌ها؛ با انتخاب بخش، صفحه‌های همان بخش جای آن می‌نشیند ──
let r7MenuMode = "main";
const r7Wide = () => matchMedia("(min-width: 1101px)").matches;
function r7MainMenu(panel) {
  const head = el("header", undefined, "p-sub-head r7-main-head"), logo = document.querySelector(".sidebar .brand img");
  if (logo) { const img = logo.cloneNode(); img.className = "r7-logo"; img.alt = ""; head.append(img); }
  head.append(el("h2", "منوی اصلی"));
  const body = el("div", undefined, "p-sub-body"), group = el("section", undefined, "p-sub-group");
  const railBtn = id => document.querySelector(`#p-nav [data-hub="${id}"], #p-foot [data-hub="${id}"]`);
  for (const h of [...HUBS, HUBS_FOOT[0]]) {
    if (!hubViews(h).length) continue;
    const a = action("", () => { const b = railBtn(h.id); if (b) b.click(); else openHub(h, document.querySelector(".sidebar")); }, "p-sub-link r7-hub");
    a.dataset.hub = h.id; a.append(icon(h.ic), el("span", h.t));
    const n = hubViews(h).reduce((s, v) => s + subCount(v), 0); if (n) a.append(el("b", faDigits(n), "p-sub-n"));
    group.append(a);
  }
  body.append(group);
  const more = el("section", undefined, "p-sub-group");
  if (viewOk("referrals")) { const a = action("", () => navigateToView("referrals"), "p-sub-link"); a.append(icon("arrow-left-right"), el("span", "ارجاع‌ها")); const n = subCount("referrals"); if (n) a.append(el("b", faDigits(n), "p-sub-n")); more.append(a); }
  const me = action("", () => { r7MenuMode = "sub"; navigateToView("account"); }, "p-sub-link"); me.append(icon("user"), el("span", session.user?.name || "حساب من")); more.append(me);
  body.append(more);
  const tools = document.querySelector(".sidebar-tools");
  panel.replaceChildren(head, body, ...(tools ? [tools] : []));
}
renderSubPanel = (orig => function (h) {
  if (h) r7MenuMode = "sub";
  orig(h);
  const panel = byId("p-sub"); if (!panel) return;
  document.body.classList.toggle("r7-drill", r7Wide());
  if (!r7Wide()) return;
  if (r7MenuMode === "main") { r7MainMenu(panel); return; }
  const back = action("", () => { r7MenuMode = "main"; renderSubPanel(); }, "p-sub-link r7-back"); back.append(icon("layout-dashboard"), el("span", "منوی اصلی"));
  panel.prepend(back);
})(renderSubPanel);
openHub = (orig => function (h, trigger) {
  if (h?.id === "today") r7MenuMode = "main"; else if (trigger?.closest?.(".sidebar")) r7MenuMode = "sub";
  return orig(h, trigger);
})(openHub);
addEventListener("resize", () => { if (document.body.classList.contains("p-rail") && document.body.classList.contains("r7-drill") !== r7Wide()) renderSubPanel(); });
if (document.body.classList.contains("p-rail")) renderSubPanel();

// ── روز جراحی: هر عمل این روز بخش «تأیید انجام عمل» دارد؛ اگر هنوز باز نیست، علت و راه بازکردنش گفته می‌شود ──
renderDoctor = (orig => function (...args) {
  const out = orig.apply(this, args);
  const root = byId("demo-doctor-records"); if (!root) return out;
  const day = byId("demo-doctor-day")?.value || todayISO, queue = demo.operationQueue(day, "day");
  for (const card of root.querySelectorAll(".demo-record[data-surgery-id]")) {
    if (card.querySelector("form") || card.querySelector(".r7-confirm")) continue;
    const row = queue.find(r => r.surgeryId === card.dataset.surgeryId), s = demo.state.surgeries.find(x => x.id === card.dataset.surgeryId); if (!row || !s) continue;
    const box = el("div", undefined, "r7-confirm"); box.append(el("strong", "تأیید انجام عمل"));
    if (!row.ready) box.append(el("p", `بعد از رفع این مورد باز می‌شود: ${row.reason}.`, "muted"));
    else if (!s.doctorRecord) {
      box.append(el("p", "اول «کادر و اقلام» همین عمل را ثبت کنید؛ بعد دکمهٔ تأیید همین‌جا می‌آید.", "muted"));
      box.append(action("ثبت کادر و اقلام", () => { const sel = byId("demo-doctor-surgery"); sel.value = s.id; doctorSelection(); byId("demo-doctor-form")?.scrollIntoView({ block: "start", behavior: "smooth" }); }, "text-button"));
    }
    card.append(box);
  }
  const empty = root.querySelector(".demo-empty");
  if (empty) empty.textContent = `برای ${dayLabel(day)} عمل تأییدنشده‌ای نیست. روز دیگری را از تقویم بالا انتخاب کنید یا از فهرست «عمل‌های تأییدنشده» یکی را باز کنید.`;
  return out;
})(renderDoctor);
if (document.querySelector("#view-doctor.active")) { renderDoctor(); renderSurgeryCalendar(); }

// ── پذیرش: نحوهٔ آشنایی از فهرست؛ تاریخ تولد با انتخاب سال، ماه و روز؛ کادرها پهن تا متن کامل خوانده شود ──
const R7_HOW_FOUND = ["اینستاگرام", "گوگل و سایت", "معرفی دوستان و آشنایان", "معرفی بیماران قبلی", "معرفی پزشک", "تلگرام، واتساپ و پیام‌رسان‌ها", "یوتیوب و آپارات", "تلویزیون و رادیو", "تبلیغات شهری", "پیامک", "سایر"];
const R7_MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
function r7ReceptionForm() {
  const form = byId("demo-reception-form"); if (!form) return;
  form.classList.add("r7-reception");
  // نحوهٔ آشنایی: فهرست
  const src = rf("source");
  if (src && src.tagName === "INPUT") {
    const sel = el("select"); sel.id = src.id; sel.title = "از فهرست انتخاب کنید";
    src.replaceWith(sel);
  }
  // تاریخ تولد: سه فهرست کنار هم؛ مقدار در همان کادر پنهان قبلی نوشته می‌شود
  const birth = rf("birth");
  if (birth && !byId("r7-birth")) {
    const box = el("div", undefined, "r7-birth"), [y, m, d] = ["year", "month", "day"].map(k => { const s = el("select"); s.id = `r7-birth-${k}`; return s; });
    box.id = "r7-birth";
    const nowY = Number(normalizeDigits(sheetDate(todayISO)).slice(0, 4)) || 1405;
    y.append(new Option("سال", ""), ...Array.from({ length: nowY - 1300 + 1 }, (_, i) => nowY - i).map(v => new Option(faDigits(v), String(v))));
    m.append(new Option("ماه", ""), ...R7_MONTHS.map((t, i) => new Option(t, String(i + 1).padStart(2, "0"))));
    d.append(new Option("روز", ""), ...Array.from({ length: 31 }, (_, i) => new Option(faDigits(i + 1), String(i + 1).padStart(2, "0"))));
    const write = () => { birth.value = y.value && m.value && d.value ? `${y.value}/${m.value}/${d.value}` : ""; hint.hidden = !(y.value && m.value && !d.value); };
    const hint = el("small", "روز را هم انتخاب کنید تا تاریخ تولد ثبت شود.", "muted r7-birth-hint"); hint.hidden = true;
    for (const s of [y, m, d]) s.addEventListener("change", write);
    birth.hidden = true; birth.after(box, hint); box.append(y, m, d);
  }
}
function r7ReceptionFill() {
  const src = rf("source"), cur = (src?.dataset.r7v ?? "");
  if (src?.tagName === "SELECT") {
    const keep = src.dataset.r7v || "";
    src.replaceChildren(new Option("انتخاب کنید", ""), ...R7_HOW_FOUND.map(v => new Option(v, v)));
    if (keep && !R7_HOW_FOUND.includes(keep)) src.append(new Option(keep, keep));
    src.value = keep;
  }
  const birth = rf("birth"); if (birth && !birth.value.trim()) birth.disabled = false;
  const v = normalizeDigits(birth?.value || ""), mm = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(v);
  const [y, m, d] = ["year", "month", "day"].map(k => byId(`r7-birth-${k}`));
  if (y) { y.value = mm ? mm[1] : ""; m.value = mm ? mm[2].padStart(2, "0") : ""; d.value = mm ? mm[3].padStart(2, "0") : ""; for (const s of [y, m, d]) s.disabled = !!birth.disabled; }
  return cur;
}
receptionDefaults = (orig => function (...args) {
  // مقداری که لایه‌های قبلی برای نحوهٔ آشنایی می‌نویسند، روی فهرست نمی‌نشیند؛ اول در دادهٔ کمکی نگه داشته می‌شود.
  const src = rf("source"), desc = src && Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  if (src?.tagName === "SELECT") Object.defineProperty(src, "value", { configurable: true, get() { return desc.get.call(this); }, set(v) { this.dataset.r7v = String(v || ""); desc.set.call(this, v); } });
  const r = orig.apply(this, args);
  if (src?.tagName === "SELECT") delete src.value;
  r7ReceptionFill();
  return r;
})(receptionDefaults);
r7ReceptionForm();
if (rf("appointment")?.value) try { receptionDefaults(); } catch (e) { console.warn(e); }

// ── گرمی لید: کنار برچسب سرد/گرم/داغ، نمره از ۱۰؛ با زدن نمره، معیارهای همان نمره دیده می‌شود ──
const r7Ten = n => faDigits(String(Math.round(n) / 10).replace(".", "٫"));
leadWarmthTag = (orig => function (w) {
  if (!w || w.level === "done") return orig(w);
  const box = el("span", undefined, "r7-lw"), tag = orig(w), score = r7Ten(w.score || 0);
  const d = el("details", undefined, "r7-lw-d"), sum = el("summary", `نمره ${score} از ۱۰`), list = el("div", undefined, "r7-lw-pop");
  sum.title = "معیارهای این نمره";
  list.append(el("strong", "معیارهای نمرهٔ گرمی"), el("p", "پایه: ۴ از ۱۰", "muted"));
  const ul = el("ul"); for (const [n, t] of (w.parts || [])) { const li = el("li"); li.append(el("span", t), el("b", `${n > 0 ? "+" : "−"}${r7Ten(Math.abs(n))}`, n > 0 ? "up" : "down")); ul.append(li); }
  if (!(w.parts || []).length) ul.append(el("li", "معیار ویژه‌ای ثبت نشده؛ همان نمرهٔ پایه.", "muted"));
  list.append(ul, el("small", "از ۶٫۲ به بالا داغ، از ۴ تا ۶٫۱ گرم، زیر ۴ سرد.", "muted"));
  d.append(sum, list); d.addEventListener("click", e => e.stopPropagation());
  box.append(tag, d); return box;
})(leadWarmthTag);
document.addEventListener("click", e => { for (const d of document.querySelectorAll("details.r7-lw-d[open]")) if (!d.contains(e.target)) d.open = false; });

// ── هم‌گامی صف‌ها: هر بار که چیزی در پنل ذخیره و صفحه‌ها تازه می‌شوند، نمایهٔ صف‌های تماس هم از نو ساخته می‌شود
// (مثلاً جابه‌جایی نوبت یا یکی‌شدن دو پرونده که تعدادها را عوض نمی‌کند). ──
renderAll = (orig => function (...a) { ccIdx.key = ""; jfcIx.key = ""; return orig.apply(this, a); })(renderAll);

// ── نوبت‌دهی پنل بیمار وصل به پنل اصلی: درخواست‌های تازهٔ نوبت بالای صفحهٔ نوبت‌دهی؛ «نوبت بده» فرم نوبت را با همان بیمار،
// خدمت و روز پیشنهادی باز می‌کند و پس از ثبت نوبت، درخواست خودکار بسته و زمان نوبت در پنل بیمار نشان داده می‌شود. ──
const r7Portal = { rows: null, at: 0, busy: false, pending: null, error: "" };
const R7_PP_SERVICE = { surgery: ["surgery", "جراحی چاقی"], therapy: ["surgery", "جراحی درمانی"], ampoule: ["ampoule", "آمپول لاغری"], nutrition: ["surgery", "تغذیه"], beauty: ["beauty", "زیبایی"], postop: ["surgery", "ویزیت بعد از عمل"] };
async function r7PortalLoad(force) {
  if (typeof ppStaff !== "function" || !ppStaff() || r7Portal.busy || (!force && Date.now() - r7Portal.at < 60000)) return;
  r7Portal.busy = true;
  try {
    const r = await fetch("/api/patient/requests?status=new", { credentials: "same-origin", cache: "no-store" }), j = await r.json().catch(() => []);
    if (!r.ok) throw Error(j.error || "خواندن درخواست‌های پنل بیمار ناموفق بود.");
    r7Portal.rows = j.filter(x => x.kind === "booking"); r7Portal.error = "";
  } catch (e) { r7Portal.error = e.message; } finally { r7Portal.busy = false; r7Portal.at = Date.now(); }
  r7PortalPanel();
}
function r7PortalPanel() {
  const view = byId("view-appointments"); if (!view) return;
  let box = byId("r7-portal-req");
  if (!r7Portal.rows?.length && !r7Portal.error) { box?.remove(); return; }
  if (!box) { box = el("details", undefined, "panel r7-portal-req"); box.id = "r7-portal-req"; box.open = true; }
  const sum = el("summary"); sum.append(el("b", "درخواست نوبت از پنل بیمار"), el("em", faDigits(r7Portal.rows?.length || 0)));
  const list = el("div", undefined, "r7-pp-list");
  if (r7Portal.error) list.append(el("p", r7Portal.error, "data-message"));
  for (const x of r7Portal.rows || []) {
    const [, svcName] = R7_PP_SERVICE[x.service] || ["", x.service], when = [x.day ? dayLabel(x.day) : "روز آزاد", x.part].filter(Boolean).join(" · ");
    const card = el("article", undefined, "r7-pp-card"), reply = el("input"); reply.maxLength = 120; reply.placeholder = "پاسخ کوتاه به بیمار (برای رد)"; reply.setAttribute("aria-label", "پاسخ به بیمار");
    card.append(el("b", person(x.personId) || "بیمار پنل"), el("span", `${svcName} · پیشنهاد بیمار: ${when}`, "muted"));
    if (x.note) card.append(el("small", x.note));
    const acts = el("div", undefined, "row-actions");
    acts.append(action("نوبت بده", () => r7PortalBook(x), "p-btn primary"), reply, action("رد", async () => {
      try { await ppPost("/api/patient/requests/update", { id: x.id, status: "rejected", reply: reply.value || "با شما تماس می‌گیریم." }); message("demo-appointment-status", "درخواست رد شد؛ بیمار در پنل خودش می‌بیند."); r7PortalLoad(true); } catch (e) { message("demo-appointment-status", e.message, true); }
    }, "text-button"));
    card.append(acts); list.append(card);
  }
  box.replaceChildren(sum, list);
  const host = byId("r6-dayhost") || byId("demo-appointment-metrics"); if (host && box.nextElementSibling !== host) host.before(box);
}
function r7PortalBook(x) {
  const [svc] = R7_PP_SERVICE[x.service] || ["surgery"];
  navigateToView("appointments"); resetForm(); if (typeof apptMode === "function") apptMode(true);
  const p = byId("demo-person");
  if (![...p.options].some(o => o.value === x.personId)) { message("demo-appointment-status", "این بیمار در فهرست مراجعان پیدا نشد؛ نوبت را دستی ثبت کنید.", true); return; }
  p.value = x.personId; p.dispatchEvent(new Event("change", { bubbles: true }));
  const s = byId("demo-service"); if ([...s.options].some(o => o.value === svc)) { s.value = svc; s.dispatchEvent(new Event("change", { bubbles: true })); }
  const dep = byId("demo-department"), want = x.service === "nutrition" ? "nutrition" : svc; dep.value = deptOption(want) || dep.value; dep.dispatchEvent(new Event("change", { bubbles: true }));
  if (x.day && x.day >= todayISO) { byId("demo-date").value = x.day; byId("demo-date").dispatchEvent(new Event("change", { bubbles: true })); }
  r7Portal.pending = x;
  message("demo-appointment-status", "درخواست پنل بیمار: ساعت را انتخاب و نوبت را ثبت کنید؛ درخواست خودکار بسته می‌شود.");
  byId("demo-appointment-form")?.scrollIntoView({ block: "start", behavior: "smooth" });
}
demo.book = (orig => function (input, ...rest) {
  const a = orig.call(this, input, ...rest), x = r7Portal.pending;
  if (x && a && a.personId === x.personId) {
    r7Portal.pending = null;
    ppPost("/api/patient/requests/update", { id: x.id, status: "done", reply: `نوبت شما: ${dayLabel(a.date)}${a.time ? `، ساعت ${faDigits(a.time)}` : ""}` })
      .then(() => { r7Portal.rows = (r7Portal.rows || []).filter(r => r.id !== x.id); r7PortalPanel(); if (typeof patientSync === "function") setTimeout(patientSync, 1500); }).catch(e => message("demo-appointment-status", `نوبت ثبت شد ولی درخواست پنل بیمار بسته نشد: ${e.message}`, true));
  }
  return a;
})(demo.book);
document.addEventListener("clinic:view", e => { if (e.detail === "appointments") { r7PortalPanel(); r7PortalLoad(); } });
if (document.querySelector("#view-appointments.active")) r7PortalLoad();
