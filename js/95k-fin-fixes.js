"use strict";
// اصلاحات مالی مدیر (۱۴۰۵/۰۹/۲۹):
// ۳) فرم مالی عمل: هر کادر تمام عدد و متن را بی‌جابه‌جایی نشان می‌دهد.  ۴) راهنمای پرداخت ترکیبی نقدی و چک.
// ۵) کنترل اقلام عمل: ثبت مالی یا کادر و اقلامِ جاافتاده با انتخاب بیمار.  ۸) تعرفهٔ کادر عمل و بستانکاری حساب هر پزشک.
// ۹) یک صفحهٔ کامل «تنظیمات حسابداری».  ۱۱) دکمهٔ «به‌روزرسانی اسناد».

// ── داده‌های تازهٔ تنظیمات (هر کلید یک رکورد ذخیره) ──────────────────
for (const k of ["customAccounts", "customCenters", "teamRoles", "teamMembers"]) fin.data[k] ||= {};
const TEAM_ROLES = [["surgeon", "جراح", "doctor"], ["assistant", "دستیار جراح", "assistant"], ["anesthesia", "متخصص بیهوشی", "doctor"], ["technician", "تکنسین", "technician"], ["nurse", "پرستار اتاق عمل", "personnel"]];
const teamRoleName = k => fin.data.teamRoles[k]?.name || TEAM_ROLES.find(r => r[0] === k)?.[1] || k;

// حساب معین و مرکز هزینهٔ تعریف‌شده در تنظیمات، به فهرست‌های مدل اضافه می‌شود.
function finMergeCustom() {
  for (const a of Object.values(fin.data.customAccounts)) {
    const i = fin.accounts.findIndex(y => y.code === a.code);
    if (a.deleted) { if (i >= 0 && fin.accounts[i].custom) fin.accounts.splice(i, 1); continue; }
    const g = fin.groups.find(g => g[0] === String(a.code).slice(0, 2)); if (!g) continue;
    if (i < 0) fin.accounts.push({ code: a.code, name: a.name, group: g[1], nature: g[2], kind: g[3], custom: true }); else fin.accounts[i].name = a.name;
  }
  for (const c of Object.values(fin.data.customCenters)) {
    const x = fin.costCenters.find(y => y.id === c.id);
    if (!x) fin.costCenters.push({ id: c.id, name: c.name, crm: c.crm || "کلینیک", active: true, custom: true }); else { x.name = c.name; if (c.crm) x.crm = c.crm; }
  }
}

// ── ۸. تعرفهٔ کادر عمل: هر عضو کادر به حساب خودش بستانکار می‌شود ─────────
// بدهکار: «کادر اتاق عمل (جمعی)» که واریزی اتاق عمل به آن بستانکار شده است؛ پس هزینه دوبار شمرده نمی‌شود.
// فقط برای کادری که بعد از تعیین تعرفه ثبت شده سند صادر می‌شود (سند گذشته خودکار ساخته نمی‌شود).
function teamFeeSync() {
  const F = fin.data, team = fin.parties.find(p => p.id === "or-team"); if (!team) return;
  for (const s of demo.state.surgeries) {
    const r = s.doctorRecord; if (!r || s.importedHistorical || s.status === "cancelled") continue;
    for (const m of r.members || []) {
      const key = `team-fee:${s.id}:${m}`; if (F.synced[key]) continue;
      const mm = F.teamMembers[m], role = mm && F.teamRoles[mm.role], p = mm && fin.parties.find(x => x.id === mm.partyId);
      if (!p || !(role?.amount > 0) || String(r.at || "") < String(role.since || "")) continue;
      const c = demo.state.cases.find(x => x.id === s.caseId); if (!c) continue;
      const day = s.actualDate || s.date, label = `کادر عمل · ${m} (${role.name}) · عمل ${s.type || ""} ${jalaliText(day)} · ${person(c.personId)}`;
      try {
        const v = fin.post({ date: day, desc: `${label} · اقلام: ${r.equipment || "—"}`, source: { kind: "team-fee", id: `${s.id}:${m}` }, costCenter: "surgery",
          lines: [{ moein: fin.partyTypes[team.type][1], tafsili: "party:or-team", debit: role.amount, desc: `سهم ${m} از کادر عمل` }, { moein: fin.partyTypes[p.type][1], tafsili: `party:${p.id}`, credit: role.amount, desc: label }] });
        F.synced[key] = { voucher: v.id };
      } catch (e) { F.synced[key] = { error: e.message }; }
    }
  }
}
fin.sync = (orig => (...a) => { finMergeCustom(); const out = orig(...a); try { teamFeeSync(); } catch {} return out; })(fin.sync);
const finSelectable0 = fin.selectableExpenses; fin.selectableExpenses = () => { finMergeCustom(); return finSelectable0(); };
setTimeout(() => { if (typeof VC_SOURCE === "object") VC_SOURCE["team-fee"] = ["کادر عمل", "fin-setup"]; }, 0);

