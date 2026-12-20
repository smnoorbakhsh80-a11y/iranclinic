// ── نوبت‌گیری از سایت: درخواست‌هایی که بازدیدکنندهٔ سایت از صفحهٔ /book فرستاده (نگه‌داشتن موقت ۴۸ ساعته).
// پذیرش تماس می‌گیرد؛ «ثبت نوبت» فرم نوبت را با همان فرد و ساعت باز می‌کند و بعد از ثبت، درخواست تأیید می‌شود.
// «لغو» ساعت را دوباره برای همه آزاد می‌کند. ──
const siteBk = { rows: null, at: 0, busy: false, pending: null, error: "" };
const SITE_BK_SERVICE = { surgery: "surgery", therapy: "surgery", ampoule: "ampoule", nutrition: "surgery", beauty: "beauty" };
const SITE_BK_LABEL = { surgery: "جراحی چاقی", therapy: "جراحی درمانی", ampoule: "آمپول لاغری", nutrition: "تغذیه", beauty: "زیبایی" };
async function siteBkLoad(force) {
  if (typeof ppStaff !== "function" || !ppStaff() || siteBk.busy || (!force && Date.now() - siteBk.at < 60000)) return;
  siteBk.busy = true;
  try {
    const r = await fetch("/api/patient/site-requests?status=new", { credentials: "same-origin", cache: "no-store" }), j = await r.json().catch(() => []);
    if (!r.ok) throw Error(j.error || "خواندن درخواست‌های سایت ناموفق بود.");
    siteBk.rows = j; siteBk.error = "";
    await siteBkImport(j);
  } catch (e) { siteBk.error = e.message; } finally { siteBk.busy = false; siteBk.at = Date.now(); }
  siteBkPanel();
}
// هر درخواست تازهٔ سایت خودکار در CRM می‌نشیند: مراجع (با شمارهٔ موبایل، بدون تکرار) و سرنخ با منبع «فرم سایت»؛
// بعد فهرست مراجعان پنل بیمار هم تازه می‌شود تا همان شماره بتواند وارد پنل بیمار شود. سرور فقط یک مرورگر را برنده می‌کند.
async function siteBkImport(rows) {
  if (!(typeof storeState === "object" && storeState.ready)) return;
  for (const x of rows.filter(r => !r.crm)) {
    let won = false;
    try { won = (await ppPost("/api/patient/site-requests/claim", { id: x.id })).claimed; } catch (e) { continue; }
    if (!won) continue;
    try {
      const p = demo.registerPerson({ name: x.name, phone: x.phone });
      demo.ingest(p.id, "فرم سایت", demo.owners[0], SITE_BK_SERVICE[x.service] || "surgery", p.id, { note: `نوبت‌گیری از سایت: ${SITE_BK_LABEL[x.service] || x.service} · ${x.day} ${x.time}${x.note ? " · " + x.note : ""}`.slice(0, 300) });
    } catch (e) { console.warn("ثبت خودکار درخواست سایت:", e.message); }
  }
  if (rows.some(r => !r.crm) && typeof patientSync === "function") setTimeout(patientSync, 1500);
}
function siteBkPanel() {
  const view = byId("view-appointments"); if (!view) return;
  let box = byId("site-bk-req");
  if (!siteBk.rows?.length && !siteBk.error) { box?.remove(); return; }
  if (!box) { box = el("details", undefined, "panel r7-portal-req"); box.id = "site-bk-req"; box.open = true; }
  const sum = el("summary"); sum.append(el("b", "درخواست نوبت از سایت"), el("em", faDigits(siteBk.rows?.length || 0)));
  const list = el("div", undefined, "r7-pp-list");
  if (siteBk.error) list.append(el("p", siteBk.error, "data-message"));
  for (const x of siteBk.rows || []) {
    const card = el("article", undefined, "r7-pp-card"), left = Math.max(0, Math.round((x.created + 48 * 3600 - Date.now() / 1000) / 3600));
    card.append(el("b", x.name), el("span", `${faDigits(x.phone)} · ${SITE_BK_LABEL[x.service] || x.service}`, "muted"),
      el("span", `${dayLabel(x.day)} · ساعت ${faDigits(x.time)}`), el("small", `این ساعت تا ${faDigits(left)} ساعت دیگر نگه داشته می‌شود.`, "muted"));
    if (x.note) card.append(el("small", x.note));
    const acts = el("div", undefined, "row-actions");
    acts.append(action("ثبت نوبت", () => siteBkBook(x), "p-btn primary"), action("لغو و آزاد کردن ساعت", async () => {
      try { await ppPost("/api/patient/site-requests/update", { id: x.id, status: "cancelled" }); message("demo-appointment-status", "درخواست لغو شد و ساعت دوباره آزاد است."); siteBkLoad(true); if (typeof r8PublishSlots === "function") r8PublishSlots(); } catch (e) { message("demo-appointment-status", e.message, true); }
    }, "text-button"));
    card.append(acts); list.append(card);
  }
  box.replaceChildren(sum, list);
  const host = byId("r6-dayhost") || byId("demo-appointment-metrics"); if (host && box.nextElementSibling !== host) host.before(box);
}
function siteBkBook(x) {
  let p = typeof fdFind === "function" ? fdFind(x.phone) : null;
  if (!p) { try { p = demo.registerPerson({ name: x.name, phone: x.phone }); } catch (e) { message("demo-appointment-status", e.message, true); return; } }
  navigateToView("appointments"); resetForm(); if (typeof apptMode === "function") apptMode(true);
  const sel = byId("demo-person");
  if (![...sel.options].some(o => o.value === p.id)) { message("demo-appointment-status", "فرد در فهرست مراجعان پیدا نشد؛ نوبت را دستی ثبت کنید.", true); return; }
  sel.value = p.id; sel.dispatchEvent(new Event("change", { bubbles: true }));
  const svc = SITE_BK_SERVICE[x.service] || "surgery", s = byId("demo-service");
  if ([...s.options].some(o => o.value === svc)) { s.value = svc; s.dispatchEvent(new Event("change", { bubbles: true })); }
  const dep = byId("demo-department"); dep.value = deptOption(x.service === "nutrition" ? "nutrition" : svc) || dep.value; dep.dispatchEvent(new Event("change", { bubbles: true }));
  if (x.day >= todayISO) { const d = byId("demo-date"); d.value = x.day; d.dispatchEvent(new Event("change", { bubbles: true })); }
  siteBk.pending = { id: x.id, personId: p.id };
  message("demo-appointment-status", `درخواست سایت: ساعت ${faDigits(x.time)} را انتخاب و نوبت را ثبت کنید؛ درخواست خودکار تأیید می‌شود.`);
  byId("demo-appointment-form")?.scrollIntoView({ block: "start", behavior: "smooth" });
}
demo.book = (orig => function (input, ...rest) {
  const a = orig.call(this, input, ...rest), x = siteBk.pending;
  if (x && a && a.personId === x.personId) {
    siteBk.pending = null;
    ppPost("/api/patient/site-requests/update", { id: x.id, status: "confirmed" })
      .then(() => { siteBk.rows = (siteBk.rows || []).filter(r => r.id !== x.id); siteBkPanel(); }).catch(e => message("demo-appointment-status", `نوبت ثبت شد ولی درخواست سایت بسته نشد: ${e.message}`, true));
  }
  return a;
})(demo.book);
document.addEventListener("clinic:view", e => { if (e.detail === "appointments") { siteBkPanel(); siteBkLoad(); } });
if (document.querySelector("#view-appointments.active")) siteBkLoad();
// پایش پس‌زمینه: درخواست‌های سایت حتی وقتی صفحهٔ نوبت‌ها باز نیست در CRM ثبت می‌شوند.
setInterval(() => siteBkLoad(true), 90000);
setTimeout(() => siteBkLoad(true), 12000);
