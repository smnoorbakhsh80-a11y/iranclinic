"use strict";
// اصلاحات پذیرش و ورودی (درخواست مدیر ۱۴۰۵/۰۹/۱۴): جست‌وجوی شماره در نوبت‌دهی و لید اینستاگرام، شمارهٔ دوم،
// قفل روش آشنایی در پذیرش، صندوق پذیرش (مبلغ خدمت، کارت به کارت، طرف حساب، چیدمان جفتی)، فیش ویزیت آنلاین تغذیه، جمع هفتگی گزارش واحدها.

// ── شماره: یکسان‌سازی و یافتن پرونده با شمارهٔ اول یا دوم ─────────────────
const fdPhone = v => { let t = normalizeDigits(String(v || "")).replace(/[\s()-]/g, "").replace(/^\+98|^0098/, "0"); if (/^9\d{9}$/.test(t)) t = "0" + t; return t; };
const fdValid = t => /^09\d{9}$/.test(t);
const fdFind = v => { const t = fdPhone(v); return fdValid(t) ? demo.people.find(p => fdPhone(p.phone) === t || fdPhone(p.phone2) === t) || null : null; };
const fdFileNo = p => { const c = demo.state.cases.find(x => x.personId === p.id); return c && typeof fileNumber === "function" ? ` · پرونده ${faDigits(fileNumber(c))}` : ""; };
function fdPhoneBox(label, onFound, onMissing) {
  const wrap = el("label", undefined, "bt-field fd-phone"), input = el("input"), hint = el("small", "", "muted fd-phone-hint");
  input.type = "tel"; input.inputMode = "tel"; input.maxLength = 14; input.placeholder = "۰۹۱۲۱۲۳۴۵۶۷"; wrap.append(el("span", label), input, hint);
  const run = () => { const t = fdPhone(input.value); if (!fdValid(t)) { hint.textContent = input.value ? "شمارهٔ موبایل ۱۱ رقمی را کامل بنویسید." : ""; return; }
    const p = fdFind(t); if (p) { hint.textContent = `پرونده دارد: ${p.name}${fdFileNo(p)}؛ اطلاعات آمد.`; onFound(p, t); } else { hint.textContent = "پرونده‌ای با این شماره نیست؛ نام و نام خانوادگی را بنویسید."; onMissing(t); } };
  input.addEventListener("input", run); input.addEventListener("change", run); return { wrap, input, hint };
}

// ── ۱. نوبت‌دهی: اول شماره؛ اگر پرونده دارد خودکار انتخاب، وگرنه مراجع جدید با همان شماره ─────────────
{ const mode = byId("booking-person-mode"), host = mode?.closest("label");
  if (host) {
    const box = fdPhoneBox("شمارهٔ موبایل مراجع (جست‌وجو در پرونده‌ها)", p => {
      mode.value = "existing"; syncDirectBookingMode(); const sel = byId("demo-person"); options(sel, demo.people, p.id); sel.value = p.id; sel.dispatchEvent(new Event("change", { bubbles: true }));
      const s = byId("booking-existing-search"); if (s) s.value = p.name;
    }, t => { mode.value = "new"; syncDirectBookingMode(); byId("direct-patient-phone").value = t; byId("direct-patient-name")?.focus(); });
    host.before(box.wrap);
    // نوبتِ لید یا ویرایش نوبت: مراجع از قبل معلوم است و جست‌وجو پنهان می‌شود.
    new MutationObserver(() => { box.wrap.hidden = mode.disabled; if (mode.disabled) { box.input.value = ""; box.hint.textContent = ""; } }).observe(mode, { attributes: true, attributeFilter: ["disabled"] });
  }
}

// ── ۸. لید جدید دایرکت (اینستاگرام): شماره و نام؛ پرونده با همان شماره خودکار انتخاب می‌شود ─────────────
{ const sel = byId("demo-sheet-instagram-person"), lab = sel?.closest("label"), btn = byId("demo-sheet-instagram-transfer");
  if (lab && btn) {
    lab.querySelector("span").textContent = "یا انتخاب از پرونده‌ها";
    const name = el("input"), nameLab = el("label", undefined, "bt-field"); name.maxLength = 100; name.autocomplete = "off"; nameLab.append(el("span", "نام و نام خانوادگی"), name);
    const box = fdPhoneBox("شماره تماس", p => { options(sel, demo.people, p.id); sel.value = p.id; name.value = p.name; name.readOnly = true; }, () => { name.readOnly = false; if (!name.value) name.focus(); });
    lab.before(box.wrap, nameLab);
    btn.addEventListener("click", e => { const t = fdPhone(box.input.value); if (!box.input.value.trim()) return;
      try { if (!fdValid(t)) throw Error("شمارهٔ تماس معتبر نیست."); const p = fdFind(t) || demo.registerPerson({ name: name.value, phone: t }); options(sel, demo.people, p.id); sel.value = p.id; }
      catch (err) { e.stopImmediatePropagation(); message("instagram-leads-status", err.message, true); } }, true);
  }
}