// ── ۹. صفحهٔ کامل «تنظیمات حسابداری» ─────────────────────────────
const FIN_EXTRA_TABS = [["team", "کادر عمل و تعرفه"], ["manual", "سند دستی"]];
Object.assign(TAB_LABEL, { "fin-setup": "تنظیمات حسابداری" }); if (typeof titles === "object") titles["fin-setup"] = "تنظیمات حسابداری";
const finUsed = code => fin.journal().some(j => j.moein === code);
function setupRowEditor(body, cells, onSave, onDelete) {
  const tr = el("tr"); for (const c of cells) { const td = el("td"); td.append(c); tr.append(td); }
  const td = el("td"); td.append(action("ذخیره", onSave, "text-button"), ...(onDelete ? [action("حذف", onDelete, "text-button")] : [])); tr.append(td); body.append(tr); return tr;
}
function setupCoding(root) {
  const box = el("section", undefined, "panel setup-editor"), say = el("p", "", "data-message"); say.setAttribute("role", "status");
  box.append(el("h3", "افزودن و ویرایش حساب معین"), el("p", "حساب تازه زیر یکی از گروه‌ها ساخته می‌شود و کدش خودکار است. نام هر حساب قابل اصلاح است؛ حساب تازه‌ای که هنوز سندی نخورده حذف می‌شود.", "muted"));
  const grp = finSel(fin.groups.map(g => [g[0], `${faDigits(g[0])} · ${g[1]}`]), "06"), name = textInput("", 80); name.placeholder = "نام حساب تازه"; grp.setAttribute("aria-label", "گروه"); name.setAttribute("aria-label", "نام حساب تازه");
  const add = el("div", undefined, "checklist-add"); add.append(grp, name, action("افزودن حساب", () => guarded(finStatus("fin-setup"), () => {
    if (!finCanUse()) throw Error("فقط مدیر و مسئول مالی حساب تعریف می‌کنند.");
    const n = name.value.trim(); if (n.length < 2) throw Error("نام حساب را بنویسید."); if (fin.accounts.some(a => a.name === n)) throw Error("حسابی با این نام هست.");
    const codes = fin.accounts.filter(a => a.code.startsWith(grp.value)).map(a => Number(a.code)), code = String(Math.max(Number(`${grp.value}0100`), ...codes) + 1).padStart(6, "0");
    fin.data.customAccounts[code] = { id: code, code, name: n, by: whoAmI?.() || "", at: new Date().toISOString() }; finMergeCustom(); storeSoon(); rerenderFin();
    message(finStatus("fin-setup"), `حساب ${faDigits(code)} · ${n} تعریف شد.`);
  }), "refresh-button"));
  box.append(add, say);
  const t = el("table", undefined, "bt-table"), body = el("tbody"), hr = el("tr"); for (const h of ["کد", "نام", "گروه", ""]) hr.append(el("th", h)); const th = el("thead"); th.append(hr); t.append(th, body);
  for (const a of fin.accounts) {
    const n = textInput(a.name, 80); n.setAttribute("aria-label", `نام حساب ${a.code}`);
    setupRowEditor(body, [faDigits(a.code), n, a.group], () => guarded(finStatus("fin-setup"), () => {
      if (!finCanUse()) throw Error("فقط مدیر و مسئول مالی.");
      const v = n.value.trim(); if (v.length < 2) throw Error("نام حساب را بنویسید.");
      fin.data.customAccounts[a.code] = { ...(fin.data.customAccounts[a.code] || { id: a.code, code: a.code }), name: v, deleted: false }; finMergeCustom(); storeSoon(); message(finStatus("fin-setup"), `نام حساب ${faDigits(a.code)} اصلاح شد.`);
    }), a.custom ? () => guarded(finStatus("fin-setup"), () => { if (finUsed(a.code)) throw Error("این حساب سند دارد و حذف نمی‌شود."); fin.data.customAccounts[a.code].deleted = true; finMergeCustom(); storeSoon(); rerenderFin(); }) : null);
  }
  const wrap = el("div", undefined, "bt-table-scroll"); wrap.append(t); box.append(wrap); root.append(box);
}
function setupCenters(root) {
  const box = el("section", undefined, "panel setup-editor");
  box.append(el("h3", "افزودن و ویرایش مرکز هزینه"));
  const name = textInput("", 60), crm = textInput("", 60); name.placeholder = "نام مرکز تازه"; crm.placeholder = "مرکز هم‌ارز سی‌آر‌ام (اختیاری)"; name.setAttribute("aria-label", "نام مرکز تازه"); crm.setAttribute("aria-label", "مرکز هم‌ارز");
  const add = el("div", undefined, "checklist-add"); add.append(name, crm, action("افزودن مرکز", () => guarded(finStatus("fin-setup"), () => {
    if (!finCanUse()) throw Error("فقط مدیر و مسئول مالی.");
    const n = name.value.trim(); if (n.length < 2) throw Error("نام مرکز را بنویسید."); if (fin.costCenters.some(c => c.name === n)) throw Error("مرکزی با این نام هست.");
    const id = `cc-${Date.now().toString(36)}`; fin.data.customCenters[id] = { id, name: n, crm: crm.value.trim() }; finMergeCustom(); storeSoon(); rerenderFin();
  }), "refresh-button"));
  box.append(add);
  const t = el("table", undefined, "bt-table"), body = el("tbody");
  for (const c of fin.costCenters) {
    const n = textInput(c.name, 60), m = textInput(c.crm || "", 60); n.setAttribute("aria-label", `نام ${c.name}`); m.setAttribute("aria-label", `هم‌ارز ${c.name}`);
    setupRowEditor(body, [n, m], () => guarded(finStatus("fin-setup"), () => { if (!finCanUse()) throw Error("فقط مدیر و مسئول مالی."); if (n.value.trim().length < 2) throw Error("نام مرکز را بنویسید."); fin.data.customCenters[c.id] = { id: c.id, name: n.value.trim(), crm: m.value.trim() }; finMergeCustom(); storeSoon(); message(finStatus("fin-setup"), "مرکز هزینه اصلاح شد."); }));
  }
  t.append(body); box.append(t); root.append(box);
}
function setupTeam(root) {
  const F = fin.data, box = el("section", undefined, "panel setup-editor");
  box.append(el("h3", "تعرفهٔ ثابت هر نقش در کادر عمل"), el("p", "وقتی کادر عمل ثبت شود، حساب هر عضو به تعرفهٔ نقشش بستانکار می‌شود و «کادر اتاق عمل (جمعی)» بدهکار. شرح سند نام عضو، نقش، عمل، تاریخ، بیمار و اقلام مصرفی را دارد. تعرفهٔ تازه فقط برای کادرِ ثبت‌شده از همین لحظه سند می‌زند.", "muted"));
  const t = el("table", undefined, "bt-table"), body = el("tbody"), hr = el("tr"); for (const h of ["نقش", "مبلغ هر عمل (ریال)", "از تاریخ", ""]) hr.append(el("th", h)); const th = el("thead"); th.append(hr); t.append(th, body);
  for (const [k, def] of TEAM_ROLES) {
    const cur = F.teamRoles[k], n = textInput(cur?.name || def, 40), amt = finMoney(cur?.amount ?? ""); n.setAttribute("aria-label", `نام نقش ${def}`); amt.setAttribute("aria-label", `تعرفهٔ ${def}`);
    setupRowEditor(body, [n, amt, cur?.since ? timestamp(cur.since) : "—"], () => guarded(finStatus("fin-setup"), () => {
      if (!finCanUse()) throw Error("فقط مدیر و مسئول مالی تعرفه تعیین می‌کنند.");
      const v = finRead(amt); F.teamRoles[k] = { id: k, name: n.value.trim() || def, amount: v, since: cur?.amount === v && cur?.since ? cur.since : new Date().toISOString(), by: whoAmI?.() || "" }; storeSoon(); rerenderFin();
      message(finStatus("fin-setup"), `تعرفهٔ ${F.teamRoles[k].name}: ${rial(v)}`);
    }));
  }
  box.append(t);
  box.append(el("h3", "نقش و حساب هر عضو کادر"), el("p", "اگر طرف حسابی انتخاب نشود، با ذخیره یک طرف حساب به نام همان عضو ساخته می‌شود.", "muted"));
  const t2 = el("table", undefined, "bt-table"), b2 = el("tbody"), h2 = el("tr"); for (const h of ["عضو کادر", "نقش", "حساب (طرف حساب)", "ماندهٔ بستانکار", ""]) h2.append(el("th", h)); const th2 = el("thead"); th2.append(h2); t2.append(th2, b2);
  const members = demo.doctorCatalog?.members || [];
  for (const m of members) {
    const cur = F.teamMembers[m], role = finSel(TEAM_ROLES.map(([k]) => [k, teamRoleName(k)]), cur?.role || "", "نقش را انتخاب کنید");
    const pick = finSel(fin.parties.filter(p => p.type !== "patient" && !p.hidden).map(p => [p.id, `${p.name} · ${fin.partyTypes[p.type][0]}`]), cur?.partyId || "", "حساب تازه به نام همین عضو"); pick.dataset.searchable = "1";
    role.setAttribute("aria-label", `نقش ${m}`); pick.setAttribute("aria-label", `حساب ${m}`);
    const bal = cur?.partyId ? -fin.balance(fin.partyTypes[fin.parties.find(p => p.id === cur.partyId)?.type || "doctor"][1], `party:${cur.partyId}`) : 0;
    setupRowEditor(b2, [m, role, pick, bal ? rial(bal) : "—"], () => guarded(finStatus("fin-setup"), () => {
      if (!finCanUse()) throw Error("فقط مدیر و مسئول مالی.");
      if (!role.value) throw Error(`نقش ${m} را انتخاب کنید.`);
      let pid = pick.value;
      if (!pid) { const type = TEAM_ROLES.find(r => r[0] === role.value)[2]; const ex = fin.parties.find(p => p.name === m && p.type !== "patient"); pid = ex ? ex.id : fin.saveParty({ name: m, type }).id; }
      F.teamMembers[m] = { id: m, role: role.value, partyId: pid }; storeSoon(); rerenderFin(); message(finStatus("fin-setup"), `${m}: ${teamRoleName(role.value)} · حساب ${partyName(pid)}`);
    }));
  }
  if (!members.length) emptyRow(b2, "فهرست کادر عمل خالی است.", 5);
  const w2 = el("div", undefined, "bt-table-scroll"); w2.append(t2); box.append(w2);
  const fees = fin.data.vouchers.filter(v => v.source?.kind === "team-fee").slice(-20).reverse();
  if (fees.length) { box.append(el("h3", "آخرین سندهای کادر عمل")); finTable(box, ["سند", "تاریخ", "شرح", "مبلغ"], fees.map(v => [voucherNo(v.id), jalaliText(v.date), v.desc, rial(v.lines[0]?.debit || 0)]), ""); }
  root.append(box);
}
function setupManual(root) {
  const box = el("section", undefined, "panel setup-editor");
  box.append(el("h3", "ثبت دستی هر موضوع حسابداری"), el("p", "هر رویدادی که فرم جدا ندارد (اصلاح، تعدیل، انتقال بین حساب‌ها، افتتاحیه) با سند دستی ثبت می‌شود: هر ردیف حساب معین، تفصیلی، بدهکار یا بستانکار و شرح دارد و جمع دو طرف باید برابر باشد.", "muted"),
    action("سند دستی تازه", () => { const v = finS("fin-vouchers", { q: "" }); v.open = "new"; v.edit = null; navigateToView("fin-vouchers"); }, "refresh-button"));
  const links = el("div", undefined, "setup-links");
  for (const [v, t] of [["fin-receipts", "دریافت و پرداخت"], ["fin-costs", "هزینه و درآمد"], ["fin-transfers", "انتقال وجه"], ["fin-cheques", "چک‌ها"], ["inv-factors", "فاکتورها"], ["inv-products", "کالا و کاردکس"]]) links.append(action(t, () => navigateToView(v), "text-button"));
  box.append(el("p", "فرم‌های آماده:", "muted"), links); root.append(box);
}
renderSetup = (orig => function (root) {
  finMergeCustom();
  const s = finS("fin-setup", { tab: "coding" }); orig(root);
  const tabs = root.querySelector(".bt-tab-row");
  if (tabs) for (const [k, v] of FIN_EXTRA_TABS) { const b = action(v, () => { s.tab = k; rerenderFin(); }, "bt-tab"); b.setAttribute("aria-selected", String(s.tab === k)); tabs.append(b); }
  tabs?.before(el("p", "همهٔ تعریف‌های حسابداری اینجاست: حساب‌ها، مراکز هزینه، بانک و صندوق، طرف حساب‌ها، خدمت‌ها، سهم پزشکان، تعرفهٔ کادر عمل و سند دستی.", "muted setup-intro"));
  if (s.tab === "coding") setupCoding(root);
  if (s.tab === "centers") setupCenters(root);
  if (s.tab === "parties") { const b = el("section", undefined, "panel setup-editor"); b.append(el("h3", "افزودن، ویرایش و حذف طرف حساب"), action("بازکردن فهرست طرف حساب‌ها", () => partyDialog(() => rerenderFin()), "refresh-button")); root.prepend(b); }
  if (s.tab === "team") setupTeam(root);
  if (s.tab === "manual") setupManual(root);
})(renderSetup);
finRenderers["fin-setup"] = renderSetup;

