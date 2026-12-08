"use strict";
// پروندهٔ زیبایی: فهرست مشتری‌های زیبایی (فروش، مشاوره، تماس) و پرونده با سابقهٔ خدمات، مشاوره‌ها و عکس قبل و بعد.
const bfState = { ...rangeFor("all"), preset: "all", q: "", open: requestedView === "beautyfile" && /^[A-Za-z0-9._-]{1,120}$/.test(requestedRecord || "") ? requestedRecord : null };
const beautyPhotos = () => (demo.state.beautyPhotos ||= []);
function beautyPeople() {
  const m = new Map(), touch = (pid, date, kind) => { if (!pid) return; const x = m.get(pid) || { personId: pid, last: "", sales: 0, total: 0, consults: 0, calls: 0, visits: 0 }; if (date > x.last) x.last = date; x[kind]++; m.set(pid, x); };
  for (const s of beauty.data.sales) { if (s.void) continue; touch(s.personId, s.date || "", "sales"); m.get(s.personId).total += s.total || 0; }
  for (const c of beauty.data.consults) touch(c.personId, c.date || "", "consults");
  for (const c of beauty.data.calls) touch(c.personId, c.date || String(c.at || "").slice(0, 10), "calls");
  const visits = new Map(demo.state.appointments.filter(a => a.service === "beauty").map(a => [a.id, a]));
  for (const r of demo.state.receptions) { const a = visits.get(r.appointmentId); if (a) touch(a.personId, a.date, "visits"); }
  return [...m.values()].sort((a, b) => b.last.localeCompare(a.last));
}
function renderBeautyFile() {
  const root = byId("beautyfile-root"); if (!root) return; root.replaceChildren();
  if (bfState.open && !demo.people.some(p => p.id === bfState.open)) bfState.open = null;
  if (bfState.open) { root.append(action("بازگشت به فهرست", () => { bfState.open = null; history.replaceState(null, "", "#beautyfile"); renderBeautyFile(); }, "text-button cc-back"), beautyRecord(bfState.open)); return; }
  const q = textInput(bfState.q, 40); q.placeholder = "نام یا موبایل"; q.setAttribute("aria-label", "جست‌وجوی مشتری"); q.addEventListener("change", () => { bfState.q = q.value; renderBeautyFile(); });
  const lq = el("label", "جست‌وجو"); lq.append(q);
  const t = normalizeDigits(bfState.q).trim(), list = beautyPeople().filter(x => (!t || person(x.personId).includes(t) || normalizeDigits(String(demo.people.find(p => p.id === x.personId)?.phone || "")).includes(t)) && (!bfState.from && !bfState.to || inRange(x.last, bfState)));
  const body = listShell(root, [dateRangeControl(bfState, renderBeautyFile, "آخرین مراجعه"), lq], ["مشتری", "آخرین مراجعه", "خدمات", "جمع خرید", "مشاوره", "عکس"]);
  for (const x of list.slice(0, 300)) rowWith(body, person(x.personId), () => { bfState.open = x.personId; renderBeautyFile(); }, [x.last ? jalaliText(x.last) : "—", faDigits(x.sales), toman(x.total), faDigits(x.consults), faDigits(beautyPhotos().filter(p => p.personId === x.personId).length)]);
  if (!list.length) emptyRow(body, "مشتری زیبایی پیدا نشد.", 6);
}
function beautyRecord(pid) {
  const rec = el("article", undefined, "panel cc-record bt-form beauty-record"), p = demo.people.find(x => x.id === pid) || {};
  rec.append(recordHead(person(pid), `${p.phone ? faDigits(p.phone) : ""}${demo.state.surgeries.some(s => demo.state.cases.find(c => c.id === s.caseId)?.personId === pid && s.status === "completed") ? " · بیمار عمل‌شده" : ""}`, el("span", "پروندهٔ زیبایی", "tag neutral")));
  const links = el("div", undefined, "bt-actions");
  const tab = el("a", "باز کردن پرونده در تب جدید", "text-button"); tab.href = `#beautyfile/${encodeURIComponent(pid)}`; tab.target = "_blank"; tab.rel = "noopener"; links.append(tab);
  if (canView("appointments")) links.append(action("نوبت‌دهی زیبایی", () => {
    resetForm(); bookingContext("beauty", session.user?.name || staffName(internal.me));
    options(byId("demo-person"), demo.people, pid); byId("demo-person").value = pid;
    byId("demo-service").value = "beauty"; byId("demo-service").dispatchEvent(new Event("change"));
    bookingState.category = "beauty"; navigateToView("appointments"); renderBooking();
  }, "text-button"));
  if (canView("reception")) {
    links.append(action("ارجاع به پذیرش امروز", () => guarded("beautyfile-status", () => {
      const call = beauty.data.calls.filter(c => c.personId === pid).at(-1);
      prepareWalkIn(pid, "beauty", call?.offeredServices || (call?.offered ? [call.offered] : [])); navigateToView("reception");
    }), "text-button"));
    links.append(action("پذیرش‌شده‌های زیبایی", () => { admittedState.day = todayISO; admittedState.service = "beauty"; navigateToView("admitted"); }, "text-button"));
  }
  if (canView("beautysales")) links.append(action("ثبت خدمات و مالی", () => { beautyState.salePid = pid; beautyState.saleOpen = true; navigateToView("beautysales"); renderBeautySales(); }, "text-button"));
  rec.append(links);
  if (canView("reception")) {
    const visits = new Map(demo.state.appointments.filter(x => x.personId === pid && x.service === "beauty").map(x => [x.id, x]));
    const editable = demo.state.receptions.filter(r => visits.has(r.appointmentId) && demo.receptionCatalog.services[r.profile?.department]?.length);
    if (editable.length) {
      const area = el("details", undefined, "bt-section"), f = el("form", undefined, "bt-form"), g = el("div", undefined, "bt-grid");
      const which = field(g, "نوبت پذیرش", finSel(editable.map(r => [r.id, dateLabel(visits.get(r.appointmentId).date, visits.get(r.appointmentId).time)]), editable.at(-1).id));
      const main = field(g, "خدمت اصلی", el("select")), doc = field(g, "پزشک", el("select")), extra = field(g, "خدمت‌های دیگر", el("select"));
      extra.multiple = true; extra.size = 3;
      function hideMain() { for (const o of extra.options) { o.hidden = o.disabled = o.value === main.value; if (o.disabled) o.selected = false; } }
      function loadVisit() {
        const r = editable.find(x => x.id === which.value), names = demo.receptionCatalog.services[r.profile.department].map(x => x.name);
        options(main, names, r.profile.service); options(extra, names);
        for (const o of extra.options) o.selected = (r.profile.services || []).includes(o.value);
        options(doc, demo.receptionCatalog.doctors.map(d => d.name), r.profile.doctor); hideMain();
      }
      which.addEventListener("change", loadVisit); main.addEventListener("change", hideMain); loadVisit();
      f.addEventListener("submit", e => { e.preventDefault(); guarded("beautyfile-status", () => {
        demo.editBeautyReception(which.value, { service: main.value, services: [...extra.selectedOptions].map(x => x.value), doctor: doc.value });
        storeSoon(); message("beautyfile-status", "اطلاعات پذیرش ذخیره شد.");
      }); });
      f.append(g, submitButton("ذخیرهٔ اطلاعات پذیرش")); area.append(el("summary", "ویرایش خدمت‌ها و پزشک پذیرش"), f); rec.append(area);
    }
  }
  if (can("fin") || can("fin-reception") || can("finance-p")) {
    const visits = new Set(demo.state.appointments.filter(a => a.personId === pid && a.service === "beauty").map(a=>a.id));
    for (const r of demo.state.receptions.filter(r => visits.has(r.appointmentId) && r.invoice && !r.importedHistorical)) {
      const group = el("details", undefined, "bt-section");
      group.append(el("summary", `مالی پذیرش · ${timestamp(r.at)}`), receptionPaymentDetails(r), receptionCorrectionForm(r)); rec.append(group);
    }
  }
  const sales = beauty.data.sales.filter(s => s.personId === pid && !s.void).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const g1 = section(rec, "خدمات انجام‌شده", ""); g1.append(dataTable(["تاریخ", "خدمت", "مبلغ", "وضعیت پرداخت", "فروشنده"], sales.map(s => [jalaliText(s.date), (s.lines || []).map(l => l.name).join("، ") || s.service || "—", toman(s.total), s.payStatus || "—", s.seller || "—"]), "هنوز خدمتی ثبت نشده."));
  const familiar = beauty.data.calls.filter(x => x.personId === pid).at(-1)?.source || demo.state.cases.find(x => x.personId === pid && x.service === "beauty")?.source;
  if (familiar) rec.append(el("p", `روش آشنایی: ${familiar}`, "muted"));
  const cons = beauty.data.consults.filter(c => c.personId === pid);
  if (cons.length) { const g2 = section(rec, "مشاوره‌ها", ""); g2.append(dataTable(["تاریخ", "نیاز", "نتیجه"], cons.map(c => [jalaliText(c.date), c.need || c["نیاز بیمار"] || "—", c.result || c["نتیجه"] || "—"]), "")); }
  // عکس قبل و بعد
  const g3 = section(rec, "عکس قبل و بعد", "عکس را با نوع «قبل» یا «بعد» و نام خدمت بارگذاری کنید؛ هر جفت کنار هم دیده می‌شود.");
  const kind = el("select"), svc = textInput("", 60), inp = el("input"); options(kind, ["قبل", "بعد"]); svc.placeholder = "خدمت (مثلاً بوتاکس)"; inp.type = "file"; inp.accept = "image/*"; inp.className = "preop-upload";
  for (const [x, n] of [[kind, "نوع عکس"], [svc, "خدمت عکس"]]) x.setAttribute("aria-label", n);
  const up = el("label", undefined, "refresh-button preop-upload-label"); up.append(document.createTextNode("بارگذاری عکس"), inp);
  const bar = el("div", undefined, "pd-bar"); bar.append(kind, svc, up); g3.append(bar);
  inp.addEventListener("change", async () => { const f = inp.files[0]; if (!f) return; try { const id = await uploadPatientFile(f); beautyPhotos().push({ id: `bph-${globalThis.clinicId ? globalThis.clinicId(() => beautyPhotos().length + 1) : beautyPhotos().length + 1}`, personId: pid, fileId: id, kind: kind.value, service: svc.value.trim(), at: demo.now(), by: staffName(internal.me) }); renderBeautyFile(); if (typeof storeSoon === "function") storeSoon(); } catch (e) { message("beautyfile-status", e.message, true); } });
  const photos = beautyPhotos().filter(x => x.personId === pid), groups = [...new Set(photos.map(x => x.service || "بدون نام خدمت"))];
  for (const sv of groups) { const row = el("div", undefined, "ba-row"); row.append(el("strong", sv)); for (const k of ["قبل", "بعد"]) { const col = el("div", undefined, "ba-col"); col.append(el("small", k)); for (const ph of photos.filter(x => (x.service || "بدون نام خدمت") === sv && x.kind === k)) { const img = el("img"); img.src = `/api/files/get?id=${encodeURIComponent(ph.fileId)}`; img.alt = `${k} · ${sv}`; img.loading = "lazy"; img.addEventListener("click", () => window.open(img.src, "_blank", "noopener")); col.append(img, el("small", jalaliText(String(ph.at).slice(0, 10)), "muted")); } row.append(col); } g3.append(row); }
  if (!photos.length) g3.append(el("p", "هنوز عکسی نیست.", "muted"));
  return rec;
}
document.addEventListener("clinic:view", e => { if (e.detail === "beautyfile") renderBeautyFile(); });