// ── ۲ و ۳. پذیرش: روش آشنایی قفل‌شده با توضیح؛ شمارهٔ تماس دوم ─────────────
{ const mobile = byId("demo-reception-mobile"), mLab = mobile?.closest("label");
  if (mLab) {
    const p2 = el("input"), lab = el("label", undefined, "bt-field"); p2.id = "demo-reception-mobile2"; p2.type = "tel"; p2.inputMode = "tel"; p2.maxLength = 14; p2.placeholder = "اختیاری"; lab.append(el("span", "شماره موبایل دوم"), p2); mLab.after(lab);
    const srcHint = el("small", "", "muted fd-src-hint"); byId("demo-reception-source")?.closest("label")?.append(srcHint);
    receptionDefaults = (orig => function (...a) { const r = orig.apply(this, a); try {
      const ap = demo.state.appointments.find(x => x.id === byId("demo-reception-appointment")?.value), who = ap && demo.people.find(p => p.id === ap.personId);
      if (document.activeElement !== p2) p2.value = who?.phone2 || "";
      const lead = ap && demo.state.leads.find(l => l.id === ap.leadId) || (ap && demo.state.leads.find(l => l.personId === ap.personId && l.service === ap.service)), lock = typeof ccSourceLock === "function" ? ccSourceLock(lead) : "";
      if (lock) { byId("demo-reception-source").value = lock; srcHint.textContent = "ثبت‌شده توسط همکاران سایت یا اینستاگرام؛ در پذیرش تغییر نمی‌کند."; } else srcHint.textContent = "";
    } catch {} return r; })(receptionDefaults);
    demo.admit = (orig => function (appointmentId, ...rest) {
      const ap = demo.state.appointments.find(x => x.id === appointmentId), v = fdPhone(p2.value);
      if (p2.value.trim() && !fdValid(v)) throw Error("شمارهٔ موبایل دوم باید ۱۱ رقمی و با ۰۹ شروع شود.");
      const r = orig.call(this, appointmentId, ...rest); if (ap && p2.value.trim()) demo.setPhone2(ap.personId, v); return r;
    })(demo.admit);
  }
}