// ── ۱۱. اسناد: دکمهٔ به‌روزرسانی ──────────────────────────────────
finRenderers["fin-vouchers"] = (orig => root => {
  orig(root);
  if (finS("fin-vouchers", {}).open) return;
  const b = action("به‌روزرسانی اسناد", async () => { b.disabled = true; try { if (!session.demo && typeof storePull === "function") await storePull(); } catch {} fin.sync(); rerenderFin(); message(finStatus("fin-vouchers"), `اسناد به‌روز شد · ${faDigits(fin.data.vouchers.length)} سند`); }, "text-button vouchers-refresh");
  root.querySelector(".list-filters, .bt-toolbar")?.append(b) || root.prepend(b);
})(finRenderers["fin-vouchers"]);

// ── ۵. کنترل اقلام عمل: ثبت مالی یا کادر و اقلامِ جاافتاده با انتخاب بیمار ──
const controlFix = { id: null };
renderSurgeryControl = (orig => function () {
  orig();
  const root = byId("surgerycontrol-root"); if (!root) return;
  const rows = fin.surgeryControl().filter(r => r.issues.some(i => /مالی|اقلام/.test(i)));
  const box = el("section", undefined, "panel control-fix"); box.append(el("h3", "اصلاح عمل ناقص"), el("p", "بیمار را انتخاب کنید؛ هر چه از مالی یا کادر و اقلامش جا مانده همین‌جا ثبت می‌شود.", "muted"));
  const pick = finSel(rows.map(r => [r.surgery.id, `${person(r.personId)} · ${jalaliText(r.surgery.actualDate || r.surgery.date)} · ${r.issues.join("، ")}`]), controlFix.id || "", rows.length ? "بیمار را انتخاب کنید" : "عمل ناقصی نیست");
  pick.setAttribute("aria-label", "بیمار"); pick.dataset.searchable = "1"; pick.addEventListener("change", () => { controlFix.id = pick.value; renderSurgeryControl(); });
  box.append(pick);
  const s = demo.state.surgeries.find(x => x.id === controlFix.id), row = s && rows.find(r => r.surgery.id === s.id);
  if (s && row) {
    const say = el("p", "", "data-message"); say.setAttribute("role", "status");
    if (!s.finance && (typeof canView !== "function" || canView("patientfinance"))) box.append(el("p", "مالی این عمل ثبت نشده است.", "muted"), action("ثبت مالی عمل", () => openPatientFinance(s.id), "refresh-button"));
    if (!s.doctorRecord) {
      const cat = demo.doctorCatalog, form = el("form", undefined, "control-team"), mem = el("fieldset"), items = el("fieldset");
      mem.append(el("legend", "کادر حاضر در عمل"));
      for (const m of cat.members) { const l = el("label", undefined, "demo-check"), c = el("input"); c.type = "checkbox"; c.value = m; l.append(c, el("span", m)); mem.append(l); }
      items.append(el("legend", "اقلام مصرفی (تعداد)"));
      for (const it of cat.items) { const i = el("input"); i.inputMode = "numeric"; i.value = "0"; i.dataset.item = it; i.setAttribute("aria-label", it); items.append(labelled(it, i)); }
      const none = el("input"); none.type = "checkbox"; const nl = el("label", undefined, "demo-check"); nl.append(none, el("span", "مصرفی نداشت")); items.append(nl);
      const submit = el("button", "ثبت کادر و اقلام", "refresh-button"); submit.type = "submit";
      form.append(mem, items, submit);
      form.addEventListener("submit", e => { e.preventDefault(); try {
        demo.fillDoctorRecord(s.id, { members: [...mem.querySelectorAll("input:checked")].map(i => i.value), items: [...items.querySelectorAll("input[data-item]")].map(i => ({ name: i.dataset.item, quantity: Number(normalizeDigits(i.value)) || 0 })).filter(i => i.quantity), noEquipment: none.checked });
        storeSoon(); controlFix.id = null; renderSurgeryControl(); message("surgerycontrol-status", "کادر و اقلام ثبت شد.");
      } catch (err) { say.textContent = err.message; say.classList.add("warning"); } });
      box.append(form);
    }
    box.append(say);
  }
  root.querySelector(".demo-metrics")?.after(box);
})(renderSurgeryControl);
if (!byId("surgerycontrol-status")) { const st = el("p", "", "data-message"); st.id = "surgerycontrol-status"; st.setAttribute("role", "status"); byId("surgerycontrol-root")?.before(st); }

