"use strict";
// «تقویم و نوبت‌دهی»: جدول هفتگی نوبت‌دهی (روز، پزشک، بخش، خدمات، ساعت، طول نوبت، ظرفیت)، روزهای تعطیل و روزهای عمل با بیمارستان.
// نوبت‌دهی کال‌سنتر و پذیرش ساعت‌های آزاد را از همین جدول می‌گیرد؛ تقویم اتاق قوتی روزهای عمل را از همین‌جا.
const WEEKDAYS = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];
const schedState = { edit: null };
function schedHospitals() { const fromDays = Object.values(demo.state.surgeryDayHospitals || {}); const fromFin = typeof fin === "object" ? fin.parties.filter(p => p.hospital).map(p => p.hospital) : []; return [...new Set([...fromDays, ...fromFin, "فرهیختگان", "عرفان نیایش"].filter(Boolean))]; }
function renderSchedule() {
  const root = byId("schedule-root"); if (!root) return; root.replaceChildren();
  const sch = demo.state.bookingSchedule || { rows: [], closed: [] }, cat = demo.receptionCatalog, status = el("p", "", "data-message"); status.setAttribute("role", "status");
  const save = (rows, closed) => { try { demo.setBookingSchedule({ rows, closed }); schedState.edit = null; renderSchedule(); if (typeof storeSoon === "function") storeSoon(); } catch (e) { status.textContent = e.message; status.classList.add("warning"); } };

  // ۱. جدول هفتگی
  root.append(el("h3", "جدول هفتگی نوبت‌دهی"), el("p", sch.rows.length ? "نوبت‌دهی کال‌سنتر و پذیرش فقط ساعت‌های همین جدول را پیشنهاد می‌کند." : "هنوز جدولی تعریف نشده؛ نوبت‌دهی فعلاً ساعت‌های پیش‌فرض ۹ تا ۱۴ را می‌دهد.", "muted"));
  const strip = el("div", undefined, "sched-week"), wk0 = addDays(todayISO, -persianWeekday(todayISO)); WEEKDAYS.forEach((w, k) => { const n = sch.rows.filter(r => r.weekday === k).length, dd = addDays(wk0, k); const btn = action(`${w} ${faDigits(Number(sheetDate(dd).slice(8)))} ${JALALI_MONTHS[Number(sheetDate(dd).slice(5, 7)) - 1]}${n ? ` · ${faDigits(n)} ردیف` : ""}`, () => { schedState.day = schedState.day === k ? null : k; schedState.edit = null; renderSchedule(); }, `sched-weekday${schedState.day === k ? " active" : ""}${n ? " has" : ""}`); strip.append(btn); }); root.append(strip);
  const rows = sch.rows.filter(r => schedState.day == null || r.weekday === schedState.day).slice().sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start));
  const body = el("tbody"), table = el("table", undefined, "bt-table"), head = el("tr");
  for (const h of ["روز", "پزشک", "بخش", "خدمات", "ساعت", "هر نوبت", "ظرفیت", ""]) head.append(el("th", h)); const thead = el("thead"); thead.append(head); table.append(thead, body);
  for (const r of rows) { const tr = el("tr"); for (const v of [WEEKDAYS[r.weekday], r.doctor || "همه", r.department || "همه", r.services.length ? r.services.join("، ") : "همه", `${faDigits(r.start)} تا ${faDigits(r.end)}`, `${faDigits(r.slot)} دقیقه`, faDigits(r.capacity)]) tr.append(el("td", v)); const td = el("td"); td.append(action("ویرایش", () => { schedState.edit = r.id; renderSchedule(); }, "text-button"), action("حذف", () => save(sch.rows.filter(x => x.id !== r.id), sch.closed), "text-button")); tr.append(td); body.append(tr); }
  if (!rows.length) { const tr = el("tr"), td = el("td", "ردیفی نیست؛ از فرم زیر اضافه کنید.", "bt-empty"); td.colSpan = 8; tr.append(td); body.append(tr); }
  const wrap = el("div", undefined, "panel list-table"); wrap.append(table); root.append(wrap);

  const cur = sch.rows.find(r => r.id === schedState.edit) || {}, form = el("form", undefined, "panel cc-record bt-form"), g = section(form, cur.id ? "ویرایش ردیف" : "ردیف تازه", "مثلاً: یکشنبه، دکتر ایرانمنش، جراحی، ۱۶ تا ۲۰، هر ۲۰ دقیقه، ظرفیت ۱");
  const wd = el("select"); options(wd, WEEKDAYS.map((n, i) => ({ id: String(i), name: n })), String(cur.weekday ?? schedState.day ?? 0)); field(g, "روز هفته", wd);
  const doc = el("select"); options(doc, [...new Set(["دکتر ایرانمنش", ...cat.doctors.map(d => d.name)])], cur.doctor || "دکتر ایرانمنش"); field(g, "پزشک", doc);
  const dep = el("select"); options(dep, [{ id: "", name: "همهٔ بخش‌ها" }, ...cat.departments.map(d => ({ id: d.name, name: d.name }))], cur.department || ""); field(g, "بخش", dep);
  const st = el("input"), en = el("input"), sl = el("input"), cp = el("input"); st.value = cur.start || "16:00"; en.value = cur.end || "20:00"; sl.value = cur.slot || 20; cp.value = cur.capacity || 1;
  for (const [i, ph] of [[st, "۱۶:۰۰"], [en, "۲۰:۰۰"]]) { i.placeholder = ph; i.inputMode = "numeric"; i.maxLength = 5; }
  sl.type = cp.type = "number"; sl.min = 5; sl.max = 240; cp.min = 1; cp.max = 50;
  field(g, "ساعت شروع", st); field(g, "ساعت پایان", en); field(g, "طول هر نوبت (دقیقه)", sl); field(g, "ظرفیت هر نوبت", cp);
  // هماهنگی ساعت، طول نوبت و ظرفیت: تعداد نوبت و ظرفیت کل همین ردیف فوراً حساب می‌شود.
  const sum = el("output", "", "sched-sum"); field(g, "نتیجه", sum);
  const mins = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(normalizeDigits(t).trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
  const calc = () => { const a = mins(st.value), b = mins(en.value), d = Number(faToEn(sl.value)), c = Number(faToEn(cp.value)) || 1; if (!(b > a) || !(d > 0)) { sum.textContent = "ساعت پایان باید بعد از شروع باشد."; sum.classList.add("late"); return; } const n = Math.floor((b - a) / d), rest = (b - a) % d; sum.classList.toggle("late", !!rest); sum.textContent = `${faDigits(n)} نوبت ${faDigits(d)} دقیقه‌ای · ظرفیت کل ${faDigits(n * c)} بیمار${rest ? ` · ${faDigits(rest)} دقیقهٔ آخر بی‌نوبت می‌ماند` : ""}`; };
  for (const i of [st, en, sl, cp]) i.addEventListener("input", calc); calc();
  const svcBox = el("div", undefined, "check-grid"), drawSvc = () => { svcBox.replaceChildren(); for (const s of cat.services[dep.value] || []) { const l = el("label"), i = el("input"); i.type = "checkbox"; i.value = s.name; i.checked = (cur.services || []).includes(s.name); l.append(i, document.createTextNode(s.name)); svcBox.append(l); } if (!svcBox.children.length) svcBox.append(el("small", "برای محدود کردن خدمات، بخش را انتخاب کنید؛ خالی یعنی همهٔ خدمات.", "muted")); };
  dep.addEventListener("change", drawSvc); drawSvc(); field(g, "خدمات این ردیف (اختیاری)", svcBox, true);
  actionsBar(form, submitButton(cur.id ? "ذخیرهٔ ردیف" : "افزودن ردیف"), ...(cur.id ? [action("انصراف", () => { schedState.edit = null; renderSchedule(); }, "text-button")] : []));
  form.addEventListener("submit", e => { e.preventDefault(); const row = { id: cur.id, weekday: Number(wd.value), doctor: doc.value, department: dep.value, services: [...svcBox.querySelectorAll("input:checked")].map(i => i.value), start: normalizeDigits(st.value).trim(), end: normalizeDigits(en.value).trim(), slot: Number(sl.value), capacity: Number(cp.value) }; save(cur.id ? sch.rows.map(r => r.id === cur.id ? row : r) : [...sch.rows, row], sch.closed); });
  root.append(form, status);

  // ۲. روزهای تعطیل
  root.append(el("h3", "روزهای تعطیل (بدون نوبت)"));
  const cbar = el("div", undefined, "panel list-filters"), cday = dateInput(""); cday.dataset.date = "1"; cbar.append(labelled("تاریخ", cday), action("افزودن روز تعطیل", () => { try { const d = readDate(cday); if (!d) throw Error("تاریخ را بنویسید."); save(sch.rows, [...sch.closed, d]); } catch (e) { status.textContent = e.message; status.classList.add("warning"); } }));
  root.append(cbar, dataTable(["روز", ""], sch.closed.map(d => [dayLabel(d), action("حذف", () => save(sch.rows, sch.closed.filter(x => x !== d)), "text-button")]), "روز تعطیلی ثبت نشده."));

  // ۳. روزهای عمل: تقویم ماه؛ کلیک روی هر روز آن را روز عمل می‌کند (با بیمارستان انتخاب‌شده) یا برمی‌دارد.
  root.append(el("h3", "روزهای عمل و بیمارستان"), el("p", "روی هر روز بزنید تا روز عمل شود یا از روز عمل خارج شود. تقویم اتاق قوتی و نوبت عمل از همین روزها استفاده می‌کند.", "muted"));
  const sbar = el("div", undefined, "panel list-filters"), hosp = el("select"); options(hosp, schedHospitals(), schedState.hospital || schedHospitals()[0]); hosp.addEventListener("change", () => { schedState.hospital = hosp.value; });
  schedState.month ||= jalaliMonthStart(todayISO);
  const prev = action("ماه قبل", () => { schedState.month = jalaliMonthStart(addDays(schedState.month, -1)); renderSchedule(); }, "text-button"), next = action("ماه بعد", () => { schedState.month = jalaliMonthStart(addDays(schedState.month, 32)); renderSchedule(); }, "text-button");
  sbar.append(labelled("بیمارستان روزهای تازه", hosp), prev, el("strong", jalaliMonthName(schedState.month)), next); root.append(sbar);
  const cal = el("div", undefined, "sched-cal"); for (const w of WEEKDAYS) cal.append(el("span", w, "sched-wd"));
  const days = jalaliMonthDays(schedState.month); for (let k = 0; k < persianWeekday(days[0]); k++) cal.append(el("span", ""));
  for (const d of days) { const on = demo.state.surgeryDays.includes(d), n = demo.state.surgeries.filter(x => x.date === d && x.status !== "cancelled").length, h = demo.state.surgeryDayHospitals?.[d];
    const b = action("", () => { try { if (on) { demo.setSurgeryDay(d, false); delete demo.state.surgeryDayHospitals?.[d]; } else { demo.setSurgeryDay(d, true); (demo.state.surgeryDayHospitals ||= {})[d] = hosp.value; } renderSchedule(); if (typeof storeSoon === "function") storeSoon(); } catch (e) { status.textContent = e.message; status.classList.add("warning"); } }, `sched-day${on ? " on" : ""}${d === todayISO ? " today" : ""}${d < todayISO ? " past" : ""}`);
    b.append(el("strong", faDigits(Number(sheetDate(d).slice(8)))), ...(on ? [el("small", h || "روز عمل"), ...(n ? [el("small", `${faDigits(n)} رزرو`, "sched-count")] : [])] : []));
    b.setAttribute("aria-pressed", String(on)); b.setAttribute("aria-label", `${dayLabel(d)}${on ? ` · روز عمل ${h || ""}` : ""}`); cal.append(b); }
  root.append(cal);
}
document.addEventListener("clinic:view", e => { if (e.detail === "schedule") renderSchedule(); });