// ── ۷. صندوق پذیرش: مبلغ خدمت، کارت به کارت، طرف حساب و چیدمان «مبلغ روبه‌روی حساب» ─────────────
{ const amount = byId("demo-reception-inv-amount");
  if (amount) {
    for (const input of document.querySelectorAll("#demo-reception-form [data-invoice]")) { input.type = "text"; moneyField(input); }
    const rfx = id => byId(`demo-reception-${id}`), labOf = id => rfx(id)?.closest("label");
    // مبلغ خدمت: با انتخاب بخش یا خدمت، اگر مبلغ خالی، صفر یا خودکارِ قبلی است، تعرفهٔ همان خدمت می‌نشیند.
    const tariff = () => {
      const selected = new Set([rfx("service").value, ...[...rfx("services").selectedOptions].map(o => o.value)]);
      return (demo.receptionCatalog.services[rfx("department").value] || []).reduce((n,s) => n + (selected.has(s.name) ? Number(s.price) || 0 : 0), 0);
    };
    const fill = () => {
      const total = tariff();
      if (amount.dataset.auto === "1" || (!Number(normalizeDigits(amount.value).replace(/[^\d]/g, "")) && total)) { amount.value = formatRial(String(total)); amount.dataset.auto = "1"; amount.dispatchEvent(new Event("input", { bubbles: true })); }
    };
    const defaults = receptionDefaults;
    receptionDefaults = function (force) { const before = receptionDefaultsFor; defaults(force); if (force || before !== receptionDefaultsFor) { delete amount.dataset.auto; if (receptionDefaultsFor) fill(); } };
    for (const id of ["department", "service", "services"]) rfx(id)?.addEventListener("change", () => setTimeout(fill));
    amount.addEventListener("input", e => { if (e.isTrusted) amount.dataset.auto = ""; });
    // کارت به کارت با حساب مقصد و شمارهٔ پیگیری
    const mk = (id, label, ctl) => { ctl.id = `demo-reception-${id}`; const l = el("label", undefined, "bt-field"); l.append(el("span", label), ctl); return l; };
    const c2c = moneyField(el("input")); c2c.value = "0"; const c2cAcc = el("select"), c2cRef = el("input"); c2cRef.maxLength = 40;
    const fillBanks = (value = c2cAcc.value) => options(c2cAcc, [{id:"",name:"انتخاب حساب"}, ...fin.banks.filter(b => b.active !== false).map(b=>({id:b.name,name:bankLabel(b)}))],value);
    fillBanks();
    c2cAcc.addEventListener("focus",()=>fillBanks());
    const prevDefaults = receptionDefaults;
    receptionDefaults = function (force) { const before = receptionDefaultsFor; prevDefaults(force);
      if (force || before !== receptionDefaultsFor) { fillBanks(""); c2c.value = "0"; c2cRef.value = ""; syncReceptionDerived(); }
    };
    const c2cLab = mk("inv-card2card", "مبلغ کارت به کارت", c2c), accLab = mk("inv-card2card-account", "حساب مقصد کارت به کارت", c2cAcc), refLab = mk("inv-card2card-ref", "پیگیری کارت به کارت", c2cRef);
    for (const n of [c2c, c2cAcc, c2cRef]) n.addEventListener("input", () => typeof syncReceptionDerived === "function" && syncReceptionDerived());
    // جفت‌ها: هر مبلغ روبه‌روی حساب یا صندوق خودش.
    const pairs = [["inv-cash", "inv-desk"], ["inv-card", "inv-terminal"], [c2cLab, accLab], ["inv-card-ref", refLab], ["inv-counterparty-payment", "inv-counterparty"], ["inv-deposit", "inv-installment"], ["inv-points", "inv-remaining"]];
    const grid = el("div", undefined, "inv-pairs bt-wide"), anchor = labOf("inv-cash"); if (anchor) { anchor.before(grid); for (const pr of pairs) for (const x of pr) { const n = typeof x === "string" ? labOf(x) : x; if (n) grid.append(n); } }
    // عددهای مبلغ با جداکننده یا رقم فارسی درست خوانده شوند؛ کارت به کارت هم در محاسبه بیاید.
    const money = ["amount", "centerDiscount", "doctorDiscount", "festivalDiscount", "cash", "card", "cardToCard", "deposit", "installment", "counterpartyPayment", "referrerPoints"];
    collectInvoice = (orig => function () { const x = orig(); x.cardToCard = c2c.value; x.cardToCardAccount = c2cAcc.value; x.cardToCardRef = c2cRef.value;
      for (const k of money) if (x[k] !== undefined) x[k] = parseRial(String(x[k])) || "0";
      const reduction = Math.max(0, tariff() - Number(x.amount));
      x.tariffReduction = reduction;
      if (reduction) {
        const a = demo.state.appointments.find(a => a.id === rfx("appointment").value);
        x.discountApprovedBy = discountApprover(a?.personId, reduction + Number(x.centerDiscount) + Number(x.doctorDiscount));
      }
      return x; })(collectInvoice);
  }
}