// ── ۳ و ۴. فرم مالی عمل: هر ردیف در چند خط، با عنوان بالای هر کادر؛ راهنمای پرداخت ترکیبی ──
surgeryFinanceForm = (orig => function (...a) {
  const form = orig.apply(this, a);
  try {
    for (const table of form.querySelectorAll("table.finance-editor")) {
      const heads = [...table.querySelectorAll("thead th")].map(th => th.textContent.trim());
      const label = tr => [...tr.children].forEach((td, i) => { td.dataset.label = heads[i] || ""; });
      table.querySelectorAll("tbody tr").forEach(label);
      new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.tagName === "TR" && label(n)))).observe(table.tBodies[0], { childList: true });
    }
    for (const lg of form.querySelectorAll("fieldset > legend")) if (/تجهیزات|اتاق عمل/.test(lg.textContent) && !lg.parentElement.querySelector(".mix-hint"))
      lg.after(el("p", "پرداخت ترکیبی: بخشی را در یک ردیف نقدی یا به طرف حساب بزنید و باقی را در ردیف دیگر با تیک «چک» و مشخصات چک. جمع چک‌های عمل یک‌جا به «اسناد در جریان وصول» می‌رود و هر چک در «چک‌های دریافتی» دیده می‌شود.", "muted mix-hint"));
  } catch {}
  return form;
})(surgeryFinanceForm);