// پذیرش بدون نوبت همان فرم و مسیر پذیرش معمول را باز می‌کند.
function prepareWalkIn(pid, service, offeredServices = []) {
  // بخش نوبت (جدول نوبت‌دهی)، نه بخش خدمت پذیرش.
  const department = deptOption(service) || departmentByService[service];
  const a = demo.registerWalkIn({ personId: pid, service, department, provider: catalogDoctorFor(department), recordedBy: session.user?.name || staffName(internal.me) || "پذیرش" });
  a.requestedServices = [...new Set([...(a.requestedServices || []), ...offeredServices])];
  refreshReceptionChoices(); rf("appointment").value = a.id; receptionDefaults(true); storeSoon();
  return a;
}
{
  const form = byId("demo-reception-form"), drawer = el("details", undefined, "panel bt-form"), walk = el("form", undefined, "bt-form");
  drawer.append(el("summary", "پذیرش بدون نوبت"), walk); form.before(drawer);
  const g = section(walk, "ثبت حضور مراجع"), name = field(g, "نام و نام خانوادگی", textInput("", 100));
  const phone = fdPhoneBox("شمارهٔ همراه", p => { name.value = p.name; }, () => { name.focus(); }); g.append(phone.wrap);
  const svc = field(g, "بخش مراجعه", finSel(Object.entries(demo.services), "surgery"));
  actionsBar(walk, submitButton("ثبت حضور و باز کردن پذیرش"));
  walk.addEventListener("submit", e => { e.preventDefault(); guarded("demo-reception-status", () => {
    const mobile = fdPhone(phone.input.value); if (!fdValid(mobile)) throw Error("شمارهٔ همراه معتبر را وارد کنید.");
    const known = fdFind(mobile); if (!known && !name.value.trim()) throw Error("نام مراجع را وارد کنید.");
    const p = known || demo.registerPerson({name: name.value.trim(), phone:mobile});
    prepareWalkIn(p.id, svc.value); drawer.open = false; walk.reset(); refreshPeopleChoices(p.id); rf("appointment").focus();
  }); });
}
// ── ۴. فیش پرداخت ویزیت آنلاین تغذیه (پشتیبانی و کال‌سنتر) ─────────────
nutritionRecord = (orig => function (v) {
  const node = orig(v); try {
    const box = el("fieldset", undefined, "bt-section nv-receipts"), list = el("ul", undefined, "nv-receipt-list"), file = el("input"), status = el("p", "", "data-message"); file.type = "file"; file.accept = "image/jpeg,image/png,image/webp,application/pdf";
    status.id = `nv-receipt-status-${v.id}`; status.setAttribute("role", "status");
    box.append(el("legend", "فیش پرداخت ویزیت"), el("small", "عکس یا PDF فیش واریز (تا ۱۰ مگابایت). پشتیبانی و کال‌سنتر بارگذاری می‌کنند و در پرونده می‌ماند.", "muted"), list);
    const draw = () => { list.replaceChildren(); for (const r of v.receipts || []) { const li = el("li"), a = el("a", r.name || "فیش"); a.href = fileUrl({ fileId: r.fileId }); a.target = "_blank"; a.rel = "noopener"; li.append(a, el("small", ` · ${staffName(r.by)} · ${timestamp(r.at)}`, "muted")); list.append(li); } if (!list.children.length) list.append(el("li", "فیشی بارگذاری نشده.", "muted")); };
    const up = action("بارگذاری فیش", async () => { try { if (!file.files[0]) throw Error("فایل فیش را انتخاب کنید."); const id = await uploadPatientFile(file.files[0]); (v.receipts ||= []).push({ fileId: id, name: file.files[0].name.slice(0, 80), by: internal.me, at: new Date().toISOString() }); file.value = ""; draw(); message(status.id, "فیش ذخیره شد."); if (typeof storeSchedule === "function") storeSchedule(); } catch (e) { message(status.id, e.message, true); } });
    const row = el("div", undefined, "list-filters"); row.append(file, up); box.append(row, status); draw();
    (node.querySelector(".bt-actions") || null) ? node.querySelector(".bt-actions").before(box) : node.append(box);
  } catch {} return node;
})(nutritionRecord);

// ── ۶. گزارش واحدها: جمع‌بندی هفته (شنبه تا جمعه) ─────────────
function fdWeekStart(iso) { const d = new Date(`${iso}T12:00:00Z`), off = (d.getUTCDay() + 1) % 7; return new Date(d.getTime() - off * 864e5).toISOString().slice(0, 10); }
function renderWeekSummary(root) {
  const s = reportsState, start = s.weekStart || fdWeekStart(todayISO), end = new Date(Date.parse(`${start}T12:00:00Z`) + 6 * 864e5).toISOString().slice(0, 10);
  const shift = n => { s.weekStart = new Date(Date.parse(`${start}T12:00:00Z`) + n * 7 * 864e5).toISOString().slice(0, 10); renderUnitReports(); };
  const bar = el("div", undefined, "panel list-filters"); bar.append(el("strong", `هفتهٔ ${dayLabel(start)} تا ${dayLabel(end)}`), action("هفتهٔ قبل", () => shift(-1), "text-button"), action("هفتهٔ بعد", () => shift(1), "text-button"),
    selectFilter("واحد", [["all", "همهٔ واحدها"], ...Object.keys(unitMetrics).map(u => [u, units[u]])], s.unit, v => { s.unit = v; renderUnitReports(); }));
  root.append(bar);
  const week = internal.reports.filter(r => r.date >= start && r.date <= end && (s.unit === "all" || r.unit === s.unit));
  for (const u of Object.keys(unitMetrics).filter(u => s.unit === "all" || u === s.unit)) {
    const list = week.filter(r => r.unit === u).sort((a, b) => a.date.localeCompare(b.date)), box = el("section", undefined, "panel week-summary"); box.append(el("h3", `${units[u]} · ${faDigits(list.length)} از ۶ روز کاری گزارش داده`));
    if (!list.length) { box.append(el("p", "این هفته گزارشی ثبت نشده.", "muted")); root.append(box); continue; }
    const sums = {}; for (const r of list) for (const [k, v] of Object.entries(r.metrics || {})) { const n = Number(normalizeDigits(String(v))); if (Number.isFinite(n) && n) sums[k] = (sums[k] || 0) + n; }
    if (Object.keys(sums).length) box.append(el("p", `جمع عددها: ${Object.entries(sums).map(([k, v]) => `${k} ${faDigits(v)}`).join(" · ")}`));
    for (const [key, title] of [["done", "کارهای انجام‌شده"], ["issues", "مشکل و مانع"], ["request", "درخواست از مدیر"]]) { const items = list.filter(r => String(r[key] || "").trim()); if (!items.length) continue; box.append(el("h4", title)); const ul = el("ul"); for (const r of items) ul.append(el("li", `${dayLabel(r.date)}: ${r[key]}`)); box.append(ul); }
    root.append(box);
  }
  root.append(action("خروجی اکسل هفته", () => finDownload(`گزارش-هفته-${sheetDate(start).replace(/\//g, "-")}`, [{ name: "هفته", headers: ["واحد", "تاریخ", "گزارش‌دهنده", "کارهای انجام‌شده", "مشکل و مانع", "درخواست", "وضعیت"], rows: week.map(r => [units[r.unit], sheetDate(r.date), staffName(r.author), r.done || "", r.issues || "", r.request || "", reportStatus[r.status]?.[0] || r.status]) }]), "text-button"));
}
renderUnitReports = (orig => function () {
  if (reportsState.open === "week") { const root = byId("unitreports-root"); root.replaceChildren(); root.append(action("بازگشت به فهرست", () => { reportsState.open = null; renderUnitReports(); }, "text-button cc-back")); renderWeekSummary(root); return; }
  orig(); if (reportsState.open) return; const bar = byId("unitreports-root")?.querySelector(".list-filters"); if (bar) bar.append(action("جمع‌بندی هفته", () => { reportsState.open = "week"; reportsState.weekStart = fdWeekStart(reportsState.to || todayISO); renderUnitReports(); }, "text-button"));
})(renderUnitReports);
internalRenderers.unitreports = () => renderUnitReports();

// ── ۳. شمارهٔ دوم در پرونده: کنار شمارهٔ اول، قابل ثبت و ویرایش ─────────────
renderCases = (orig => function (...a) { const r = orig.apply(this, a); try {
  const c = demo.state.cases.find(x => x.id === selectedCaseId), grid = c && document.querySelector("#view-patientfiles .bt-identity-grid"); if (!grid || grid.querySelector(".fd-phone2")) return r;
  const p = demo.people.find(x => x.id === c.personId); if (!p) return r;
  const cells = [...grid.querySelectorAll(".bt-field")], first = cells.find(x => x.querySelector(":scope>span")?.textContent === "شماره موبایل"); cells.find(x => x.querySelector(":scope>span")?.textContent === "شماره موبایل دوم")?.remove();
  const row = el("div", undefined, "bt-field fd-phone2"), input = el("input"), st = el("small", "", "muted"); input.type = "tel"; input.inputMode = "tel"; input.maxLength = 14; input.value = p.phone2 ? faDigits(p.phone2) : ""; input.placeholder = "اختیاری"; input.setAttribute("aria-label", "شماره موبایل دوم");
  const save = action("ثبت", () => { try { demo.setPhone2(p.id, input.value); st.textContent = "ثبت شد."; } catch (e) { st.textContent = e.message; } }, "text-button");
  row.append(el("span", "شماره موبایل دوم"), input, save, st); (first || grid.lastElementChild)?.after(row);
} catch {} return r; })(renderCases);
