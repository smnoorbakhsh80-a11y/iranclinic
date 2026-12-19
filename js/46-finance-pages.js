"use strict";
// صفحه‌های مالی و انبار (روی هستهٔ 44-finance-model.js). همه به ریال.
// داخلی کلینیک ← «مالی و انبار» (فقط مدیر و مسئول مالی؛ تنخواه برای دارندهٔ تنخواه هم).
// ارتباط با بیمار ← «صندوق و صورتحساب پذیرش» و «ودیعه و حساب بیمار». مالی عمل موجود دست نخورده و خودکار سند می‌خورد.

const fin = createFinance(demo, () => todayISO);
const finUser = () => { fin.data.user = typeof staffName === "function" ? staffName(internal.me) : ""; };
// طرف حسابِ پیدانشده صفحه را نمی‌خواباند.
const partyName = id => { try { return fin.party(id).name; } catch { return "—"; } };
// برچسب حساب بانکی همیشه با شمارهٔ کامل حساب (برای جلوگیری از انتخاب اشتباه)
const bankLabel = b => !b ? "حساب نامشخص" : `${b.name}${b.accountNo ? ` · ${faDigits(b.accountNo)}` : " · شمارهٔ حساب ثبت نشده"}`;
// نام حساب همراه با شمارهٔ حساب برای هر متنی که حساب را نام می‌برد؛ متن ذخیره‌شده تغییر نمی‌کند (اگر شماره ثبت نشده باشد همان متن می‌ماند)
const accountText = text => { const t = String(text ?? ""); if (!t || typeof fin !== "object") return t; const a = fin.resolveAccount(t), b = a && a.key.startsWith("bank:") ? fin.banks.find(x => `bank:${x.id}` === a.key) : null; return b?.accountNo ? bankLabel(b) : t; };
const placeName = key => { const [k, v] = String(key).split(":"); const b = k === "box" ? fin.boxes.find(x => x.id === v) : fin.banks.find(x => x.id === v); return b ? (k === "bank" ? bankLabel(b) : b.name) : key; };
const rial = n => `${Number(n || 0).toLocaleString("fa-IR")} ریال`;
const finCanUse = () => typeof can === "function" ? can("fin") : ["manager", "finance"].includes(internal.me);
const finState = {};
const finS = (key, init) => finState[key] ||= { preset: "all", from: "", to: "", open: null, ...init }; // همهٔ تاریخ‌ها؛ اطلاعات واردشده از ماه‌های قبل است
const ROOM_FIN_VIEWS = ["fin-cheques", "fin-installments", "fin-treasury", "fin-surgerymonth"];
function finGuard(root, extra = []) { if (finCanUse() || extra.includes(internal.me) || (ROOM_FIN_VIEWS.includes(location.hash.slice(1)) && typeof can === "function" && (can("room-fin") || can("surgery")))) return false; root.append(el("p", "این بخش فقط برای مدیر و مسئول مالی است؛ «کاربر» بالای صفحه را عوض کنید.", "panel data-message warning")); return true; }
function finMoney(value = "") { const i = moneyField(el("input")); i.value = value === "" ? "" : formatRial(String(value)); return i; }
const finRead = i => Number(parseRial(i.value) || 0);
const finQuantity = value => Number(normalizeDigits(String(value)).replace(/٫/g,"."));
function finSel(choices, value, blank) { const s = el("select"); options(s, [...(blank ? [{ id: "", name: blank }] : []), ...choices.map(c => Array.isArray(c) ? { id: c[0], name: c[1] } : c)], value); return s; }
const partyChoices = (type, all = false) => type === "patient" ? demo.people.map(p => [p.id, p.name]) : fin.parties.filter(p => p.type === type && (all || !p.hidden)).map(p => [p.id, p.name]);
const activeParties = () => fin.parties.filter(p => p.type !== "patient" && !p.hidden);
// دکمهٔ «+» کنار هر کادر طرف حساب: افزودن تازه و حذف از فهرست (۱۴۰۵/۰۹/۲۲).
// refill فهرست همان کادر را دوباره می‌سازد؛ added طرف حسابِ تازه است (برای انتخاب خودکار).
function partyPlus(select, refill) {
  if (!session.demo && !["fin", "finance-p", "fin-reception"].some(p => can(p))) return null;
  const b = action("+", () => partyDialog(added => refill(added)), "party-plus");
  b.title = "افزودن یا حذف طرف حساب"; b.setAttribute("aria-label", "افزودن یا حذف طرف حساب");
  const listen = () => { if (!select.isConnected) document.removeEventListener("fin:parties", listen); else refill(null); };
  document.addEventListener("fin:parties", listen);
  return b;
}
function partyDialog(onAdd) {
  const d = el("dialog", undefined, "pc-dialog party-dialog"), title = el("h2", "طرف حساب‌ها"); title.id = `pt-${Date.now()}`; d.setAttribute("aria-labelledby", title.id);
  const name = textInput("", 100); name.placeholder = "نام طرف حساب تازه"; name.setAttribute("aria-label", "نام طرف حساب تازه");
  const type = finSel([["company", "شرکت"], ["person", "شخص"], ["hospital", "بیمارستان"], ...Object.entries(fin.partyTypes).filter(([k]) => !["patient", "company", "person"].includes(k)).map(([k, v]) => [k, v[0]])], "company"); type.setAttribute("aria-label", "نوع طرف حساب تازه");
  const search = textInput("", 70); search.type = "search"; search.placeholder = "جست‌وجو برای حذف یا بازگرداندن…"; search.setAttribute("aria-label", "جست‌وجوی طرف حساب");
  const msg = el("p", "", "data-message warning"); msg.setAttribute("role", "status"); msg.hidden = true;
  const say = t => { msg.textContent = t; msg.hidden = !t; };
  const list = el("ul", undefined, "party-list"), gone = el("details", undefined, "party-gone"), goneList = el("ul", undefined, "party-list"), goneSum = el("summary"); gone.append(goneSum, goneList);
  const changed = () => { storeSoon(); document.dispatchEvent(new Event("fin:parties")); draw(); };
  const row = p => {
    const li = el("li"), label = el("span", p.name); label.append(el("small", fin.partyTypes[p.type][0], "muted"));
    let sure = false;
    const b = action(p.hidden ? "بازگرداندن" : "حذف", () => {
      if (!p.hidden && !sure) { sure = true; b.textContent = "حذف شود؟"; b.classList.add("sure"); return; }
      try { finUser(); fin.setPartyActive(p.id, !!p.hidden); say(""); changed(); } catch (e) { say(e.message); sure = false; b.textContent = p.hidden ? "بازگرداندن" : "حذف"; b.classList.remove("sure"); }
    }, "text-button");
    b.type = "button";
    // «ویرایش»: نام و نوع همان‌جا اصلاح می‌شود (نوع فقط تا وقتی سندی نخورده).
    const edit = p.hidden ? null : action("ویرایش", () => {
      const n = textInput(p.name, 100), t = finSel(Object.entries(fin.partyTypes).filter(([k]) => k !== "patient").map(([k, v]) => [k, v[0]]), p.type);
      n.setAttribute("aria-label", "نام تازهٔ طرف حساب"); t.setAttribute("aria-label", "نوع طرف حساب");
      const save = () => { try { finUser(); fin.updateParty(p.id, { name: n.value, type: t.value }); say(""); changed(); } catch (e) { say(e.message); } };
      n.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); save(); } });
      li.replaceChildren(n, t, action("ذخیره", save), action("انصراف", draw, "text-button")); n.focus();
    }, "text-button");
    if (edit) edit.type = "button";
    li.append(label, b, ...(edit ? [edit] : [])); return li;
  };
  const draw = () => {
    const q = finSearchKey(search.value), all = fin.parties.filter(p => p.type !== "patient" && finSearchKey(p.name).includes(q));
    list.replaceChildren(...all.filter(p => !p.hidden).map(row));
    const hid = all.filter(p => p.hidden); goneList.replaceChildren(...hid.map(row)); gone.hidden = !hid.length; goneSum.textContent = `حذف‌شده‌ها (${faDigits(hid.length)})`;
  };
  const add = () => { try { finUser(); const p = fin.saveParty({ name: name.value, type: type.value }); storeSoon(); d.close(); onAdd(p); document.dispatchEvent(new Event("fin:parties")); } catch (e) { say(e.message); } };
  name.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); add(); } });
  search.addEventListener("input", draw);
  const addRow = el("div", undefined, "party-add"); addRow.append(name, type, action("افزودن", add));
  d.append(title, addRow, msg, search, list, gone, el("p", "بیمار از پذیرش ثبت می‌شود. حذف، سندهای قبلی را تغییر نمی‌دهد.", "muted"), action("بستن", () => d.close(), "text-button"));
  d.addEventListener("close", () => d.remove());
  document.body.append(d); draw(); d.showModal(); name.focus();
}
// کادرِ فهرستِ سادهٔ طرف حساب (بدون انتخاب نوع): کادر + دکمهٔ «+».
function withPartyPlus(select, choices, blank) {
  const box = el("span", undefined, "party-field");
  const plus = partyPlus(select, added => {
    const list = choices(), byName = list.some(c => c[0] === c[1]), key = added ? (byName ? added.name : added.id) : select.value;
    if (key && !list.some(c => c[0] === key)) list.push([key, added ? added.name : [...select.options].find(o => o.value === key)?.textContent || key]);
    options(select, [...(blank ? [{ id: "", name: blank }] : []), ...list.map(([id, name]) => ({ id, name }))], key);
    if (added) select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  box.append(select, ...(plus ? [plus] : [])); return box;
}
const finSearchKey = v => normalizeDigits(String(v || "")).replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\s‌]+/g, " ").trim().toLowerCase();
function searchableFinPicker(select, choices, label, initial = "") {
  const box = el("span", undefined, "fin-search-picker"), search = textInput("", 70);
  search.type = "search"; search.placeholder = "جست‌وجو…"; search.setAttribute("aria-label", `جست‌وجوی ${label}`);
  const draw = (value = select.value, auto = false) => {
    const all = choices(), q = finSearchKey(search.value), matches = all.filter(x => finSearchKey(x[1]).includes(q));
    options(select, [{ id: "", name: "انتخاب کنید" }, ...matches.map(([id,name]) => ({id,name}))], value);
    if (auto && q && !select.value && matches.length === 1) { select.value = matches[0][0]; select.dispatchEvent(new Event("change")); }
  };
  search.addEventListener("input", () => draw(select.value, true));
  box.append(search, select); draw(initial);
  return { box, search, reset(value) { search.value = ""; draw(value); } };
}
function partyPicker(grid, type = "patient", value = "") {
  const types = Object.entries(fin.partyTypes).map(([k, v]) => [k, v[0]]);
  const t = field(grid, "نوع طرف حساب", finSel(types, type)), p = el("select");
  p.setAttribute("aria-label", "طرف حساب");
  const picker = searchableFinPicker(p, () => partyChoices(t.value), "طرف حساب", value);
  const holder = el("span", undefined, "party-field"), plus = partyPlus(p, added => {
    if (added && [...t.options].some(o => o.value === added.type)) { t.value = added.type; picker.reset(added.id); p.dispatchEvent(new Event("change", { bubbles: true })); }
    else picker.reset(p.value);
  });
  holder.append(picker.box, ...(plus ? [plus] : []));
  const wrapped = field(grid, "طرف حساب", holder);
  if (plus) plus.hidden = t.value === "patient";
  t.addEventListener("change", () => { picker.reset(""); if (plus) plus.hidden = t.value === "patient"; });
  return { get: () => p.value, select: wrapped, input: p, type: t, configure(allowed, preferred, id = "") {
    options(t, types.filter(([k]) => allowed.includes(k)).map(([id,name]) => ({id,name})), preferred); picker.reset(id); if (plus) plus.hidden = t.value === "patient";
  } };
}
function finTable(root, headers, rows, empty) {
  const wrap = el("div", undefined, "panel list-table"), table = el("table", undefined, "bt-table"), head = el("tr"), body = el("tbody"), thead = el("thead");
  for (const h of headers) { const th = el("th", h); th.scope = "col"; head.append(th); } thead.append(head); table.append(thead, body); wrap.append(table); root.append(wrap);
  for (const r of rows) { const tr = el("tr"); for (const c of r) { const td = el("td"); typeof c === "object" && c ? td.append(c) : td.textContent = c ?? "—"; tr.append(td); } body.append(tr); }
  if (!rows.length) emptyRow(body, empty || "موردی نیست.", headers.length); return body;
}
// ویرایشگر ردیف‌های پرداخت (نقدی، کارتخوان، کارت، فیش، اینترنتی، چک، اعتباری، تهاتر، ودیعه)
function bankDebitNotice(bank, amount, date = "") {
  if (!bank || !Number.isFinite(amount) || amount <= 0) return "";
  const end = fin.journal().filter(j => j.moein === "010201" && j.tafsili === `bank:${bank}` && (!date || j.voucher.date <= date)).reduce((n,j) => n+j.debit-j.credit,0) - amount;
  return end < 0 ? `هشدار: ماندهٔ پس از پرداخت در ${placeName("bank:" + bank)} برابر ${rial(end)} است.` : "";
}
const fail2 = m => { throw new Error(m); };
// برچسب گزینه‌ای که در فهرست امروز نیست (چک خرج‌شده، ودیعهٔ مصرف‌شده، طرف حساب پنهان) وقتی ثبت قبلی برای اصلاح باز می‌شود.
const PRESET_LABEL = { chequeId: v => { const c = fin.data.cheques.find(x => x.id === v); return c ? `${faDigits(c.no)} · ${rial(c.amount)}` : ""; }, depositId: () => "ودیعهٔ همین ثبت", partyId: v => partyName(v), bankId: v => { const b = fin.banks.find(x => x.id === v); return b ? bankLabel(b) : ""; }, boxId: v => fin.boxes.find(b => b.id === v)?.name, posId: v => fin.posList.find(x => x.id === v)?.name };
function paymentsEditor({ direction: dirArg = "in", dateOf = () => "", patientId = () => "", methods = ["cash", "pos", "card", "bank", "online", "cheque", "credit", "party", "deposit"], fixedBox = "", factor = false, manual = false } = {}) {
  const dirOf = typeof dirArg === "function" ? dirArg : () => dirArg;
  const box = el("div", undefined, "pay-rows"), rows = el("div"), total = el("p", undefined, "muted");
  const add = (m = manual ? "" : methods[0], preset = null) => {
    const r = el("div", undefined, "checklist-add pay-row"), method = finSel(methods.map(k => [k, fin.methods[k]]), m, manual ? "روش را انتخاب کنید" : undefined), amount = finMoney(), slot = el("span", undefined, "pay-fields"); method.setAttribute("aria-label", "روش"); amount.setAttribute("aria-label", "مبلغ (ریال)");
    const inputs = {};
    const draw = () => {
      slot.replaceChildren(); for (const k of Object.keys(inputs)) delete inputs[k];
      const put = (k, node, label) => { node.setAttribute("aria-label", label); if (node.tagName === "INPUT") node.placeholder = label; inputs[k] = node; slot.append(node); };
      const v = method.value;
      if (v === "cash") put("boxId", finSel(fin.boxes.filter(b => (!fixedBox || b.id === fixedBox) && (!factor || b.id !== "petty-manage")).map(b => [b.id, b.name]), fixedBox || "box-cash"), "صندوق یا تنخواه");
      if (v === "pos") put("posId", finSel(fin.posList.map(p => [p.id, p.name]), "pos-1"), "کارتخوان");
      if (["card", "bank", "online"].includes(v)) { put("bankId", finSel(fin.banks.filter(b => b.active !== false).map(b => [b.id, bankLabel(b)]), "", "حساب را انتخاب کنید"), "حساب بانکی"); if (v !== "online") put("ref", textInput("", 40), "شمارهٔ پیگیری"); }
      if (v === "existingCheque") {
        const available = fin.data.cheques.filter(c => c.direction === "in" && c.status === "received" && fin.balance("010401", `cheque:${c.id}`) === c.amount);
        put("chequeId", finSel(available.map(c => [c.id, `${faDigits(c.no)} · ${rial(c.amount)} · ${partyName(c.partyId)}`]), "", "چک دریافتی آزاد"), "چک موجود");
        amount.readOnly = true; amount.value = "";
        inputs.chequeId.addEventListener("change", () => { const c = available.find(c => c.id === inputs.chequeId.value); amount.value = c ? formatRial(String(c.amount)) : ""; sum(); });
      } else amount.readOnly = false;
      if (v === "cheque") { put("chequeNo", textInput("", 30), "شمارهٔ چک"); if (dirOf() === "in") { put("chequeBank", textInput("", 60), "بانک صادرکننده"); put("sayadi", textInput("", 20), "شمارهٔ صیادی"); } else put("bankId", finSel(fin.banks.filter(b => b.hasCheque).map(b => [b.id, bankLabel(b)]), "bank-a"), "حساب جاری"); put("dueDate", dateInput(""), "سررسید"); }
      if (v === "credit" || v === "party") { const choices = () => activeParties().map(p => [p.id, p.name]); put("partyId", finSel(choices(), "", "طرف حساب"), "طرف حساب"); inputs.partyId.dataset.searchable = "1"; const holder = withPartyPlus(inputs.partyId, choices, "طرف حساب"); slot.append(holder); }
      if (v === "deposit") put("depositId", finSel(fin.data.deposits.filter(dp => dp.patientId === patientId() && fin.depositFree(dp) > 0).map(dp => [dp.id, `ودیعهٔ ${jalaliText(dp.date)} · آزاد ${rial(fin.depositFree(dp))}`]), "", "ودیعهٔ آزاد بیمار"), "ودیعه");
    };
    method.addEventListener("change", () => { draw(); sum(); }); amount.addEventListener("input", sum); amount.addEventListener("blur", sum); slot.addEventListener("change", sum); draw();
    r.read = () => ({ method: method.value || (finRead(amount) ? fail2("روش هر ردیف را انتخاب کنید.") : ""), amount: finRead(amount), ...Object.fromEntries(Object.entries(inputs).map(([k, n]) => [k, k === "dueDate" ? readDate(n) : n.value.trim()])) });
    r.append(method, amount, slot, action("حذف", () => { r.remove(); sum(); }, "text-button")); rows.append(r);
    if (preset) { if (m && ![...method.options].some(o => o.value === m)) method.append(new Option(fin.methods[m] || m, m)); method.value = m; draw();
      for (const [k, n] of Object.entries(inputs)) { const v = preset[k] ?? ""; if (n.tagName === "SELECT" && v && ![...n.options].some(o => o.value === v)) n.append(new Option(PRESET_LABEL[k]?.(v) || "ثبت قبلی", v)); n.value = k === "dueDate" ? jalaliText(v) : v; }
      amount.value = formatRial(String(preset.amount || "")); }
    return r;
  };
  const sum = () => { let t = 0; for (const r of rows.children) { try { t += r.read().amount; } catch { } } total.textContent = `جمع پرداخت: ${rial(t)}`;
    const byBank = new Map();
    if (dirOf() === "out") for (const r of rows.children) { try {
      const p = r.read(), id = ["bank", "card", "online"].includes(p.method) ? p.bankId : p.method === "pos" ? fin.posList.find(x => x.id === p.posId)?.bankId : "";
      if (id) byBank.set(id, (byBank.get(id) || 0) + p.amount);
    } catch {} }
    for (const [id, amount] of byBank) { let date; try { date = dateOf(); } catch {} const warn = bankDebitNotice(id,amount,date); if (warn) total.append(el("span", warn, "warning")); }
    box.dispatchEvent(new Event("change")); };
  box.append(rows, action("+ ردیف پرداخت", () => add(), "text-button"), total); add();
  box.load = list => { rows.replaceChildren(); for (const p of list || []) add(p.method, p); if (!rows.children.length) add(); sum(); };
  box.refreshNotice = sum; box.read = () => Array.from(rows.children).map(r => r.read()).filter(p => p.amount); box.reset = () => { rows.replaceChildren(); add(); sum(); };
  return box;
}
function finPage(root, key, { filters = [], newLabel, form, list }) {
  const s = finState[key];
  if (s.open === "new") { root.append(action("بازگشت به فهرست", () => { s.open = null; s.edit = null; rerenderFin(); }, "text-button cc-back"), form()); return; }
  const bar = el("div", undefined, "panel list-filters"); bar.append(...filters); if (newLabel) bar.append(action(newLabel, () => { s.open = "new"; s.edit = null; rerenderFin(); })); root.append(bar); list(root);
}
const finStatus = key => `${key}-status`;
const finDone = (key, text) => { finState[key].open = null; finState[key].edit = null; rerenderFin(); message(finStatus(key), text); };
const voucherNo = vid => { const v = fin.data.vouchers.find(x => x.id === vid); return v ? `${faDigits(v.fixedNo)}${v.type === "temp" ? " (موقت)" : ""}${v.status === "void" ? " (باطل)" : ""}` : "—"; };

// ── اسناد بر پایهٔ شمارهٔ سند (درخواست مالی ۱۴۰۵/۰۹/۲۴، موارد ۱، ۲، ۵، ۸ و ۱۱) ─────────
const VTYPES = [["all", "همهٔ اسناد"], ["final", "فقط قطعی"], ["temp", "فقط موقت"]];
const vtypeOk = (v, s) => !s.vtype || s.vtype === "all" || (v.type === "temp" ? "temp" : "final") === s.vtype;
const vSum = v => v.lines.reduce((t, l) => [t[0] + (l.debit || 0), t[1] + (l.credit || 0)], [0, 0]);
const vState = v => v.status === "void" ? "باطل" : v.type === "temp" ? "موقت" : "دائم";
const vSource = v => (typeof VC_SOURCE === "object" && VC_SOURCE[v.source?.kind]?.[0]) || v.source?.kind || "—";
// تفصیلی هر ردیف؛ ردیف هزینه و درآمد بی‌تفصیلی، مرکز هزینهٔ سند را به‌عنوان تفصیلی نشان می‌دهد (فقط نمایش؛ سند تغییر نمی‌کند).
function lineTafsili(v, l) {
  if (l.tafsili) { try { return fin.tafsiliName(l.tafsili) || l.tafsili; } catch { return l.tafsili; } }
  const cc = /^0[67]/.test(l.moein) && fin.costCenters.find(c => c.id === v.costCenter); return cc ? `مرکز هزینه: ${cc.name}` : "";
}
// سندهای خودکار عمل با تاریخ عمل در دفتر می‌نشینند؛ در فهرست اسناد «روز صدور» روز ثبت سند است و تاریخ عمل جدا می‌آید.
// شرح این سندها: نوع، عمل، نوبت عمل (تاریخ و بیمارستان)، بیمار و عطف سند.
const SURGERY_KIND = { "surgery-finance": "هزینه‌ها و واریزی عمل", "surgery-revenue": "درآمد عمل", "surgery-receipt": "دریافت بانکی عمل", "surgery-cheque": "چک دریافتی عمل", "stock-use": "مصرف اقلام عمل" };
let vLensCache = null;
function vLens() {
  const st = demo.state, F = fin.data, key = [F.vouchers.length, F.moves.length, F.cheques.length, st.surgeries.length].join("|");
  if (vLensCache?.key === key && vLensCache.arr === st.surgeries) return vLensCache;
  const surg = new Map(st.surgeries.map(s => [s.id, s])), cases = new Map(st.cases.map(c => [c.id, c])), moves = new Map(F.moves.map(m => [m.id, m])), byId = new Map(F.vouchers.map(v => [v.id, v])), cheques = new Map(F.cheques.map(c => [c.id, c])), chq = new Map();
  for (const s of st.surgeries) for (const ch of s.finance?.cheques || []) chq.set(`${cases.get(s.caseId)?.personId}|${ch.bank}|${ch.number}`, s);
  const surgeryOf = (v, depth = 0) => { const k = v?.source?.kind, id = v?.source?.id;
    if (k === "void" && depth < 2) return surgeryOf(byId.get(id), depth + 1);
    if (["surgery-finance", "surgery-revenue", "surgery-receipt"].includes(k)) return surg.get(id) || null;
    if (k === "surgery-cheque") { const c = cheques.get(id); return c ? chq.get(`${c.partyId}|${c.bank}|${c.no}`) || null : null; }
    if (k === "stock-use") { const m = moves.get(id); return m?.source?.kind === "or-use" ? surg.get(m.source.id) || null : null; }
    return null; };
  const info = new Map();
  vLensCache = { key, arr: st.surgeries, get(v) { let x = info.get(v.id); if (x) return x; const s = surgeryOf(v), c = s && cases.get(s.caseId);
    x = { surgery: s, day: s && v.at ? isoDay(v.at) : v.date, event: s ? s.actualDate || s.date : "",
      desc: s ? `${v.source.kind === "void" ? v.desc : SURGERY_KIND[v.source.kind] || ""} · عمل ${s.type || ""} · نوبت عمل ${jalaliText(s.date)}${s.location ? ` ${s.location}` : ""} · ${c ? person(c.personId) : ""} · عطف ${faDigits(v.refNo || "—")}` : v.desc || "" };
    info.set(v.id, x); return x; } };
  return vLensCache;
}
// شرح ردیف در گردش حساب‌ها: سند عمل با شرح کامل عمل، بقیه با شرح ردیف یا سند.
const lineDesc = j => { const x = vLens().get(j.voucher); return x.surgery ? `${j.desc ? `${j.desc} · ` : ""}${x.desc}` : j.desc || j.voucher.desc || ""; };
function voucherRows(s) {
  const L = vLens(), q = normalizeDigits(String(s.q || "")).trim(), num = /^\d+$/.test(q), key = finSearchKey(q);
  return fin.data.vouchers.filter(v => { const x = L.get(v); return inRange(x.day, s) && vtypeOk(v, s) && (!q || (num ? String(v.fixedNo) === q || String(v.refNo || "") === q : finSearchKey(`${x.desc} ${v.desc}`).includes(key))); })
    .sort((a, b) => (a.fixedNo || 0) - (b.fixedNo || 0) || String(a.at || "").localeCompare(String(b.at || ""))); // به ترتیب ثبت (مدیر، ۱۴۰۵/۰۹/۲۹)
}
function voucherExport(s) {
  const L = vLens(), list = voucherRows(s);
  finDownload("اسناد", [
    { name: "فهرست اسناد", headers: ["شمارهٔ سند", "عطف", "روز صدور", "تاریخ دفتر", "تاریخ عمل", "منبع", "وضعیت", "شرح", "جمع بدهکار", "جمع بستانکار"], rows: list.map(v => { const x = L.get(v), [dr, cr] = vSum(v); return [v.fixedNo, v.refNo || "", sheetDate(x.day), sheetDate(v.date), x.event ? sheetDate(x.event) : "", vSource(v), vState(v), x.desc, dr, cr]; }) },
    { name: "ردیف‌های اسناد", headers: ["شمارهٔ سند", "روز صدور", "ردیف", "کد حساب", "حساب", "تفصیلی", "شرح ردیف", "بدهکار", "بستانکار"], rows: list.flatMap(v => v.lines.map((l, i) => [v.fixedNo, sheetDate(L.get(v).day), i + 1, l.moein, fin.accounts.find(a => a.code === l.moein)?.name || "", lineTafsili(v, l), l.desc || "", l.debit || 0, l.credit || 0])) }]);
}
// جدول نهایی یک سند: ردیف‌ها با شمارهٔ حساب و تفصیلی، جمع، صادرکننده و ابطال.
function voucherDetail(v, statusKey) {
  const box = el("div", undefined, "vc-final"), [dr, cr] = vSum(v), x = vLens().get(v);
  box.append(el("strong", `سند ${faDigits(v.fixedNo)} · عطف ${faDigits(v.refNo || "—")} · ${vState(v)} · ${x.desc || "بدون شرح"}`));
  const t = dataTable(["ردیف", "کد حساب", "حساب", "تفصیلی", "شرح ردیف", "بدهکار", "بستانکار"], v.lines.map((l, i) => [faDigits(i + 1), faDigits(l.moein), fin.accounts.find(a => a.code === l.moein)?.name || "—", lineTafsili(v, l) || "—", l.desc || "—", l.debit ? faNumber(l.debit) : "", l.credit ? faNumber(l.credit) : ""]), "");
  const total = el("tr", undefined, "vc-total"); total.append(el("td", ""), el("td", ""), el("td", `جمع ${faDigits(v.lines.length)} ردیف`), el("td", ""), el("td", dr === cr ? "تراز" : "ناتراز"), el("td", faNumber(dr)), el("td", faNumber(cr))); t.querySelector("tbody").append(total);
  box.append(t, el("p", `صادرکننده: ${v.createdBy || "نامعلوم"} · زمان صدور: ${v.at ? timestamp(v.at) : "—"} · تاریخ دفتر: ${jalaliText(v.date)}${x.event ? ` · تاریخ عمل: ${jalaliText(x.event)}` : ""} · منبع: ${vSource(v)}`, "muted"));
  const bar = el("div", undefined, "bt-actions"); bar.append(action("کارت کامل سند", () => openVoucherCard([v]), "text-button"));
  if (v.status === "void") bar.append(el("span", `باطل شده با سند ${voucherNo(v.voidedBy)}`, "muted"));
  else if (finCanUse()) bar.append(action("ابطال سند", () => askReason({ title: `سند ${faDigits(v.fixedNo)} باطل شود؟`, body: ["manual", "receipt", "cost", "transfer"].includes(v.source?.kind) || !v.source?.kind ? "سند معکوس صادر می‌شود و چک، ودیعه یا قسط همین ثبت برمی‌گردد. سند حذف نمی‌شود." : `این سند از «${vSource(v)}» آمده؛ ابطال فقط اثر سند را در دفتر برمی‌گرداند و خود ثبت اصلی (فاکتور، انبار، عمل) تغییر نمی‌کند.`, ok: "ابطال سند" }, reason => { finUser(); withVoucherPrompt(() => fin.voidAny(v.id, reason)); rerenderFin(); if (statusKey) message(finStatus(statusKey), `سند ${faDigits(v.fixedNo)} باطل شد.`); }), "text-button"));
  box.append(bar); return box;
}
// فهرست اسناد، مشترک صفحهٔ «اسناد» و برگهٔ «مرور اسناد»: هر سند یک ردیف؛ با کلیک روی شماره جدول نهایی همان‌جا باز می‌شود.
function voucherList(root, s, statusKey) {
  const L = vLens(), list = voucherRows(s), head = ["شمارهٔ سند", "عطف", "روز صدور", "تاریخ عمل", "منبع", "شرح", "بدهکار", "بستانکار", "وضعیت"];
  const wrap = el("div", undefined, "panel list-table voucher-list"), t = el("table", undefined, "bt-table"), th = el("thead"), hr = el("tr"), tb = el("tbody");
  for (const h of head) hr.append(el("th", h)); th.append(hr); t.append(th, tb); wrap.append(t);
  for (const v of list.slice(-500)) { const x = L.get(v), [dr, cr] = vSum(v), tr = el("tr", undefined, v.status === "void" ? "task-done" : ""), no = el("td");
    tr.dataset.lq = "1"; // شمارهٔ سند دایرهٔ حرف اول نام نمی‌گیرد
    no.append(action(faDigits(v.fixedNo), () => { s.vopen = s.vopen === v.id ? null : v.id; rerenderFin(); }, "row-open"));
    tr.append(no, el("td", faDigits(v.refNo || "—")), el("td", jalaliText(x.day)), el("td", x.event ? jalaliText(x.event) : "—"), el("td", vSource(v)), el("td", x.desc || "—"), el("td", faNumber(dr)), el("td", faNumber(cr)), el("td", dr === cr ? vState(v) : `${vState(v)} · ناتراز`, dr === cr ? "" : "late")); tb.append(tr);
    if (s.vopen === v.id) { const r2 = el("tr", undefined, "voucher-lines"), td = el("td"); td.colSpan = head.length; td.append(voucherDetail(v, statusKey)); r2.append(td); tb.append(r2); } }
  if (!list.length) emptyRow(tb, "سندی با این فیلتر نیست.", head.length);
  if (list.length > 500) wrap.append(el("p", `${faDigits(500)} سند آخر از ${faDigits(list.length)} سند (به ترتیب ثبت) نمایش داده شد؛ برای بقیه بازه یا جست‌وجو را تنگ‌تر کنید یا خروجی اکسل بگیرید.`, "muted"));
  root.append(wrap);
}
function voucherFilters(s) {
  const l = el("label", "شماره، عطف یا شرح"), i = el("input"); i.type = "search"; i.value = s.q || ""; i.addEventListener("change", () => { s.q = i.value; s.vopen = null; rerenderFin(); }); l.append(i);
  return [dateRangeControl(s, rerenderFin, "روز صدور"), selectFilter("نوع سند", VTYPES, s.vtype || "all", v => { s.vtype = v; rerenderFin(); }), l, action("خروجی اکسل اسناد", () => voucherExport(s), "text-button")];
}

// ── اصلاح و ابطال (تصمیم مدیر ۱۴۰۵/۰۹/۲۴: حذف نداریم؛ هر اصلاح = سند معکوس + سند جایگزین) ──────────
const FIN_RECORDS = { receipt: () => fin.data.receipts, cost: () => fin.data.costs, transfer: () => fin.data.transfers };
const finEditing = (key, kind) => { const e = finState[key]?.edit; return e?.kind === kind ? FIN_RECORDS[kind]().find(x => x.id === e.id) || null : null; };
const finFixable = rec => !!rec.voucherId && rec.status !== "void" && fin.data.vouchers.some(v => v.id === rec.voucherId && v.status === "active");
const recState = rec => rec.status === "void" ? (rec.replacedBy ? "باطل؛ جایگزین شد" : "باطل") : rec.replaces ? "اصلاحی" : "";
// کادر علت: ابطال بدون علت ثبت نمی‌شود؛ خطای مدل همان‌جا نشان داده می‌شود.
function askReason({ title, body, ok }, run) {
  const d = el("dialog", undefined, "pc-dialog reason-dialog"), h = el("h2", title), reason = textInput("", 200), msg = el("p", "", "data-message warning");
  h.id = `rs-${Date.now()}`; d.setAttribute("aria-labelledby", h.id); reason.placeholder = "علت را بنویسید"; reason.setAttribute("aria-label", "علت"); msg.setAttribute("role", "alert"); msg.hidden = true;
  const go = () => { try { if (!reason.value.trim()) throw new Error("علت را بنویسید."); run(reason.value.trim()); d.close(); } catch (e) { msg.textContent = e.message; msg.hidden = false; } };
  reason.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); go(); } });
  const bar = el("div", undefined, "bt-actions"); bar.append(action(ok, go), action("انصراف", () => d.close(), "text-button"));
  d.append(h, el("p", body, "muted"), reason, msg, bar); d.addEventListener("close", () => d.remove());
  document.body.append(d); d.showModal(); reason.focus();
}
// دکمه‌های «اصلاح» و «ابطال» هر ردیف؛ view صفحه‌ای است که فرم اصلاح در آن باز می‌شود.
function recordActions(key, kind, rec, view = key, allowed = finCanUse()) {
  const box = el("span", undefined, "rec-actions"); if (!allowed || !finFixable(rec)) return box;
  box.append(action("اصلاح", () => { const s = finS(view, {}); s.open = "new"; s.edit = { kind, id: rec.id }; if (location.hash.slice(1) === view) rerenderFin(); else navigateToView(view); }, "text-button"),
    action("ابطال", () => askReason({ title: `سند ${voucherNo(rec.voucherId)} باطل شود؟`, body: "سند معکوس صادر می‌شود و چک، ودیعه یا قسطِ همین ثبت برمی‌گردد. ثبت حذف نمی‌شود و در فهرست با برچسب «باطل» می‌ماند.", ok: "ابطال سند" }, reason => {
      finUser(); const r = withVoucherPrompt(() => fin.voidRecord(kind, rec.id, reason)); rerenderFin(); message(finStatus(key), `ابطال شد؛ سند معکوس ${voucherNo(r.reversalId)}`); }), "text-button"));
  return box;
}
// فیلد علت اصلاح در فرم و ذخیره: ثبت تازه یا جایگزین ثبت قبلی.
function editReason(g, old) { if (!old) return null; const r = field(g, "علت اصلاح", textInput("", 200), true); r.required = true; r.placeholder = `اصلاح سند ${voucherNo(old.voucherId)}`; return r; }
const saveOrReplace = (kind, old, reason, data, save) => old ? fin.replaceRecord(kind, old.id, reason?.value.trim() || "", data) : save(data);

// ── پیام صدور سند (مورد ۱۶): پس از هر ثبتی که سند می‌سازد، شمارهٔ سند با «رویت سند» و «بستن» ─────────
function voucherPrompt(list) {
  document.querySelector(".vc-prompt")?.remove(); if (!list.length) return;
  const box = el("div", undefined, "vc-prompt panel"); box.setAttribute("role", "status");
  box.append(el("strong", list.length === 1 ? `سند ${voucherNo(list[0].id)} صادر شد.` : `${faDigits(list.length)} سند صادر شد: ${list.map(v => voucherNo(v.id)).join("، ")}`),
    action("رویت سند", () => { box.remove(); openVoucherCard(list); }), action("بستن", () => box.remove(), "text-button"));
  document.body.append(box);
}
document.addEventListener("clinic:view", () => document.querySelector(".vc-prompt")?.remove());
function withVoucherPrompt(fn) {
  const before = new Set(fin.data.vouchers.map(v => v.id)), out = fn();
  voucherPrompt(fin.data.vouchers.filter(v => !before.has(v.id))); return out;
}
// همهٔ ثبت‌هایی که با guarded انجام می‌شوند (دریافت، هزینه، تنخواه، سند دستی، فاکتور، حواله، چک، ودیعه…) خودکار پیام سند می‌گیرند.
guarded = (orig => (statusId, fn) => orig(statusId, () => withVoucherPrompt(fn)))(guarded);

// ── دریافت و پرداخت ─────────────────────────────────────────────
function renderReceipts(root) {
  const s = finS("fin-receipts", { dir: "all" });
  finPage(root, "fin-receipts", {
    filters: [dateRangeControl(s, rerenderFin, "تاریخ"), selectFilter("نوع", [["all", "همه"], ["in", "دریافت"], ["out", "پرداخت"]], s.dir, v => { s.dir = v; rerenderFin(); })], newLabel: "دریافت/پرداخت جدید",
    list: r => { const rows = [...fin.data.receipts.filter(x => inRange(x.date, s) && (s.dir === "all" || x.direction === s.dir)).map(x => ({ at: x.date, rec: x, row: [jalaliText(x.date), voucherNo(x.voucherId), x.ref || "—", x.direction === "in" ? "دریافت" : "پرداخت", partyName(x.partyId), x.payments.map(p => fin.methods[p.method]).join("، "), x.direction === "in" ? rial(x.total) : "—", x.direction === "out" ? rial(x.total) : "—", x.desc, recState(x) || "قطعی", recordActions("fin-receipts", "receipt", x)] })),
      ...(s.dir === "all" ? fin.data.transfers.filter(x => inRange(x.date, s)).map(x => ({ at: x.date, rec: x, row: [jalaliText(x.date), voucherNo(x.voucherId), "—", "انتقال بانک/صندوق", `از ${placeName(x.from)} به ${placeName(x.to)}`, "انتقال", rial(x.amount), rial(x.amount), x.desc, recState(x) || "قطعی", recordActions("fin-receipts", "transfer", x, "fin-transfers")] })) : [])].sort((a2, b2) => b2.at.localeCompare(a2.at));
      const body = finTable(r, ["تاریخ", "شمارهٔ ثابت", "شمارهٔ عطف", "نوع", "طرف حساب", "روش", "بدهکار", "بستانکار", "توضیحات", "وضعیت", "اقدام"], rows.map(x => x.row), "دریافت یا پرداختی در این بازه نیست.");
      rows.forEach((x, i) => { if (x.rec.status === "void") body.children[i]?.classList.add("task-done"); }); },
    form: () => {
      const old = finEditing("fin-receipts", "receipt"), form = el("form", undefined, "panel cc-record bt-form"), g = section(form, old ? `اصلاح سند ${voucherNo(old.voucherId)}` : "سربرگ", old ? "ثبت قبلی با سند معکوس باطل و این فرم با سند تازه جایگزین می‌شود؛ هر دو سند در دفتر می‌ماند." : "");
      const why = editReason(g, old);
      const dir = field(g, "نوع", finSel([["in", "دریافت"], ["out", "پرداخت"]], "", "انتخاب کنید")), date = field(g, "تاریخ", dateInput(todayISO)), ref = field(g, "شمارهٔ عطف", textInput("", 40)); ref.placeholder = "شمارهٔ فیش، رسید یا نامه";
      // طرف حساب می‌تواند شخص، بانک یا صندوق باشد؛ بانک و صندوق = سند انتقال وجه بین دو حساب خود کلینیک.
      const places = [...fin.boxes.map(b => [`box:${b.id}`, `صندوق · ${b.name}`]), ...fin.banks.map(b => [`bank:${b.id}`, `بانک · ${bankLabel(b)}`])];
      const pk = field(g, "طرف حساب از نوع", finSel([["party", "شخص یا طرف حساب"], ["place", "بانک یا صندوق"]], "", "انتخاب کنید")), party = partyPicker(g);
      const cp = field(g, "بانک یا صندوق طرف حساب", finSel(places, places[0]?.[0] || "")), ours = field(g, "از/به حساب کلینیک", finSel(places, places[1]?.[0] || "")), amt = field(g, "مبلغ (ریال)", finMoney()), desc = field(g, "توضیحات", textInput("", 200), true);
      const pg = section(form, "روش‌ها", "جمع ردیف‌ها مبلغ سند است."), pays = paymentsEditor({ direction: () => dir.value, dateOf:()=>readDate(date), patientId: () => party.get(), manual: true }); field(pg, "ردیف‌ها", pays, true);
      const syncKind = () => { const place = pk.value === "place", person = pk.value === "party"; for (const n of [party.type, party.select]) n.closest(".bt-field").hidden = !person; for (const n of [cp, ours, amt]) n.closest(".bt-field").hidden = !place; pg.closest("fieldset").hidden = !person; ours.closest(".bt-field").querySelector("span").textContent = dir.value === "in" ? "واریز به حساب کلینیک" : "پرداخت از حساب کلینیک"; };
      const warning = el("p", "", "data-message warning"); form.append(warning);
      const syncWarning = () => { try { const from = (dir.value === "in" ? cp : ours).value;
        warning.textContent = pk.value === "place" && from.startsWith("bank:") ? bankDebitNotice(from.slice(5),finRead(amt),readDate(date)) : "";
      } catch { warning.textContent = ""; } };
      for (const n of [cp,ours,pk,dir,amt,date]) n.addEventListener("change",syncWarning); amt.addEventListener("input",syncWarning);
      date.addEventListener("change",pays.refreshNotice);
      pk.addEventListener("change", syncKind); dir.addEventListener("change", syncKind); syncKind();
      dir.addEventListener("change", () => pays.querySelectorAll(".pay-row > select:first-child").forEach(s => s.dispatchEvent(new Event("change"))));
      if (old) { dir.value = old.direction; date.value = jalaliText(old.date); ref.value = old.ref || ""; desc.value = old.desc || ""; pk.value = "party"; pk.disabled = true;
        const pt = fin.parties.find(p => p.id === old.partyId)?.type || "patient"; party.configure(Object.keys(fin.partyTypes), pt, old.partyId); syncKind(); pays.load(old.payments); }
      actionsBar(form, submitButton(old ? "ابطال قبلی و ثبت سند اصلاحی" : "ثبت و صدور سند"));
      form.addEventListener("submit", e => { e.preventDefault(); guarded(finStatus("fin-receipts"), () => { finUser(); if (!dir.value) throw new Error("نوع (دریافت یا پرداخت) را انتخاب کنید."); if (!pk.value) throw new Error("نوع طرف حساب را انتخاب کنید.");
        if (pk.value === "place") { const t = fin.saveTransfer({ date: readDate(date), from: dir.value === "in" ? cp.value : ours.value, to: dir.value === "in" ? ours.value : cp.value, amount: Number(normalizeDigits(amt.value).replace(/\D/g, "")), desc: [ref.value.trim() && `عطف ${ref.value.trim()}`, desc.value].filter(Boolean).join(" · ") }); finDone("fin-receipts", `ثبت شد؛ سند ${voucherNo(t.voucherId)} · ${rial(t.amount)}`); return; }
        if (!party.get()) throw new Error("طرف حساب را انتخاب کنید."); const r = saveOrReplace("receipt", old, why, { direction: dir.value, date: readDate(date), partyId: party.get(), payments: pays.read(), desc: desc.value, ref: ref.value }, fin.saveReceipt); finDone("fin-receipts", `${old ? "اصلاح شد" : "ثبت شد"}؛ سند ${voucherNo(r.voucherId)} · ${rial(r.total)}`); }); });
      return form;
    },
  });
}
// ── هزینه و درآمد ──────────────────────────────────────────────
function costForm(key, { pettyBox = "" } = {}) {
  const old = finEditing(key, "cost"); if (old?.petty) pettyBox = old.payments[0]?.boxId || pettyBox;
  const form = el("form", undefined, "panel cc-record bt-form"), g = section(form, old ? `اصلاح سند ${voucherNo(old.voucherId)}` : "سربرگ", old ? "ثبت قبلی با سند معکوس باطل و این فرم با سند تازه جایگزین می‌شود." : pettyBox ? "هزینهٔ تنخواه تا تأیید حسابدار «موقت» است." : "");
  const why = editReason(g, old);
  const kind = field(g, "نوع", finSel(pettyBox ? [["cost", "هزینه"]] : [["cost", "هزینه"], ["income", "درآمد"]], pettyBox ? "cost" : "", pettyBox ? undefined : "انتخاب کنید")), date = field(g, "تاریخ", dateInput(todayISO)), ref = field(g, "شمارهٔ عطف", textInput("", 40)); ref.placeholder = "شمارهٔ فاکتور یا رسید";
  const cc = field(g, "مرکز هزینه", finSel(fin.costCenters.map(c => [c.id, `${c.name} (سی‌آر‌ام: ${c.crm})`]), pettyBox === "petty-beauty" ? "beauty" : "", "انتخاب کنید"));
  const accSel = field(g, "حساب", el("select")); const fillAcc = () => options(accSel, [{ id: "", name: "انتخاب کنید" }, ...(kind.value === "cost" ? fin.selectableExpenses() : kind.value === "income" ? fin.accounts.filter(a => a.code.startsWith("07")) : []).map(a => ({ id: a.code, name: `${faDigits(a.code)} · ${a.name}` }))], ""); kind.addEventListener("change", fillAcc); fillAcc();
  // تفصیلی هزینه/درآمد (مدیر، ۱۴۰۵/۰۹/۲۹): شخص یا طرف حساب اختیاری، با افزودن، ویرایش و حذف از دکمهٔ «+».
  const tp = partyPicker(g, "company"); tp.select.closest(".bt-field").querySelector(":scope>span").textContent = "شخص یا طرف حساب (تفصیلی، اختیاری)";
  if (old?.tafsili?.startsWith("party:")) { const pid = old.tafsili.slice(6), pt = fin.parties.find(x => x.id === pid)?.type || "patient"; tp.configure(Object.keys(fin.partyTypes), pt, pid); }
  const desc = field(g, "توضیحات", textInput("", 200), true);
  const warn = el("small", "", "data-message warning");
  const checkCenter = () => { warn.textContent = cc.value ? "" : "مرکز هزینه را انتخاب کنید؛ سند با همان مرکز انتخابی ثبت می‌شود."; };
  cc.addEventListener("change", checkCenter); checkCenter(); g.append(warn);
  const pg = section(form, "پرداخت"), pays = paymentsEditor({ direction: () => kind.value === "cost" ? "out" : "in", dateOf:()=>readDate(date), methods: pettyBox ? ["cash"] : ["cash", "pos", "card", "bank", "cheque", "credit"], fixedBox: pettyBox, manual: !pettyBox }); field(pg, "ردیف‌ها", pays, true);
  date.addEventListener("change",pays.refreshNotice); kind.addEventListener("change",pays.refreshNotice);
  if (old) { kind.value = old.kind; fillAcc(); accSel.value = old.moein; date.value = jalaliText(old.date); ref.value = old.ref || ""; cc.value = old.costCenter; desc.value = old.desc || ""; checkCenter(); pays.load(old.payments); }
  actionsBar(form, submitButton(old ? "ابطال قبلی و ثبت سند اصلاحی" : "ثبت"));
  form.addEventListener("submit", e => { e.preventDefault(); guarded(finStatus(key), () => { finUser(); if (!cc.value) throw Error("مرکز هزینه را انتخاب کنید."); const c = saveOrReplace("cost", old, why, { kind: kind.value, date: readDate(date), costCenter: cc.value, moein: accSel.value, tafsili: tp.get() ? `party:${tp.get()}` : (old?.tafsili?.startsWith("party:") ? "" : old?.tafsili || ""), payments: pays.read(), desc: desc.value, ref: ref.value }, fin.saveCost); finDone(key, `${old ? "اصلاح شد" : "ثبت شد"}؛ سند ${voucherNo(c.voucherId)}${c.petty ? " · منتظر تأیید حسابدار" : ""}`); }); });
  return form;
}
function renderCosts(root) {
  const s = finS("fin-costs", { kind: "all", cc: "all" });
  finPage(root, "fin-costs", {
    filters: [dateRangeControl(s, rerenderFin, "تاریخ"), selectFilter("نوع", [["all", "همه"], ["cost", "هزینه"], ["income", "درآمد"]], s.kind, v => { s.kind = v; rerenderFin(); }), selectFilter("مرکز هزینه", [["all", "همه"], ...fin.costCenters.map(c => [c.id, c.name])], s.cc, v => { s.cc = v; rerenderFin(); })], newLabel: "هزینه/درآمد جدید",
    list: r => { const list = fin.data.costs.filter(x => inRange(x.date, s) && (s.kind === "all" || x.kind === s.kind) && (s.cc === "all" || x.costCenter === s.cc)).slice().reverse();
      const body = finTable(r, ["تاریخ", "شمارهٔ ثابت", "شمارهٔ عطف", "نوع", "مرکز هزینه", "حساب", "بدهکار", "بستانکار", "وضعیت", "توضیحات", "اقدام"], list.map(x => [jalaliText(x.date), voucherNo(x.voucherId), x.ref || "—", x.kind === "cost" ? "هزینه" : "درآمد", fin.costCenters.find(c => c.id === x.costCenter)?.name, accountText(x.moein), x.kind === "cost" ? rial(x.total) : "—", x.kind === "income" ? rial(x.total) : "—", recState(x) || (x.petty ? ({ pending: "منتظر تأیید", approved: "تأییدشده", returned: "برگشتی" })[x.approval.status] : "قطعی"), x.desc, recordActions("fin-costs", "cost", x, x.petty ? "fin-pettycash" : "fin-costs")]), "ثبتی در این بازه نیست.");
      list.forEach((x, i) => { if (x.status === "void") body.children[i]?.classList.add("task-done"); }); },
    form: () => costForm("fin-costs"),
  });
}
// ── تنخواه: ثبت دارنده + میز تأیید حسابدار ──────────────────────
function renderPetty(root) {
  const s = finS("fin-pettycash", {}), holderBox = fin.boxes.find(b => b.holder === internal.me)?.id;
  if (s.open === "new") { root.append(action("بازگشت", () => { s.open = null; s.edit = null; rerenderFin(); }, "text-button cc-back"), costForm("fin-pettycash", { pettyBox: holderBox || "petty-clinic" })); return; }
  const cards = el("div", undefined, "demo-metrics");
  for (const b of fin.boxes.filter(b => b.kind === "petty")) { const a = el("article", undefined, "panel demo-metric"); a.append(el("span", b.name), el("strong", rial(fin.balance("010102", `box:${b.id}`))), el("small", `دارنده: ${staffName(b.holder)}`, "muted")); cards.append(a); }
  root.append(cards);
  if (holderBox || finCanUse()) root.append(action("ثبت هزینهٔ تنخواه", () => { s.open = "new"; s.edit = null; rerenderFin(); }));
  const pending = fin.data.costs.filter(c => c.petty);
  const body = finTable(root, ["تاریخ", "تنخواه", "حساب", "مبلغ", "توضیح", "وضعیت", "اقدام حسابدار"], [], "ثبت تنخواهی نیست.");
  body.replaceChildren();
  for (const c of pending.slice().reverse()) {
    const tr = el("tr"), act = el("td"), note = textInput("", 200); note.placeholder = "توضیح برگشت"; note.setAttribute("aria-label", "توضیح برگشت");
    // دارندهٔ تنخواه ثبت منتظر تأیید خودش را اصلاح یا ابطال می‌کند؛ حسابدار هر ثبت فعال را.
    act.append(recordActions("fin-pettycash", "cost", c, "fin-pettycash", finCanUse() || (c.approval.status === "pending" && c.by === staffName(internal.me))));
    if (c.status !== "void" && c.approval.status === "pending" && finCanUse()) act.append(action("تأیید", () => guarded(finStatus("fin-pettycash"), () => { finUser(); fin.reviewPetty(c.id, true); rerenderFin(); message(finStatus("fin-pettycash"), "تأیید شد؛ سند قطعی شد."); })), note, action("برگشت", () => guarded(finStatus("fin-pettycash"), () => { finUser(); fin.reviewPetty(c.id, false, note.value); rerenderFin(); message(finStatus("fin-pettycash"), "برگشت خورد؛ سند ابطال شد."); }), "text-button"));
    for (const v of [jalaliText(c.date), fin.boxes.find(b => b.id === c.payments[0].boxId)?.name, accountText(c.moein), rial(c.total), c.desc || "—"]) tr.append(el("td", v));
    const st = el("td"); st.append(el("span", c.status === "void" ? `${recState(c)}: ${c.voidReason}` : ({ pending: "منتظر تأیید", approved: "تأییدشده", returned: `برگشتی: ${c.approval.note}` })[c.approval.status], `tag ${c.status === "void" ? "neutral" : ({ pending: "cc-tag-due", approved: "success", returned: "neutral" })[c.approval.status]}`)); tr.append(st, act); if (c.status === "void") tr.classList.add("task-done"); body.append(tr);
  }
  if (!pending.length) emptyRow(body, "ثبت تنخواهی نیست.", 7);
}
// ── انتقال وجه ────────────────────────────────────────────────
function renderTransfers(root) {
  const s = finS("fin-transfers", {}), places = [...fin.boxes.map(b => [`box:${b.id}`, b.name]), ...fin.banks.map(b => [`bank:${b.id}`, bankLabel(b)])];
  finPage(root, "fin-transfers", {
    filters: [dateRangeControl(s, rerenderFin, "تاریخ")], newLabel: "انتقال جدید",
    list: r => { const list = fin.data.transfers.filter(x => inRange(x.date, s)).slice().reverse(), body = finTable(r, ["شمارهٔ سند", "تاریخ", "از", "به", "مبلغ", "پیگیری", "وضعیت", "اقدام"], list.map(x => [voucherNo(x.voucherId), jalaliText(x.date), placeName(x.from), placeName(x.to), rial(x.amount), x.tracking || "—", recState(x) || "قطعی", recordActions("fin-transfers", "transfer", x)]), "انتقالی در این بازه نیست.");
      list.forEach((x, i) => { if (x.status === "void") body.children[i]?.classList.add("task-done"); }); },
    form: () => { const old = finEditing("fin-transfers", "transfer"), form = el("form", undefined, "panel cc-record bt-form"), g = section(form, old ? `اصلاح سند ${voucherNo(old.voucherId)}` : "انتقال/واریز وجه"), why = editReason(g, old); const date = field(g, "تاریخ", dateInput(old?.date || todayISO)), from = field(g, "از", finSel(places, old?.from || "box:box-cash")), to = field(g, "به", finSel(places, old?.to || "box:petty-clinic")), amount = field(g, "مبلغ (ریال)", finMoney(old?.amount ?? "")), tr = field(g, "شمارهٔ پیگیری", textInput(old?.tracking || "", 40)), desc = field(g, "توضیحات", textInput(old?.desc || "", 200), true); actionsBar(form, submitButton(old ? "ابطال قبلی و ثبت سند اصلاحی" : "ثبت")); form.addEventListener("submit", e => { e.preventDefault(); guarded(finStatus("fin-transfers"), () => { finUser(); const t = saveOrReplace("transfer", old, why, { date: readDate(date), from: from.value, to: to.value, amount: finRead(amount), tracking: tr.value, desc: desc.value }, fin.saveTransfer); finDone("fin-transfers", `${old ? "اصلاح شد" : "ثبت شد"}؛ سند ${voucherNo(t.voucherId)}`); }); }); return form; },
  });
}
// ── چک‌ها: فهرست، هشدار سررسید، عملیات، دسته‌چک ───────────────────
function renderCheques(root) {
  const s = finS("fin-cheques", { dir: "all", status: "open" });
  const over = fin.overdueCheques(), due = fin.dueCheques(), today = due.filter(c => c.dueDate === todayISO);
  if (over.length) root.append(el("p", `${faDigits(over.length)} چک سررسیدگذشته (معوق) است و هنوز وصول، پاس یا برگشت آن ثبت نشده: ${rial(over.reduce((n, c) => n + c.amount, 0))}.`, "panel data-message warning"));
  if (due.length) root.append(el("p", `${today.length ? `${faDigits(today.length)} چک سررسید امروز · ` : ""}${faDigits(due.length - today.length)} چک تا ${faDigits(fin.settings.chequeAlertDays)} روز آینده.`, "panel data-message"));
  if (s.open === "book") { const form = el("form", undefined, "panel cc-record bt-form"), g = section(form, "دسته‌چک جدید"); const bank = field(g, "بانک", finSel(fin.banks.filter(b => b.hasCheque).map(b => [b.id, bankLabel(b)]), "bank-a")), a = field(g, "شمارهٔ شروع", textInput("", 12)), b = field(g, "شمارهٔ پایان", textInput("", 12)); actionsBar(form, submitButton("تعریف"), action("انصراف", () => { s.open = null; rerenderFin(); }, "text-button")); form.addEventListener("submit", e => { e.preventDefault(); guarded(finStatus("fin-cheques"), () => { fin.addChequebook({ bankId: bank.value, startNo: normalizeDigits(a.value), endNo: normalizeDigits(b.value) }); finDone("fin-cheques", "دسته‌چک تعریف شد."); }); }); root.append(form); return; }
  if (s.report) { renderChequeReport(root, s); return; }
  const bar = el("div", undefined, "panel list-filters");
  bar.append(action("گزارش چک", () => { s.report = true; rerenderFin(); }, "text-button"), selectFilter("جهت", [["all", "همه"], ["in", "دریافتی"], ["out", "پرداختی"]], s.dir, v => { s.dir = v; rerenderFin(); }), selectFilter("وضعیت", [["open", "باز (نزد صندوق، در جریان، پرداختی)"], ["all", "همه"], ...Object.entries(fin.chequeStatus).map(([k, v]) => [k, v])], s.status, v => { s.status = v; rerenderFin(); }), action("دسته‌چک جدید", () => { s.open = "book"; rerenderFin(); }, "text-button"));
  root.append(bar);
  const list = fin.data.cheques.filter(c => (s.dir === "all" || c.direction === s.dir) && (s.status === "all" ? c.status !== "blank" : s.status === "open" ? ["received", "collecting", "issued"].includes(c.status) : c.status === s.status));
  const body = finTable(root, ["شمارهٔ چک", "جهت", "بانک", "طرف حساب", "مبلغ", "سررسید", "وضعیت", "عملیات"], [], "چکی با این فیلتر نیست."); body.replaceChildren();
  for (const c of list) {
    const tr = el("tr"); for (const v of [faDigits(c.no), c.direction === "in" ? "دریافتی" : "پرداختی", c.bank, c.partyId ? partyName(c.partyId) : "—", rial(c.amount), c.dueDate ? jalaliText(c.dueDate) : "—", fin.chequeStatus[c.status]]) tr.append(el("td", v));
    const td = el("td"), next = fin.transitions[c.direction][c.status] || [];
    if (next.length) { const to = finSel(next.map(k => [k, fin.chequeStatus[k]]), next[0]), bank = finSel(fin.banks.map(b => [b.id, bankLabel(b)]), c.bankId || "bank-a"), pt = finSel(activeParties().map(p => [p.id, p.name]), "", "خرج به"), fee = finMoney(), day = dateInput(todayISO); pt.dataset.searchable = "1"; fee.placeholder = "کارمزد برگشت"; for (const [n, l] of [[to, "تغییر وضعیت به"], [bank, "بانک"], [pt, "خرج به طرف حساب"], [fee, "کارمزد برگشت"], [day, "تاریخ"]]) n.setAttribute("aria-label", l); td.append(to, day, bank, withPartyPlus(pt, () => activeParties().map(p => [p.id, p.name]), "خرج به"), fee, action("ثبت", () => guarded(finStatus("fin-cheques"), () => { finUser(); fin.chequeAction(c.id, to.value, { bankId: bank.value, partyId: pt.value, fee: finRead(fee), date: readDate(day) || todayISO }); rerenderFin(); message(finStatus("fin-cheques"), `چک ${faDigits(c.no)}: ${fin.chequeStatus[to.value]}`); }), "text-button")); }
    tr.append(td); body.append(tr);
  }
  if (!list.length) emptyRow(body, "چکی با این فیلتر نیست.", 8);
  const blank = fin.data.cheques.filter(c => c.status === "blank"); root.append(el("p", `برگ‌های خام دسته‌چک: ${faDigits(blank.length)}`, "muted"));
}
// ── اقساط ─────────────────────────────────────────────────────
function renderInstallments(root) {
  const s = finS("fin-installments", { status: "open" });
  const bar = el("div", undefined, "panel list-filters"); bar.append(selectFilter("وضعیت", [["open", "باز"], ["paid", "تسویه‌شده"], ["all", "همه"]], s.status, v => { s.status = v; rerenderFin(); })); root.append(bar);
  const list = fin.data.installments.filter(i => s.status === "all" || (s.status === "paid" ? i.status === "paid" : i.status !== "paid")).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const body = finTable(root, ["طرف حساب", "سررسید", "مبلغ", "پرداخت‌شده", "مانده", "منبع", "پرداخت قسط"], [], ""); body.replaceChildren();
  for (const i of list) { const tr = el("tr"); for (const v of [partyName(i.partyId), jalaliText(i.dueDate), rial(i.amount), rial(i.paid), rial(i.amount - i.paid), ({ bill: "صورتحساب پذیرش", factor: "فاکتور", manual: "دستی" })[i.source.kind] || i.source.kind]) tr.append(el("td", v)); const td = el("td"); if (i.status !== "paid") { const box = finSel(fin.boxes.map(b => [b.id, b.name]), "box-cash"), day = dateInput(todayISO); box.setAttribute("aria-label", "صندوق"); day.setAttribute("aria-label", "تاریخ دریافت"); td.append(box, day, action("دریافت نقدی قسط", () => guarded(finStatus("fin-installments"), () => { finUser(); fin.saveReceipt({ direction: "in", date: readDate(day) || todayISO, partyId: i.partyId, installmentId: i.id, payments: [{ method: "cash", boxId: box.value, amount: i.amount - i.paid }], desc: "پرداخت قسط" }); rerenderFin(); message(finStatus("fin-installments"), "قسط دریافت شد."); }), "text-button")); } if (i.dueDate < todayISO && i.status !== "paid") tr.classList.add("unread"); tr.append(td); body.append(tr); }
  if (!list.length) emptyRow(body, "قسطی با این فیلتر نیست.", 7);
}
// ── ودیعه‌ها (همه) ─────────────────────────────────────────────
function depositForm(key, patientId = "") {
  const form = el("form", undefined, "panel cc-record bt-form"), g = section(form, "ودیعه / بیعانه", "پیش‌دریافت از بیمار؛ بعداً به صورتحساب تخصیص یا عودت داده می‌شود.");
  const who = field(g, "بیمار", finSel(demo.people.map(p => [p.id, p.name]), patientId, "انتخاب کنید")), date = field(g, "تاریخ", dateInput(todayISO)), desc = field(g, "توضیح", textInput("", 200), true);
  const pays = paymentsEditor({ direction: "in", methods: ["cash", "pos", "card", "online", "cheque"] }); field(section(form, "روش دریافت"), "ردیف‌ها", pays, true);
  actionsBar(form, submitButton("ثبت ودیعه"));
  form.addEventListener("submit", e => { e.preventDefault(); guarded(finStatus(key), () => { finUser(); if (!who.value) throw new Error("بیمار را انتخاب کنید."); const dep = fin.saveDeposit({ date: readDate(date), patientId: who.value, payments: pays.read(), desc: desc.value }); finDone(key, `ودیعهٔ ${rial(dep.amount)} ثبت شد؛ سند ${voucherNo(dep.voucherId)}`); }); });
  return form;
}
function depositRows(list, key) {
  return list.map(dep => { const td = el("div", undefined, "checklist-add"), amt = finMoney(); amt.placeholder = "مبلغ عودت"; amt.setAttribute("aria-label", "مبلغ عودت");
    if (fin.depositFree(dep) > 0) td.append(amt, action("درخواست عودت", () => guarded(finStatus(key), () => { fin.requestRefund(dep.id, finRead(amt)); rerenderFin(); message(finStatus(key), "درخواست عودت ثبت شد."); }), "text-button"));
    for (const r of dep.refunds.filter(r => r.status === "pending")) if (finCanUse()) { const day = dateInput(todayISO); day.setAttribute("aria-label", "تاریخ عودت"); td.append(el("span", `عودت ${rial(r.amount)}:`, "muted"), day, action("تأیید و پرداخت نقدی", () => guarded(finStatus(key), () => { finUser(); fin.decideRefund(dep.id, r.id, true, { method: "cash", boxId: "box-cash" }, readDate(day) || todayISO); rerenderFin(); }), "text-button"), action("رد", () => guarded(finStatus(key), () => { fin.decideRefund(dep.id, r.id, false); rerenderFin(); }), "text-button")); }
    const refunded = dep.refunds.filter(r => r.status === "paid").reduce((s, r) => s + r.amount, 0), asked = dep.refunds.filter(r => r.status === "pending").reduce((s, r) => s + r.amount, 0);
    return [jalaliText(dep.date), fin.party(dep.patientId).name, rial(dep.amount), rial(fin.depositFree(dep)), rial(dep.used), rial(asked), rial(refunded), td]; });
}
function renderDeposits(root) {
  finS("fin-deposits", {});
  finPage(root, "fin-deposits", { newLabel: "ودیعهٔ جدید", form: () => depositForm("fin-deposits"),
    list: r => finTable(r, ["تاریخ", "بیمار", "مبلغ", "آزاد", "تخصیص‌داده‌شده", "عودت درخواستی", "عودت‌شده", "اقدام"], depositRows(fin.data.deposits.slice().reverse(), "fin-deposits"), "ودیعه‌ای ثبت نشده است.") });
}
// ── اسناد و دفتر روزنامه ────────────────────────────────────────
function renderVouchers(root) {
  const s = finS("fin-vouchers", { q: "" });
  finPage(root, "fin-vouchers", {
    filters: voucherFilters(s), newLabel: "سند دستی (حسابدار)",
    list: r => { voucherList(r, s, "fin-vouchers");
      const crm = (fin.crmSanads || []).filter(v => inRange(v.date, s) && (!s.q || `${v.fixed} ${v.ref} ${v.desc}`.includes(normalizeDigits(s.q))));
      if (fin.crmSanads?.length) { const box = el("details", undefined, "auto-fields crm-sanads"); box.append(el("summary", `اسناد CRM در این بازه (${faDigits(crm.length)}) · فقط مشاهده و تطبیق؛ دوباره در دفتر ثبت نمی‌شوند`)); r.append(box); box.addEventListener("toggle", () => { if (box.open && !box.dataset.ready) { box.dataset.ready = "1"; box.append(dataTable(["ثابت", "عطف", "تاریخ", "ماهیت", "مرکز هزینه", "بدهکار", "بستانکار", "شرح"], crm.slice(0, 400).map(v => [faDigits(v.fixed || ""), faDigits(v.ref || ""), jalaliText(v.date), v.kind, v.center, rial(v.debit), rial(v.credit), v.desc]), "سندی نیست.")); } }); } },
    form: () => { const form = el("form", undefined, "panel cc-record bt-form"), g = section(form, "سند دستی", "فقط برای حسابدار؛ فرم‌های دیگر سند را خودکار می‌سازند."); const date = field(g, "تاریخ", dateInput(todayISO)), type = field(g, "نوع سند", finSel([["final", "دائم"], ["temp", "موقت"]], "final")), cc = field(g, "مرکز هزینه", finSel(fin.costCenters.map(c => [c.id, c.name]), "", "بدون مرکز")), desc = field(g, "شرح کلی", textInput("", 200), true);
      const rows = el("div", undefined, "minutes-rows"); field(section(form, "ردیف‌ها", "جمع بدهکار باید با جمع بستانکار برابر باشد."), "ردیف‌ها", rows, true);
      const add = () => { const r = el("div", undefined, "checklist-add minutes-row"), acc = finSel(fin.accounts.filter(a => a.code !== fin.accounts.find(x => x.name === "حقوق و دستمزد").code).map(a => [a.code, `${faDigits(a.code)} ${a.name}`]), "010101"), dr = finMoney(), cr = finMoney(), ds = textInput("", 120); dr.placeholder = "بدهکار"; cr.placeholder = "بستانکار"; ds.placeholder = "شرح ردیف"; for (const [n, l] of [[acc, "حساب معین"], [dr, "بدهکار"], [cr, "بستانکار"], [ds, "شرح ردیف"]]) n.setAttribute("aria-label", l); const taf = el("select"), tafBox = el("span", undefined, "manual-tafsili"); taf.setAttribute("aria-label", "تفصیلی");
        // تفصیلی همان حساب: صندوق، بانک، صرافی، بیمار یا طرف حساب (بیمار با جست‌وجو)
        const fillTaf = () => { const m = acc.value, kind = { "010101": "box", "010102": "petty", "010201": "bank", "010103": "exchange", "010303": "patient", "040102": "patient" }[m] || (/^0103|^040104/.test(m) ? "party" : "");
          tafBox.replaceChildren(); if (!kind) return;
          if (kind === "patient") { tafBox.append(searchableFinPicker(taf, () => demo.people.map(p => [`party:${p.id}`, p.name]), "بیمار").box); return; }
          const list = kind === "box" ? fin.boxes.filter(b => b.kind !== "petty").map(b => [`box:${b.id}`, b.name]) : kind === "petty" ? fin.boxes.filter(b => b.kind === "petty").map(b => [`box:${b.id}`, b.name]) : kind === "bank" ? fin.banks.filter(b => b.active !== false).map(b => [`bank:${b.id}`, bankLabel(b)]) : kind === "exchange" ? fin.exchanges.map(e => [`exchange:${e.id}`, e.name]) : fin.parties.filter(p => p.type !== "patient").map(p => [`party:${p.id}`, `${p.name} (${fin.partyTypes[p.type]?.[0] || ""})`]);
          options(taf, [{ id: "", name: "تفصیلی را انتخاب کنید" }, ...list.map(([id, name]) => ({ id, name }))], ""); tafBox.append(taf); };
        acc.addEventListener("change", fillTaf); fillTaf();
        r.read = () => ({ moein: acc.value, tafsili: tafBox.childElementCount ? taf.value : "", debit: finRead(dr), credit: finRead(cr), desc: ds.value }); r.append(acc, tafBox, dr, cr, ds, action("حذف", () => r.remove(), "text-button")); rows.append(r); };
      add(); add(); rows.after(action("+ ردیف", add, "text-button")); actionsBar(form, submitButton("ثبت سند"));
      form.addEventListener("submit", e => { e.preventDefault(); guarded(finStatus("fin-vouchers"), () => { finUser(); const v = fin.manualVoucher({ date: readDate(date), type: type.value, costCenter: cc.value, desc: desc.value, lines: Array.from(rows.children).map(r => r.read()) }); finDone("fin-vouchers", `سند ${voucherNo(v.id)} ثبت شد.`); }); }); return form; },
  });
}
// ── فاکتورها ──────────────────────────────────────────────────
function fixedAssetForm(root, s) {
  const form = el("form", undefined, "panel bt-form"), g = section(form,"ثبت خرید دارایی ثابت","ثبت در حساب دارایی ثابت انجام می‌شود و موجودی انبار مصرفی را تغییر نمی‌دهد.");
  const supplier = partyPicker(g,"company"); supplier.configure(["company","person"],"company");
  const asset = field(g,"نام دارایی",textInput("",120)), number = field(g,"شماره فاکتور خرید",textInput("",40)), date = field(g,"تاریخ خرید",dateInput(todayISO)), price = field(g,"بهای دارایی (ریال)",finMoney());
  const payments = paymentsEditor({direction:"out",dateOf:()=>readDate(date),factor:true,methods:["bank","cash","existingCheque","cheque"]});
  field(section(form,"تسویه (اختیاری)"),"روش‌ها",payments,true); actionsBar(form,submitButton("ثبت دارایی و صدور کد اموال"));
  form.addEventListener("submit", e => { e.preventDefault(); guarded("inv-factors-status", () => {
    finUser(); const a = fin.saveFixedAsset({name:asset.value,invoiceNo:number.value,date:readDate(date),amount:finRead(price),partyId:supplier.get(),payments:payments.read()});
    storeSoon(); s.fixed = false; rerenderFin(); message("inv-factors-status",`ثبت شد · کد اموال ${a.code} · سند ${voucherNo(a.voucherId)}`);
  }); });
  root.append(action("بازگشت",()=>{s.fixed=false;rerenderFin();},"text-button"),form);
}
function customServiceForm(root) {
  if (!finCanUse()) return;
  const form=el("form",undefined,"panel bt-form"), g=section(form,"تعریف خدمت جدید");
  const name=field(g,"نام خدمت",textInput("",100)), sectionId=field(g,"بخش",finSel(fin.sections.map(x=>[x.id,x.name]),"s-beauty"));
  const price=field(g,"تعرفه به ریال",finMoney()), warehouse=field(g,"انبار مصرفی",finSel(fin.warehouses.map(x=>[x.id,x.name]),"wh-beauty"));
  const doctor=field(g,"پزشک",finSel(fin.parties.filter(x=>x.type==="doctor").map(x=>[x.id,x.name]),"","بدون پزشک"));
  const product=field(g,"کالا",el("select")), pack=field(g,"پکیج",el("select"));
  const fill=()=>{ const items=fin.productsAt(warehouse.value); options(product,[{id:"",name:"بدون کالا"},...items.map(x=>({id:x.id,name:x.name}))],product.value);
    const ids=new Set(items.map(x=>x.id)); options(pack,[{id:"",name:"بدون پکیج"},...fin.packages.filter(p=>p.items.every(x=>ids.has(x.productId))).map(x=>({id:x.id,name:x.name}))],pack.value);
  }; fill();warehouse.addEventListener("change",fill);
  actionsBar(form,submitButton("ثبت خدمت و ساخت کد")); form.addEventListener("submit",e=>{e.preventDefault();guarded("fin-setup-status",()=>{
    const row=fin.saveService({name:name.value,sectionId:sectionId.value,price:finRead(price),warehouseId:warehouse.value,doctorId:doctor.value,productId:product.value,packageId:pack.value});
    storeSoon();rerenderFin();message("fin-setup-status",`خدمت ثبت شد · ${row.code}`);
  });});root.append(form);
}
function renderFactors(root) {
  const s = finS("inv-factors", { type: "all" });
  if (s.fixed) { fixedAssetForm(root,s); return; }
  if (s.open !== "new") {
    root.append(action("ثبت خرید دارایی ثابت",()=>{s.fixed=true;rerenderFin();},"text-button"));
    const assets=el("details",undefined,"bt-section"); assets.append(el("summary","دفتر دارایی‌های ثابت"));
    finTable(assets,["کد اموال","دارایی","تاریخ","شماره فاکتور","فروشنده","مبلغ","سند"],fin.data.fixedAssets.filter(x=>inRange(x.date,s)).map(x=>[x.code,x.name,jalaliText(x.date),x.invoiceNo,partyName(x.partyId),rial(x.amount),voucherNo(x.voucherId)]),"دارایی ثبت نشده."); root.append(assets);
  }
  finPage(root, "inv-factors", {
    filters: [dateRangeControl(s, rerenderFin, "تاریخ"), selectFilter("نوع", [["all", "همه"], ...Object.entries(fin.factorTypes)], s.type, v => { s.type = v; rerenderFin(); })], newLabel: "فاکتور جدید",
    list: r => finTable(r, ["شماره", "نوع", "تاریخ", "طرف حساب", "اقلام", "جمع", "مالیات", "مانده", "سند", "منبع"], fin.data.factors.filter(f => inRange(f.date, s) && (s.type === "all" || f.type === s.type)).slice().reverse().map(f => [faDigits(f.no), fin.factorTypes[f.type], jalaliText(f.date), partyName(f.partyId), f.lines.map(l => `${l.product.name}×${faDigits(l.qty)}`).join("، "), rial(f.total), rial(f.tax), rial(f.remaining), voucherNo(f.voucherId), f.source?.kind === "support-purchase" ? "پشتیبانی" : f.source?.kind === "crm" ? `CRM ${faDigits(f.crmNo || "")}` : "—"]), "فاکتوری در این بازه نیست."),
    form: () => { const form = el("form", undefined, "panel cc-record bt-form"), g = section(form, "سربرگ"); const type = field(g, "نوع", finSel(Object.entries(fin.factorTypes), s.type && s.type !== "all" ? s.type : "purchase")), date = field(g, "تاریخ", dateInput(todayISO)), party = partyPicker(g, "patient"), cc = field(g, "مرکز هزینه", finSel(fin.costCenters.map(c => [c.id, c.name]), "clinic")), disc = field(g, "تخفیف فاکتور (ریال)", finMoney("0")), desc = field(g, "توضیحات", textInput("", 200), true);
      const buying = () => ["purchase", "purchaseReturn"].includes(type.value);
      const outgoing = () => ["purchase", "saleReturn"].includes(type.value);
      const rows = el("div", undefined, "minutes-rows"); field(section(form, "ردیف‌های کالا", "ابتدا انبار را انتخاب کنید. خرید و برگشت از خرید بدون مالیات ثبت می‌شوند."), "ردیف‌ها", rows, true);
      const catalogAdd = el("details", undefined, "bt-section"), ag = el("div", undefined, "bt-grid");
      catalogAdd.append(el("summary", "تعریف کالا یا فروشنده"), ag);
      const newProduct = productFields(ag, "انبار کالای جدید");
      const pn = field(ag, "نام فروشنده", textInput("",100)), pt = field(ag, "نوع فروشنده", finSel([["company","شرکت"],["person","شخص"]], "company"));
      const add = (selected = "", warehouse = "wh-central") => {
        const r = el("div", undefined, "checklist-add minutes-row"), p = el("select"), w = finSel(fin.warehouses.map(x => [x.id,x.name]), warehouse), q = textInput("1", 6), price = finMoney(), d2 = finMoney(), info = el("small", "", "muted");
        q.className = "qty-input"; q.inputMode = "decimal"; price.placeholder = "قیمت واحد"; d2.placeholder = "تخفیف ردیف";
        for (const [node, label] of [[p,"کالا"],[w,"انبار"],[q,"تعداد"],[price,"قیمت واحد (ریال)"],[d2,"تخفیف ردیف"]]) node.setAttribute("aria-label",label);
        const picker = searchableFinPicker(p, () => fin.productsAt(w.value).filter(x => !buying() || x.id !== "p-spartina-25").map(x => [x.id, `${x.name} (${x.unit})`]), "کالا", selected);
        const hint = () => {
          const item = fin.products.find(x => x.id === p.value), previous = buying() && item ? fin.lastPurchasePrice(item.id) : null;
          info.textContent = item ? `${item.code || item.id} · واحد: ${item.unit}${previous != null ? " · خرید قبلی: " + rial(previous) : ""}` : "";
        };
        r.refresh = () => { picker.reset(p.value); hint(); };
        w.addEventListener("change", () => { picker.reset(""); hint(); }); p.addEventListener("change", hint); hint();
        // فاکتور خرید (مدیر، ۱۴۰۵/۰۹/۲۹): هر ردیف فقط کالا، تعداد و قیمت واحد؛ تخفیف ردیف پنهان و صفر است.
        r.read = () => ({ productId: p.value, warehouseId: w.value, qty: finQuantity(q.value), ...(price.value.trim() ? { price: finRead(price) } : buying() && p.value ? { price: fail2("قیمت واحد هر کالا را بنویسید.") } : {}), discount: buying() ? 0 : finRead(d2) });
        r.syncBuying = () => { d2.hidden = buying(); if (buying()) d2.value = ""; };
        r.append(w, picker.box, q, price, d2, info, action("حذف", () => r.remove(), "text-button")); rows.append(r); r.syncBuying();
      };
      add(); rows.after(action("+ ردیف کالا", () => add(), "text-button"), catalogAdd);
      ag.append(action("تعریف و افزودن کالا", () => guarded(finStatus("inv-factors"), () => { const p = fin.saveProduct(newProduct.read()); const data = rows.firstElementChild?.read(); if (rows.children.length === 1 && !data?.productId) rows.firstElementChild.remove(); add(p.id, p.warehouseId); newProduct.clear(); storeSoon(); }), "text-button"),
        action("ثبت طرف حساب خرید", () => guarded(finStatus("inv-factors"), () => { const p = fin.saveParty({ name: pn.value, type: pt.value }); if (buying()) party.configure(["company","person"],p.type,p.id); pn.value = ""; storeSoon(); }), "text-button"));
      const payRoot = section(form, "تسویهٔ فوری (اختیاری)", "اعتباری یعنی مبلغ هنوز پرداخت نشده و مانده به حساب فروشنده یا مشتری می‌رود. برای ثبت اعتباری، مبلغ پرداخت را خالی بگذارید.");
      let pays;
      const syncType = () => {
        const allowed = buying() ? ["company","person"] : Object.keys(fin.partyTypes);
        party.configure(allowed, buying() ? "company" : "patient");
        catalogAdd.hidden = !buying();
        payRoot.replaceChildren();
        pays = paymentsEditor({ direction: () => outgoing() ? "out" : "in", dateOf:()=>readDate(date), factor: true, methods: ["bank","cash","pos","card", ...(outgoing() ? ["existingCheque"] : []), "cheque"] });
        field(payRoot, "ردیف‌ها", pays, true);
        for (const row of rows.children) { row.refresh(); row.syncBuying(); }
        disc.closest(".bt-field").hidden = buying(); if (buying()) disc.value = "0";
      };
      type.addEventListener("change", syncType); date.addEventListener("change",()=>pays.refreshNotice()); syncType();
      actionsBar(form, submitButton("ثبت فاکتور"));
      form.addEventListener("submit", e => { e.preventDefault(); guarded(finStatus("inv-factors"), () => { finUser(); if (!party.get()) throw new Error("طرف حساب را انتخاب کنید."); const f = fin.saveFactor({ type: type.value, date: readDate(date), partyId: party.get(), costCenter: cc.value, discount: buying() ? 0 : finRead(disc), desc: desc.value, lines: Array.from(rows.children).map(r => r.read()), payments: pays.read() }); finDone("inv-factors", `${fin.factorTypes[f.type]} ${faDigits(f.no)} ثبت شد · ${rial(f.total)}`); }); }); return form; },
  });
}
// ── حواله، انبارگردانی، کالا ─────────────────────────────────────
function renderWhTransfers(root) {
  const s = finS("inv-transfers", {});
  finPage(root, "inv-transfers", {
    filters: [dateRangeControl(s, rerenderFin, "تاریخ")], newLabel: "حوالهٔ جدید",
    list: r => finTable(r, ["شماره", "تاریخ", "از", "به", "اقلام", "توضیح"], fin.data.whTransfers.filter(t => inRange(t.date, s)).slice().reverse().map(t => [faDigits(t.no), jalaliText(t.date), fin.warehouses.find(w => w.id === fin.warehouseKey(t.from))?.name, fin.warehouses.find(w => w.id === fin.warehouseKey(t.to))?.name, t.lines.map(l => `${fin.products.find(p => p.id === l.productId).name}×${faDigits(l.qty)}`).join("، "), t.desc || "—"]), "حواله‌ای نیست."),
    form: () => { const form = el("form", undefined, "panel cc-record bt-form"), g = section(form, "حوالهٔ انبار به انبار"); const date = field(g, "تاریخ", dateInput(todayISO)), from = field(g, "از انبار", finSel(fin.warehouses.map(w => [w.id, w.name]), "wh-central")), to = field(g, "به انبار", finSel(fin.warehouses.map(w => [w.id, w.name]), "wh-clinic")), desc = field(g, "توضیح", textInput("", 200), true);
      const rows = el("div", undefined, "minutes-rows"); field(section(form, "اقلام", "کالای سریال‌دار (مثل لیگاشور) به تعداد، سریال لازم دارد؛ با کاما جدا کنید."), "اقلام", rows, true);
      const add = () => { const r = el("div", undefined, "checklist-add minutes-row"), p = el("select"), q = textInput("1", 8), sn = textInput("", 200); q.className = "qty-input"; sn.placeholder = "سریال‌ها"; for (const [n, l] of [[p, "کالا"], [q, "تعداد"], [sn, "سریال‌ها"]]) n.setAttribute("aria-label", l); const refill = () => options(p, [{id:"",name:"انتخاب کالا"}, ...fin.productsAt(from.value).map(x => ({id:x.id,name:x.name}))], p.value); from.addEventListener("change", refill); refill(); r.read = () => ({ productId: p.value, qty: finQuantity(q.value), serials: sn.value.split(/[,،]/).map(x => x.trim()).filter(Boolean) }); r.append(p, q, sn, action("حذف", () => r.remove(), "text-button")); rows.append(r); };
      add(); rows.after(action("+ کالا", add, "text-button")); actionsBar(form, submitButton("ثبت حواله"));
      form.addEventListener("submit", e => { e.preventDefault(); guarded(finStatus("inv-transfers"), () => { finUser(); const t = fin.saveWhTransfer({ date: readDate(date), from: from.value, to: to.value, desc: desc.value, lines: Array.from(rows.children).map(r => r.read()) }); finDone("inv-transfers", `حوالهٔ ${faDigits(t.no)} ثبت شد.`); }); }); return form; },
  });
}
function renderCount(root) {
  const s = finS("inv-count", { wh: "wh-clinic" });
  const bar = el("div", undefined, "panel list-filters"); bar.append(selectFilter("انبار", fin.warehouses.map(w => [w.id, w.name]), s.wh, v => { s.wh = v; rerenderFin(); })); root.append(bar);
  const items = fin.productsAt(s.wh), form = el("form", undefined, "panel bt-form"), inputs = {};
  const body = finTable(form, ["کالا", "گروه", "واحد", "موجودی سیستمی", "شمارش فیزیکی", "اختلاف"], [], "این انبار کالای موجود ندارد."); body.replaceChildren();
  for (const p of items) { const tr = el("tr"), sys = fin.stock(p.id, s.wh), inp = textInput("", 8), diff = el("td", "—"); inp.className = "qty-input"; inp.inputMode = "decimal"; inp.placeholder = "شمارش"; inp.setAttribute("aria-label", `شمارش ${p.name}`);
    // ستون شمارش خالی شروع می‌شود تا عدد واقعی وارد شود؛ اختلاف فقط برای کالای شمرده‌شده؛ عدد منفی پذیرفته نمی‌شود.
    inp.addEventListener("input", () => { if (!inp.value.trim()) { diff.textContent = "—"; diff.className = ""; return; } const v = finQuantity(inp.value), n = v - sys; diff.textContent = !Number.isFinite(v) || v < 0 ? "نامعتبر" : faDigits(n); diff.className = !Number.isFinite(v) || v < 0 || n ? "late" : ""; }); inputs[p.id] = inp; for (const v of [p.name, p.group, p.unit, faDigits(sys)]) tr.append(el("td", v)); const td = el("td"); td.append(inp); tr.append(td, diff); body.append(tr); }
  if (!items.length) emptyRow(body, "این انبار کالای موجود ندارد.", 6);
  actionsBar(form, submitButton("ثبت انبارگردانی و سند تعدیل"));
  form.addEventListener("submit", e => { e.preventDefault(); guarded(finStatus("inv-count"), () => { finUser(); const lines = Object.entries(inputs).filter(([, i]) => i.value.trim()).map(([productId, i]) => ({ productId, physical: finQuantity(i.value) })); if (!lines.length) throw Error("دست‌کم یک کالا را بشمارید و عدد واقعی را بنویسید."); if (lines.some(l => !Number.isFinite(l.physical) || l.physical < 0)) throw Error("شمارش فیزیکی عدد منفی یا نامعتبر نمی‌پذیرد."); const c = fin.saveStockCount({ date: todayISO, warehouseId: s.wh, lines }); rerenderFin(); message(finStatus("inv-count"), `انبارگردانی ثبت شد؛ ${faDigits(c.lines.filter(l => l.diff).length)} قلم اختلاف${c.voucherId ? ` · سند ${voucherNo(c.voucherId)}` : ""}.`); }); });
  root.append(form);
  finTable(root, ["تاریخ", "انبار", "اقلام شمرده‌شده", "اقلام با اختلاف", "سند"], fin.data.counts.slice().reverse().map(c => [jalaliText(c.date), fin.warehouses.find(w => w.id === fin.warehouseKey(c.warehouseId))?.name, faDigits(c.lines.length), faDigits(c.lines.filter(l => l.diff).length), voucherNo(c.voucherId)]), "انبارگردانی ثبت نشده است.");
}
function productFields(grid, warehouseLabel = "انبار") {
  const warehouse = field(grid, warehouseLabel, finSel(fin.warehouses.map(w => [w.id, w.name]), "wh-central"));
  const name = field(grid, "نام کالا", textInput("", 100));
  const group = field(grid, "گروه کالا", finSel([...new Set(fin.products.map(p => p.group))].map(g => [g, g]), "", "گروه را انتخاب کنید"));
  const unit = field(grid, "واحد کالا", textInput("", 18));
  return {
    read: () => ({ name: name.value, group: group.value, unit: unit.value, warehouseId: warehouse.value }),
    clear: () => { name.value = ""; },
  };
}
function renderProducts(root) {
  const productSetup = el("details", undefined, "panel bt-section");
  productSetup.append(el("summary", "تعریف کالای جدید"));
  const form = el("form", undefined, "bt-form");
  const product = productFields(section(form, "مشخصات کالا"));
  actionsBar(form, submitButton("ثبت کالا و ساخت کد"));
  form.addEventListener("submit", e => {
    e.preventDefault();
    guarded(finStatus("inv-products"), () => {
      const row = fin.saveProduct(product.read());
      storeSoon();
      rerenderFin();
      message(finStatus("inv-products"), `کالا ثبت شد · کد ${row.code}`);
    });
  });
  productSetup.append(form);
  root.append(productSetup);
  const headers = ["کالا", "کد تفصیلی", "گروه", "واحد", "قیمت خرید", "قیمت فروش", ...fin.warehouses.map(w => w.name.replace("انبار ", "").replace("مصرفی ", "")), "میانگین موزون"];
  finTable(root, [...headers, "گردش"], fin.products.map(p => { const low = fin.warehouses.some(w => { const q = fin.stock(p.id, w.id); return q > 0 && q < p.minStock; }); const name = el("span", p.name); if (low) name.append(el("small", " · کمتر از حداقل", "late")); if (p.serial) name.append(el("small", " · سریال‌دار", "muted")); return [name, p.code || p.id, p.group, p.unit, (fin.lastPurchasePrice(p.id) ?? p.buyPrice) ? rial(fin.lastPurchasePrice(p.id) ?? p.buyPrice) : "—", p.sellPrice ? rial(p.sellPrice) : "—", ...fin.warehouses.map(w => faDigits(fin.stock(p.id, w.id))), rial(fin.avgCost(p.id, fin.warehouses.find(w => fin.stock(p.id, w.id) > 0)?.id || "wh-central")), action("کاردکس", () => { const k = finS("fin-reports", {}); k.kind = "kardex"; k.product = p.id; k.warehouse = ""; navigateToView("fin-reports"); }, "text-button")]; }), "");
  root.append(el("h3", "پکیج‌های کالا"));
  finTable(root, ["پکیج", "اقلام", "خدمت مرتبط"], fin.packages.map(pk => [pk.name, pk.items.map(i => `${fin.products.find(p => p.id === i.productId).name}×${faDigits(i.qty)}`).join("، "), fin.services.filter(s => s.packageId === pk.id).map(s => s.name).join("، ") || "—"]), "");
}
// ── تعاریف پایه ───────────────────────────────────────────────
function renderSetup(root) {
  const s = finS("fin-setup", { tab: "coding" }), tabs = el("div", undefined, "bt-tab-row");
  const names = { coding: "کدینگ", centers: "مراکز هزینه", money: "صندوق، بانک، کارتخوان", parties: "طرف حساب‌ها", services: "بخش و خدمت", shares: "پزشک، معرف، بیمه، جشنواره", settings: "تنظیمات" };
  for (const [k, v] of Object.entries(names)) { const b = action(v, () => { s.tab = k; rerenderFin(); }, "bt-tab"); b.setAttribute("aria-selected", String(s.tab === k)); tabs.append(b); }
  root.append(tabs);
  if (s.tab === "coding") { finTable(root, ["گروه", "نام", "ماهیت", "نوع"], fin.groups.map(g => [faDigits(g[0]), g[1], g[2] === "debit" ? "بدهکار" : "بستانکار", g[3] === "pl" ? "سود و زیانی" : "ترازنامه‌ای"]), ""); root.append(el("p", "ماهیت گروه‌های بدهی، درآمد، فروش و برگشت از خرید در سی‌آر‌ام «بدهکار» ثبت شده بود؛ اینجا درست شده است (برای اطلاع حسابدار). حساب «حقوق و دستمزد» برای سازگاری کدینگ هست اما در هیچ فرمی انتخاب نمی‌شود.", "data-message")); finTable(root, ["کد معین", "نام", "گروه", "ماهیت"], fin.accounts.map(a => [faDigits(a.code), a.name, a.group, a.nature === "debit" ? "بدهکار" : "بستانکار"]), ""); finTable(root, ["سال مالی", "پیش‌فرض", "آخرین عطف", "وضعیت"], fin.fiscalYears.map(y => [y.name, y.isDefault ? "بله" : "خیر", faDigits(y.lastRefNo), y.closed ? "بسته" : "باز"]), ""); }
  if (s.tab === "centers") finTable(root, ["مرکز ICOS", "مرکز هم‌ارز سی‌آر‌ام", "فعال"], fin.costCenters.map(c => [c.name, c.crm, c.active ? "بله" : "خیر"]), "");
  if (s.tab === "money") {
    finTable(root, ["صندوق/تنخواه", "نوع", "دارنده", "مانده"], fin.boxes.map(b => [b.name, b.kind === "petty" ? "تنخواه" : "صندوق", b.holder ? staffName(b.holder) : "—", rial(fin.balance(b.kind === "petty" ? "010102" : "010101", `box:${b.id}`))]), "");
    root.append(el("p", "حساب‌ها مثل شیت‌های مالی: حساب مطب، حساب کلینیک و حساب‌های واسط به نام افراد. عنوان و شمارهٔ کامل حساب را بنویسید تا در دریافت، پرداخت، هزینه و درآمد حساب اشتباه انتخاب نشود. شبا و شمارهٔ کارت در پنل ثبت نمی‌شود؛ این صفحه فقط برای نقش‌های مالی باز است.", "data-message"));
    const body = finTable(root, ["حساب", "بانک", "نوع", "شمارهٔ کامل حساب", "دسته‌چک", "فعال", "مانده", ""], [], ""); body.replaceChildren();
    const bankRow = (b) => { const tr = el("tr"), name = textInput(b?.name || "", 60), bank = textInput(b?.bank || "", 30), holder = finSel(Object.entries(fin.holderKinds), b?.holder || "intermediary"), last4 = textInput(b?.accountNo || "", 30), chq = el("input"), act = el("input"); chq.type = act.type = "checkbox"; chq.checked = !!b?.hasCheque; act.checked = b ? b.active : true; for (const [n, l] of [[name, "عنوان حساب"], [bank, "بانک"], [holder, "نوع حساب"], [last4, "شمارهٔ کامل حساب"], [chq, "دسته‌چک"], [act, "فعال"]]) { n.setAttribute("aria-label", l); const td = el("td"); td.append(n); tr.append(td); } tr.append(el("td", b ? rial(fin.balance("010201", `bank:${b.id}`)) : "—")); const td = el("td"); td.append(action(b ? "ذخیره" : "افزودن حساب", () => guarded(finStatus("fin-setup"), () => { if (!finCanUse()) throw new Error("فقط مدیر و مسئول مالی."); fin.saveBank({ name: name.value, bank: bank.value, holder: holder.value, accountNo: last4.value, hasCheque: chq.checked, active: act.checked }, b?.id); syncAccountList(); rerenderFin(); message(finStatus("fin-setup"), "حساب ذخیره شد."); }), "text-button")); tr.append(td); body.append(tr); };
    for (const b of fin.banks) bankRow(b); bankRow(null);
    finTable(root, ["کارتخوان", "بانک"], fin.posList.map(p => [p.name, bankLabel(fin.banks.find(b => b.id === p.bankId))]), "");
    finTable(root, ["حساب دریافت‌کنندهٔ واریزی عمل", "حساب معین"], fin.receivingAccounts().map(a => [a.label, faDigits(a.moein)]), "");
  }
  if (s.tab === "parties") finTable(root, ["طرف حساب", "نوع", "حساب معین", "مانده"], fin.parties.map(p => [p.name, fin.partyTypes[p.type][0], faDigits(fin.partyTypes[p.type][1]), rial(fin.balance(fin.partyTypes[p.type][1], `party:${p.id}`))]), "");
  if (s.tab === "services") { customServiceForm(root); finTable(root, ["بخش", "کد", "مرکز هزینه"], fin.sections.map(x => [x.name, x.code, fin.costCenters.find(c => c.id === x.costCenter).name]), ""); finTable(root, ["خدمت", "کد خدمت", "بخش", "قیمت آزاد", "پزشک", "مصرف انبار"], fin.services.map(x => [x.name, x.code || x.id, fin.sections.find(s2 => s2.id === x.sectionId).name, x.priceFree ? rial(x.priceFree) : "رایگان", x.doctorId ? fin.party(x.doctorId).name : "—", fin.serviceMaterials(x.id).map(m => `${m.name} × ${faDigits(m.qty)}`).join("، ") || "—"]), ""); root.append(el("p", "بخش‌ها و تعرفهٔ پذیرش طبق فهرست مصوب ۱۴۰۵/۰۹/۲۱ (تومان × ۱۰ = ریال). اسپارتینا به میلی‌گرمِ همان دوز از انبار کم می‌شود؛ ویزیت‌های گروهی بعد از عمل رایگان‌اند. «قلب» و «زیبایی» نمونه‌اند.", "data-message")); }
  if (s.tab === "shares") { finTable(root, ["پزشک", "درصد سهم"], Object.entries(fin.doctorShares).map(([k, v]) => [fin.party(k).name, `${faDigits(v)}٪`]), ""); finTable(root, ["معرف", "درصد سهم"], Object.entries(fin.referrerShares).map(([k, v]) => [fin.party(k).name, `${faDigits(v)}٪`]), ""); finTable(root, ["جشنواره", "درصد", "بازه", "ظرفیت/استفاده"], fin.festivals.map(f => [f.name, `${faDigits(f.percent)}٪`, `${jalaliText(f.from)} تا ${jalaliText(f.to)}`, `${faDigits(f.quota)}/${faDigits(f.used)}`]), ""); }
  if (s.tab === "settings") {
    const form = el("form", undefined, "panel bt-form"), g = section(form, "تنظیمات مؤثر بر ثبت", "قاعدهٔ مانده و مبنای سهم‌ها پیشنهادی‌اند و منتظر تأیید حسابدار.");
    const m = field(g, "روش قیمت‌گذاری موجودی", finSel([["average", "میانگین موزون"], ["fifo", "FIFO"], ["lifo", "LIFO"]], fin.settings.inventoryMethod)), neg = field(g, "فروش با موجودی منفی", finSel([["no", "مجاز نیست"], ["yes", "مجاز است"]], fin.settings.allowNegative ? "yes" : "no"));
    const ds = field(g, "سهم پزشک از", finSel([["net", "خالص خدمت (با کسر تخفیف)"], ["gross", "کل مبلغ خدمت"]], fin.settings.doctorShareFrom)), rs = field(g, "سهم معرف از", finSel([["net", "مبلغ قابل پرداخت"], ["paid", "مبلغ پرداخت‌شده"]], fin.settings.referrerShareFrom)), tax = field(g, "مالیات بر ارزش افزودهٔ فروش (٪)؛ خرید مالیات ندارد", textInput(String(fin.settings.taxPercent), 3)), alert = field(g, "هشدار سررسید چک (روز قبل)", textInput(String(fin.settings.chequeAlertDays), 3));
    actionsBar(form, submitButton("ذخیره")); form.addEventListener("submit", e => { e.preventDefault(); guarded(finStatus("fin-setup"), () => { if (!finCanUse()) throw new Error("فقط مدیر و مسئول مالی."); const t = Number(normalizeDigits(tax.value)), a = Number(normalizeDigits(alert.value)); if (!(t >= 0 && t <= 30) || !(a >= 0 && a <= 60)) throw new Error("درصد مالیات ۰ تا ۳۰ و هشدار چک ۰ تا ۶۰ روز."); Object.assign(fin.settings, { inventoryMethod: m.value, allowNegative: neg.value === "yes", doctorShareFrom: ds.value, referrerShareFrom: rs.value, taxPercent: t, chequeAlertDays: a }); message(finStatus("fin-setup"), "تنظیمات ذخیره شد."); }); });
    root.append(form);
  }
}

// ── فضای بیمار: صندوق و صورتحساب پذیرش ─────────────────────────────
const billState = { preset: "today", from: todayISO, to: todayISO, status: "all", open: null };
function receptionRows() { return demo.state.receptions.map(r => { const a = demo.state.appointments.find(a => a.id === r.appointmentId), c = demo.state.cases.find(c => c.id === r.caseId); return a && c ? { r, a, c, bill: fin.data.bills.find(b => b.appointmentId === a.id), hasInvoice: !!r.invoice?.payable } : null; }).filter(Boolean); }
function receptionPaymentDetails(r, bill) {
  const box = el("section", undefined, "panel bt-section"), i = r?.invoice, sources = new Set([r?.id, bill?.id].filter(Boolean));
  const rows = fin.journal().filter(j => sources.has(j.voucher.source?.id) && ["reception","bill-payment"].includes(j.voucher.source?.kind) && j.voucher.status !== "void" && j.debit && j.moein !== "010303");
  if (rows.length) {
    box.append(el("h3", "مسیر دریافت"));
    finTable(box, ["روش یا شرح","مقصد","مبلغ","سند"], rows.map(j => [j.desc || j.voucher.desc, j.tafsili?.startsWith("bank:") ? placeName(j.tafsili) : fin.tafsiliName(j.tafsili), rial(j.debit), voucherNo(j.voucher.id)]), "");
  } else if (i) {
    const cash=[["نقدی",i.cashDesk,i.cash],["کارتخوان",i.terminal,i.card],["کارت‌به‌کارت",i.cardToCardAccount,i.cardToCard],["طرف حساب",i.counterparty,i.counterpartyPayment],["ودیعه","ودیعهٔ بیمار",i.deposit]].filter(row=>row[2]);
    box.append(el("h3","دریافت ثبت‌شده در پذیرش"), dataTable(["روش","مقصد ثبت‌شده","مبلغ"],cash.map(([m,d,v])=>[m,d || "نامشخص",rial(v)]),"دریافتی ثبت نشده."));
    if (!r.importedHistorical && Number(i.paid) > 0) box.append(el("p","سند دریافت پیدا نشد؛ مقصد ثبت‌شده نیاز به بررسی حسابداری دارد.","warning"));
  }
  return box;
}
function receptionCorrectionForm(r) {
  if (!r?.invoice || r.importedHistorical || !["surgery","beauty","ampoule"].includes(demo.state.cases.find(c => c.id === r.caseId)?.service) ||
      !(can("fin") || can("fin-reception") || can("finance-p") || can("reception") || (can("beauty") && demo.state.cases.find(c => c.id === r.caseId)?.service === "beauty")) || fin.data.bills.some(b => b.appointmentId === r.appointmentId)) return el("span");
  const detail = el("details", undefined, "bt-section"), wrap = el("div", undefined, "bt-grid"), inv = r.invoice;
  detail.append(el("summary", "اصلاح مالی پذیرش"), wrap);
  const expectedVoucher = fin.data.vouchers.find(v => v.source?.kind === "reception" && v.source.id === r.id && v.status === "active")?.id || "";
  const money = Object.fromEntries([["amount","مبلغ صورتحساب"],["centerDiscount","تخفیف مرکز"],["doctorDiscount","تخفیف پزشک"],["cash","نقدی"],["card","کارتخوان"],["cardToCard","کارت‌به‌کارت"],["counterpartyPayment","واریز به طرف حساب"]].map(([k,label]) => [k,field(wrap,label,finMoney(String(inv[k] || 0)))]));
  const pick = (title, values, value) => field(wrap,title,finSel([...new Set([value,...values].filter(Boolean))].map(x=>[x,x]),value,"انتخاب کنید"));
  const desk = pick("صندوق",demo.receptionCatalog.cashDesks,inv.cashDesk), pos = pick("کارتخوان",demo.receptionCatalog.terminals,inv.terminal), party = pick("طرف حساب",demo.receptionCatalog.counterparties,inv.counterparty);
  const bank = field(wrap,"بانک مقصد کارت‌به‌کارت",finSel(fin.banks.filter(b=>b.active!==false).map(b=>[b.name,bankLabel(b)]), inv.cardToCardAccount, "انتخاب کنید"));
  const ref = field(wrap,"شمارهٔ پیگیری",textInput(inv.cardToCardRef || inv.cardRef || "",40));
  const reason = field(wrap,"علت اصلاح",textInput("",160),true);
  const feedback = el("p", "", "data-message"); feedback.setAttribute("role","status");
  const submit = action("ثبت سند اصلاحی", async () => {
    submit.disabled = true;
    try {
      const values = Object.fromEntries(Object.entries(money).map(([k,x]) => [k,finRead(x)]));
      const reduction = Math.max(0, inv.amount + (inv.tariffReduction || 0) - values.amount);
      const amt = values.centerDiscount + values.doctorDiscount + reduction;
      const approval = amt <= (inv.centerDiscount || 0) + (inv.doctorDiscount || 0) + (inv.tariffReduction || 0) ? inv.discountApprovedBy : "";
      const input = { ...inv, ...values, cashDesk:desk.value, terminal:pos.value, counterparty:party.value, cardToCardAccount:bank.value,
        cardToCardRef: values.cardToCard ? ref.value : "", cardRef: values.card ? ref.value : "", tariffReduction:reduction,
        discountApprovedBy:approval || discountApprover(demo.state.cases.find(c=>c.id===r.caseId)?.personId,amt) };
      const result = await storeReceptionCorrection({ receptionId:r.id, invoice:input, reason:reason.value, actor:session.user?.name || staffName(internal.me), expectedVoucher });
      detail.replaceChildren(el("summary","اصلاح مالی ثبت شد"),receptionPaymentDetails(r),el("p",`سند جایگزین ${voucherNo(result.voucherId)}`));
    } catch (e) { feedback.classList.add("warning"); feedback.textContent = e.message; }
    finally { submit.disabled=false; }
  });
  detail.append(submit,feedback);
  return detail;
}
function renderBilling() {
  const root = byId("billing-root"); if (!root) return; root.replaceChildren(); fin.sync();
  const cur = billState.open && receptionRows().find(x => x.a.id === billState.open);
  if (cur) { root.append(action("بازگشت به فهرست", () => { billState.open = null; renderBilling(); }, "text-button cc-back"), billForm(cur)); return; }
  const bar = el("div", undefined, "panel list-filters"); bar.append(dateRangeControl(billState, renderBilling, "تاریخ پذیرش"), selectFilter("وضعیت", [["open", "بدون صورتحساب"], ["done", "صورتحساب‌شده"], ["all", "همه"]], billState.status, v => { billState.status = v; renderBilling(); })); root.append(bar);
  // مدیر، ۱۴۰۵/۰۹/۲۹: هر پذیرشی که مالی‌اش خورده به ترتیب تاریخ ثبت دیده شود و شمارهٔ سندش کنارش باشد.
  const regDay = x => { try { return x.r.at ? isoDay(x.r.at) : x.a.date; } catch { return x.a.date; } };
  const docOf = x => { const vid = x.bill?.voucherId || fin.data.vouchers.find(v => v.source?.kind === "reception" && v.source.id === x.r.id && v.status === "active")?.id; return vid ? voucherNo(vid) : ""; };
  const rows = receptionRows().filter(x => inRange(regDay(x), billState) && (billState.status === "all" || (billState.status === "done") === (!!x.bill || x.hasInvoice)))
    .sort((p, q) => String(p.r.at || p.a.date).localeCompare(String(q.r.at || q.a.date)));
  const body = finTable(root, ["بیمار", "تاریخ ثبت", "خدمت", "صورتحساب", "مبلغ", "مانده", "سند"], [], ""); body.replaceChildren();
  for (const x of rows) { const paid = !!x.bill || x.hasInvoice, no = paid ? docOf(x) : "";
    rowWith(body, person(x.c.personId), () => { billState.open = x.a.id; renderBilling(); }, [x.r.at ? timestamp(x.r.at) : jalaliText(x.a.date), appointmentServiceLabel(x.a), paid ? el("span", "ثبت شد", "tag success") : el("span", "منتظر صندوق", "tag cc-tag-due"), paid ? rial(x.bill?.payable ?? x.r.invoice.payable) : "—", paid ? rial(x.bill?.remaining ?? x.r.invoice.remaining) : "—", paid ? (no || el("span", x.r.importedHistorical ? "تاریخی؛ بی‌سند" : "سند صادر نشده", "tag cc-tag-due")) : "—"]).dataset.personId = x.c.personId; }
  if (!rows.length) emptyRow(body, "پذیرشی با این فیلتر نیست؛ بعد از ثبت پذیرش، بیمار برای صندوق اینجا می‌آید.", 7);
}
function billForm({ a, c, bill, r: reception }) {
  const pid = c.personId, form = el("form", undefined, "panel cc-record bt-form bill-form"); form.dataset.personId = pid;
  form.append(recordHead(person(pid), `صورتحساب پذیرش · ${jalaliText(a.date)} · ${appointmentServiceLabel(a)}`, bill ? el("span", "ثبت شد", "tag success") : null));
  if (!bill && reception?.invoice?.payable) { form.append(receptionPaymentDetails(reception),receptionCorrectionForm(reception)); return form; }
  if (bill) { form.append(receptionPaymentDetails(reception,bill)); finTable(form, ["خدمت", "مبلغ", "سهم بیمه"], bill.rows.map(r => [r.service.name, rial(r.price), rial(r.insurance)]), ""); const g = section(form, "جمع"); for (const [k, v] of [["قابل پرداخت", bill.payable], ["پرداخت‌شده", bill.paid], ["مانده", bill.remaining], ["سهم پزشک/معرف", bill.shares.reduce((s, x) => s + x.amount, 0)]]) field(g, k, el("output", rial(v))); return form; }
  const sec = appointmentCategory(a) === "nutrition" ? "s-nutrition" : { surgery: "s-surgery", ampoule: "s-ampoule", beauty: "s-beauty" }[c.service] || "s-surgery";
  const lines = el("div", undefined, "minutes-rows"); field(section(form, "خدمت‌ها", "قیمت از تعرفه؛ پکیج کالای خدمت از انبار کم می‌شود."), "ردیف‌ها", lines, true);
  const addLine = (svc) => {
    const r = el("div", undefined, "checklist-add minutes-row");
    const s = finSel(fin.services.map(x => [x.id, `${fin.sections.find(y => y.id === x.sectionId).name} · ${x.name}`]), svc || fin.services.find(x => x.sectionId === sec).id);
    const q = textInput("1",3), price = finMoney(), ins = finMoney(), material = el("small", "", "muted");
    q.className = "qty-input"; ins.placeholder = "سهم بیمه"; price.placeholder = "تعرفه ریال";
    for (const [node,label] of [[s,"خدمت"],[q,"تعداد"],[price,"تعرفه واحد"],[ins,"سهم بیمه"]]) node.setAttribute("aria-label",label);
    const refresh = (reset = false) => {
      if (reset) price.value = formatRial(String(fin.services.find(x => x.id === s.value)?.priceFree || 0));
      material.textContent = fin.serviceMaterials(s.value, whs.value).map(m => `${m.name} × ${faDigits(m.qty)} · بهای واحد ${rial(m.cost)}`).join("؛ ");
    };
    s.addEventListener("change",()=>{refresh(true);calc();}); whs.addEventListener("change",()=>refresh());
    for (const e of [q,ins,price]) e.addEventListener("change",calc);
    r.read = () => ({ serviceId:s.value, qty:Number(normalizeDigits(q.value) || 1), insuranceShare:finRead(ins), unitPrice:finRead(price) });
    r.append(s,q,price,ins,material,action("حذف",()=>{r.remove();calc();},"text-button")); lines.append(r); refresh(true);
  };
  const g = section(form, "تخفیف، معرف و انبار");
  const center = field(g, "تخفیف مرکز (ریال)", finMoney("0")), fromDoc = field(g, "تخفیف از سهم پزشک (ریال)", finMoney("0")), fest = field(g, "جشنواره", finSel(fin.festivals.map(f => [f.id, `${f.name} (${faDigits(f.percent)}٪)`]), "", "بدون جشنواره")), ref = field(g, "معرف", finSel(fin.parties.filter(p => p.type === "referrer").map(p => [p.id, p.name]), "", "بدون معرف"));
  const whs = field(g, "انبار مصرف", finSel(fin.warehouses.map(w => [w.id, w.name]), c.service === "beauty" ? "wh-beauty" : c.service === "ampoule" ? "wh-central" : "wh-clinic"));
  const pays = paymentsEditor({ direction: "in", patientId: () => pid, methods: ["cash", "pos", "card", "online", "cheque", "deposit", "wallet"] }); field(section(form, "پرداخت"), "ردیف‌ها", pays, true);
  const summary = el("p", undefined, "data-message bill-summary"); form.append(summary);
  const inst = el("div", undefined, "minutes-rows"), debt = el("label", undefined, "check-chip"), debtBox = el("input"); debtBox.type = "checkbox"; debt.append(debtBox, el("span", "مانده بدهی بماند (بدون قسط)"));
  const addInst = () => { const r = el("div", undefined, "checklist-add minutes-row"), dt = dateInput(""), am = finMoney(); dt.setAttribute("aria-label", "سررسید قسط"); am.setAttribute("aria-label", "مبلغ قسط"); am.placeholder = "مبلغ قسط"; r.read = () => ({ dueDate: readDate(dt), amount: finRead(am) }); r.append(dt, am, action("حذف", () => r.remove(), "text-button")); inst.append(r); };
  const isec = section(form, "مانده: اقساط یا بدهی", "جمع اقساط باید دقیقاً برابر مانده باشد."); field(isec, "اقساط", inst, true); isec.append(action("+ قسط", addInst, "text-button"), debt);
  const read = () => ({ lines: Array.from(lines.children).map(r => r.read()), discounts: { center: finRead(center), doctor: finRead(fromDoc) }, payments: pays.read(), festivalId: fest.value });
  const decrease = () => Array.from(lines.children).reduce((n,r) => {const x=r.read(), sv=fin.services.find(y=>y.id===x.serviceId);return n + Math.max(0, (sv?.priceFree || 0) - x.unitPrice)*x.qty;},0);
  const approver = () => typeof discountApprover === "function" ? discountApprover(pid, finRead(center) + finRead(fromDoc) + decrease()) : "";
  if (typeof requestDiscount === "function" && !isFinManager()) form.append(action("درخواست تأیید کاهش تعرفه", () => guarded("billing-status", () => { requestDiscount(pid, decrease()+finRead(center)+finRead(fromDoc), 0, "کاهش تعرفهٔ صندوق"); storeSoon(); message("billing-status","درخواست برای مدیر ثبت شد."); }),"text-button"));
  function calc() { try { const b = fin.computeBill({ ...read(), approvedBy: approver() }); summary.classList.remove("warning"); summary.textContent = `قابل پرداخت ${rial(b.payable)} · پرداخت ${rial(b.paid)} · مانده ${rial(b.remaining)}${b.festival ? ` · تخفیف جشنواره ${rial(b.festival)}` : ""}`; } catch (e) { summary.textContent = e.message; summary.classList.add("warning"); } }
  addLine(); lines.after(action("+ خدمت", () => { addLine(); calc(); }, "text-button")); pays.addEventListener("change", calc); for (const n of [center, fromDoc, fest]) n.addEventListener("change", calc); calc();
  actionsBar(form, submitButton("ثبت صورتحساب و دریافت"));
  form.addEventListener("submit", e => { e.preventDefault(); guarded("billing-status", () => { const b = fin.saveBill({ date: a.date, patientId: pid, appointmentId: a.id, ...read(), approvedBy: approver(), referrerId: ref.value, warehouseId: whs.value, installments: Array.from(inst.children).map(r => r.read()).filter(x => x.amount), acceptDebt: debtBox.checked }); billState.open = null; renderBilling(); message("billing-status", `صورتحساب ${person(pid)} ثبت شد · مانده ${rial(b.remaining)}.`); }); });
  return form;
}
// ── فضای بیمار: ودیعه و حساب بیمار ───────────────────────────────
const accountState = { patient: "", open: null };
function renderPatientAccount() {
  const root = byId("patientaccount-root"); if (!root) return; root.replaceChildren(); fin.sync();
  if (accountState.open === "deposit") { root.append(action("بازگشت", () => { accountState.open = null; renderPatientAccount(); }, "text-button cc-back"), (() => { const f = depositForm("patientaccount", accountState.patient); f.addEventListener("submit", () => setTimeout(() => { accountState.open = null; renderPatientAccount(); }), { once: true }); return f; })()); return; }
  const bar = el("div", undefined, "panel list-filters"); bar.append(selectFilter("بیمار", [["", "بیمار را انتخاب کنید"], ...demo.people.map(p => [p.id, p.name])], accountState.patient, v => { accountState.patient = v; renderPatientAccount(); }), action("ثبت ودیعه / بیعانه", () => { accountState.open = "deposit"; renderPatientAccount(); })); root.append(bar);
  const pid = accountState.patient; if (!pid) { root.append(el("p", "بیمار را انتخاب کنید تا ودیعه‌ها، صورتحساب‌ها، اقساط و دریافت‌هایش دیده شود.", "muted")); return; }
  const cards = el("div", undefined, "demo-metrics"); const card = (l, v, f2) => { const x = el("article", undefined, "panel demo-metric"); x.append(el("span", l), el("strong", v), el("small", f2, "muted")); cards.append(x); };
  const deps = fin.data.deposits.filter(d2 => d2.patientId === pid), insts = fin.data.installments.filter(i => i.partyId === pid);
  card("ماندهٔ حساب بیمار", rial(fin.balance("010303", `party:${pid}`)), "بدهکار = مثبت"); card("ودیعهٔ آزاد", rial(deps.reduce((s2, d2) => s2 + fin.depositFree(d2), 0)), `${faDigits(deps.length)} ودیعه`); card("اقساط باز", rial(insts.filter(i => i.status !== "paid").reduce((s2, i) => s2 + i.amount - i.paid, 0)), `${faDigits(insts.length)} قسط`); root.append(cards);
  root.append(el("h3", "ودیعه‌ها")); finTable(root, ["تاریخ", "بیمار", "مبلغ", "آزاد", "تخصیص‌داده‌شده", "عودت درخواستی", "عودت‌شده", "اقدام"], depositRows(deps, "patientaccount"), "ودیعه‌ای ندارد.");
  root.append(el("h3", "صورتحساب‌ها")); finTable(root, ["تاریخ", "خدمت‌ها", "قابل پرداخت", "پرداخت‌شده", "مانده"], fin.data.bills.filter(b => b.patientId === pid).map(b => [jalaliText(b.date), b.rows.map(r => r.service.name).join("، "), rial(b.payable), rial(b.paid), rial(b.remaining)]), "صورتحسابی ندارد.");
  root.append(el("h3", "اقساط")); finTable(root, ["سررسید", "مبلغ", "پرداخت‌شده", "وضعیت"], insts.map(i => [jalaliText(i.dueDate), rial(i.amount), rial(i.paid), i.status === "paid" ? "تسویه" : i.dueDate < todayISO ? "سررسید گذشته" : "باز"]), "قسطی ندارد.");
  root.append(el("h3", "فاکتورهای فروش")); finTable(root, ["تاریخ", "اقلام", "جمع"], fin.data.factors.filter(f => f.partyId === pid).map(f => [jalaliText(f.date), f.lines.map(l => l.product.name).join("، "), rial(f.total)]), "فاکتوری ندارد.");
}
function openPatientAccount(personId) { accountState.patient = personId; accountState.open = null; navigateToView("patientaccount"); }

function clubTabs(root, names, cur, set) { const row = el("div", undefined, "bt-tab-row"); for (const [k, v] of Object.entries(names)) { const b = action(v, () => set(k), "bt-tab"); b.setAttribute("aria-selected", String(cur === k)); row.append(b); } root.append(row); }
// ── شرکت‌ها و صرافی (شیت «صدور فاکتور شرکت‌ها» و تب‌های صرافی) ─────────────
function renderTreasury(root) {
  const s = finS("fin-treasury", { tab: "invoices" });
  clubTabs(root, { invoices: "فاکتور بیمارستانی شرکت‌ها", exchange: "صرافی، دلار و سکه" }, s.tab, k => { s.tab = k; rerenderFin(); });
  const hospitals = fin.parties.filter(p => p.hospital && !p.hidden), companies = fin.parties.filter(p => p.type === "company" && !p.hospital && !p.hidden);
  if (s.tab === "invoices") {
    const f = el("form", undefined, "panel bt-form"), g = section(f, "فاکتور تازه", "خالص = مبلغ − کسر بیمارستان − کارمزد شرکت (از مبلغ پس از کسر).");
    const hs = finSel(hospitals.map(p => [p.id, p.name]), hospitals[0]?.id), cs = finSel(companies.map(p => [p.id, p.name]), "supplier-1");
    field(g, "بیمارستان", withPartyPlus(hs, () => fin.parties.filter(p => p.hospital && !p.hidden).map(p => [p.id, p.name]))); field(g, "شرکت", withPartyPlus(cs, () => fin.parties.filter(p => p.type === "company" && !p.hospital && !p.hidden).map(p => [p.id, p.name])));
    const h = hs, co = cs, dt = field(g, "تاریخ فاکتور", dateInput(todayISO)), amt = field(g, "مبلغ فاکتور (ریال)", finMoney()), dp = field(g, "کسر بیمارستان ٪", textInput("10", 3)), fp = field(g, "کارمزد شرکت ٪", textInput("6", 3));
    const out = el("p", undefined, "muted"); f.append(out); const calc = () => { const k = fin.companyCalc(finRead(amt), Number(normalizeDigits(dp.value)) || 0, Number(normalizeDigits(fp.value)) || 0); out.textContent = `کسر ${rial(k.deduct)} · کارمزد ${rial(k.fee)} · خالص قابل دریافت ${rial(k.net)}`; }; for (const n of [amt, dp, fp]) n.addEventListener("change", calc); amt.addEventListener("blur", calc);
    h.addEventListener("change", () => { dp.value = String(fin.party(h.value).deductPercent ?? 10); calc(); });
    actionsBar(f, submitButton("ثبت فاکتور و سند")); f.addEventListener("submit", e => { e.preventDefault(); guarded(finStatus("fin-treasury"), () => { finUser(); const inv = fin.saveCompanyInvoice({ date: readDate(dt), hospitalId: h.value, companyId: co.value, amount: finRead(amt), deductPercent: Number(normalizeDigits(dp.value)), feePercent: Number(normalizeDigits(fp.value)) }); rerenderFin(); message(finStatus("fin-treasury"), `فاکتور ${faDigits(inv.no)} ثبت شد؛ خالص ${rial(inv.net)}.`); }); });
    root.append(f);
    finTable(root, ["شرکت", "مانده", "نوع مانده"], companies.map(p => { const b = fin.companyBalance(p.id); return [p.name, rial(Math.abs(b)), b > 0 ? "طلب از شرکت" : b < 0 ? "بدهی به شرکت" : "تسویه"]; }), "");
    finTable(root, ["شماره", "تاریخ", "بیمارستان", "شرکت", "مبلغ", "کسر", "کارمزد", "خالص", "وصول‌شده", "وضعیت", "وصول"], fin.data.companyInvoices.slice().reverse().map(inv => [faDigits(inv.no), jalaliText(inv.date), fin.party(inv.hospitalId).name, fin.party(inv.companyId).name, rial(inv.amount), rial(inv.deduct), rial(inv.fee), rial(inv.net), rial(inv.settled), fin.invoiceStatus[inv.status], inv.status === "settled" ? "—" : (() => { const w = el("span"), a = finMoney(inv.net - inv.settled), b = finSel(fin.banks.filter(x => x.active).map(x => [x.id, bankLabel(x)]), "bank-b"); a.setAttribute("aria-label", "مبلغ وصول"); b.setAttribute("aria-label", "حساب"); w.append(a, b, action("ثبت وصول", () => guarded(finStatus("fin-treasury"), () => { finUser(); fin.settleCompanyInvoice(inv.id, { date: todayISO, bankId: b.value, amount: finRead(a) }); rerenderFin(); }), "text-button")); return w; })()]), "فاکتوری ثبت نشده است.");
  }
  if (s.tab === "exchange") {
    const f = el("form", undefined, "panel bt-form"), g = section(f, "عملیات صرافی", "واریز از بانک، بعد ماندهٔ ریالی صرافی، بعد تبدیل به دلار یا خرید سکه.");
    const kind = field(g, "عملیات", finSel([["deposit", "واریز ریالی به صرافی"], ["usd", "تبدیل به دلار"], ["coin", "خرید سکه"]], "deposit")), x = field(g, "صرافی", finSel(fin.exchanges.filter(e => session.demo || !["ex-1","ex-2"].includes(e.id)).map(e => [e.id, e.name]), session.demo ? "ex-1" : "", "صرافی را انتخاب کنید")), dt = field(g, "تاریخ", dateInput(todayISO)), bank = field(g, "از حساب (واریز)", finSel(fin.banks.filter(b => b.active).map(b => [b.id, bankLabel(b)]), "bank-a")), amt = field(g, "مبلغ (ریال)", finMoney()), rate = field(g, "نرخ دلار (ریال)", finMoney()), coin = field(g, "نوع سکه", finSel(fin.coinTypes.map(c => [c, c]), "ربع")), qty = field(g, "تعداد سکه", textInput("1", 4)), unit = field(g, "قیمت واحد سکه (ریال)", finMoney());
    const ref = field(g,"کد واریز یا شماره پیگیری",textInput("",45));
    const syncKind = () => { const dep = kind.value === "deposit", coinOp = kind.value === "coin"; for (const n of [bank,ref]) n.closest("label").hidden = !dep; rate.closest("label").hidden = kind.value !== "usd"; for (const n of [coin,qty,unit]) n.closest("label").hidden = !coinOp; amt.closest("label").hidden = coinOp; };
    kind.addEventListener("change",syncKind); syncKind();
    actionsBar(f, submitButton("ثبت و صدور سند")); f.addEventListener("submit", e => { e.preventDefault(); guarded(finStatus("fin-treasury"), () => { finUser(); const op = { kind: kind.value, exchangeId: x.value, date: readDate(dt) }; if (op.kind === "deposit") Object.assign(op, { bankId: bank.value, amount: finRead(amt), ref: ref.value.trim() }); if (op.kind === "usd") Object.assign(op, { amount: finRead(amt), rate: finRead(rate) }); if (op.kind === "coin") Object.assign(op, { coinType: coin.value, qty: Number(normalizeDigits(qty.value)), unitPrice: finRead(unit) }); fin.exchangeOp(op); rerenderFin(); message(finStatus("fin-treasury"), "ثبت شد."); }); });
    root.append(f);
    finTable(root, ["صرافی", "ماندهٔ ریالی", "دلار در انتظار دریافت", "سکهٔ تحویل‌نشده"], fin.exchanges.map(e => { const ops = fin.data.exOps.filter(o => o.exchangeId === e.id); return [e.name, rial(fin.exRial(e.id)), `${faDigits((ops.filter(o => o.kind === "usd" && !o.received).reduce((a, o) => a + o.usdCents - (o.deliveredCents || 0), 0) / 100).toFixed(2))} دلار`, faDigits(ops.filter(o => o.kind === "coin").reduce((a, o) => a + o.qty - o.delivered, 0))]; }), "");
    const filter = el("div", undefined, "panel list-filters");
    filter.append(dateRangeControl(s, rerenderFin, "تاریخ خرید / واریز"), selectFilter("صرافی", [["","همه"],...fin.exchanges.map(e=>[e.id,e.name])],s.exchange || "",v=>{s.exchange=v;rerenderFin();})); root.append(filter);
    const openDelivery = o => {
      const left = o.kind === "usd" ? (o.usdCents - (o.deliveredCents || 0)) / 100 : o.qty - o.delivered;
      if (!left || o.received) return "—";
      const box = el("details"), q = textInput(String(left),12), d = dateInput(todayISO);
      box.append(el("summary","ثبت دریافت"),labelled(o.kind === "usd" ? "دلار دریافتی" : "تعداد سکه",q),labelled("تاریخ دریافت",d),action("تأیید دریافت",()=>guarded(finStatus("fin-treasury"),()=>{ fin.exchangeReceive(o.id,finQuantity(q.value),readDate(d)); rerenderFin(); storeSoon(); }),"text-button")); return box;
    };
    finTable(root, ["تاریخ","صرافی","عملیات","حساب مبدأ / پیگیری","مبلغ ریالی","نرخ یا قیمت واحد","مقدار خرید","دریافت‌شده","آخرین تحویل","سند",""],fin.data.exOps.filter(o=>inRange(o.date,s)&&(!s.exchange || o.exchangeId===s.exchange)).slice().reverse().map(o=>[
      jalaliText(o.date),fin.exchanges.find(e=>e.id===o.exchangeId)?.name,{ deposit:"واریز ریالی",usd:"تبدیل دلار",coin:`سکه ${o.coinType}` }[o.kind],o.bankId ? `${placeName("bank:"+o.bankId)} · ${o.ref || "بدون پیگیری"}` : "—",
      rial(o.amount),o.rate || o.unitPrice ? rial(o.rate || o.unitPrice) : "—",o.kind==="usd"?faDigits(o.usdCents/100):o.qty ? faDigits(o.qty):"—",
      o.kind==="usd"?faDigits((o.received?o.usdCents:o.deliveredCents || 0)/100):o.kind==="coin"?faDigits(o.delivered):"—",jalaliText(o.receivedAt),voucherNo(o.voucherId),openDelivery(o)]),"عملیاتی ثبت نشده است.");

  }
}
// ── فضای بیمار: کنترل اتصال مالی جراحی (همان شیت «کنترل اتصال مالی جراحی» و «مصرف اقلام») ──
const controlState = { status: "issues" };
function renderSurgeryControl() {
  const root = byId("surgerycontrol-root"); if (!root) return; root.replaceChildren(); fin.sync();
  const rows = fin.surgeryControl(), bad = rows.filter(r => r.issues.length);
  const cards = el("div", undefined, "demo-metrics"); for (const [l, v] of [["عمل‌های بررسی‌شده", rows.length], ["کامل", rows.length - bad.length], ["در مالی ثبت نشده", rows.filter(r => r.issues.includes("در مالی ثبت نشده")).length], ["اقلام ثبت نشده", rows.filter(r => r.issues.includes("اقلام مصرفی ثبت نشده")).length], ["حساب ناشناخته", rows.filter(r => r.issues.some(i => i.includes("ناشناخته"))).length]]) { const x = el("article", undefined, "panel demo-metric"); x.append(el("span", l), el("strong", faDigits(v))); cards.append(x); } root.append(cards);
  const bar = el("div", undefined, "panel list-filters"); bar.append(selectFilter("نمایش", [["issues", "فقط دارای ایراد"], ["all", "همه"]], controlState.status, v => { controlState.status = v; renderSurgeryControl(); })); root.append(bar);
  finTable(root, ["بیمار", "تاریخ عمل", "نوع عمل", "بیمارستان", "نتیجهٔ بررسی"], (controlState.status === "all" ? rows : bad).map(r => [action(person(r.personId), () => { if (typeof openPatientFinance === "function" && r.issues.some(i => /مالی|واریزی|حساب/.test(i))) openPatientFinance(r.surgery.id); else openCase(r.surgery.caseId); }, "row-open"), jalaliText(r.surgery.actualDate || r.surgery.date), r.surgery.type || "—", r.surgery.location || "—", r.issues.length ? el("span", r.issues.join(" · "), "tag cc-tag-due") : el("span", "کامل", "tag success")]), "همهٔ عمل‌ها کامل‌اند.");
  const u = fin.itemUsage(); root.append(el("h3", `مصرف اقلام (${faDigits(u.surgeries)} عمل)`));
  finTable(root, ["قلم", "جمع مصرف", "بیمار مصرف‌کننده", "میانگین هر بیمار", "بیشترین", "موجودی انبار اتاق عمل"], u.items.map(i => { const p = fin.products.find(x => x.name === i.name); return [i.name, faDigits(i.total), faDigits(i.patients), faDigits((i.total / i.patients).toFixed(1)), faDigits(i.max), p ? faDigits(fin.stock(p.id, "wh-or")) : "—"]; }), "هنوز اقلامی ثبت نشده است.");
  finTable(root, ["عضو کادر", "حضور در عمل", "درصد از کل"], Object.entries(u.team).sort((a, b) => b[1] - a[1]).map(([m, n]) => [m, faDigits(n), `${faDigits(Math.round(n * 100 / Math.max(1, u.surgeries)))}٪`]), "");
  root.append(el("p", "حساب‌های دریافت‌کننده (بانک‌ها، صرافی، شرکت، بیمارستان، کادر عمل) در «داخلی / مالی / تعاریف پایه» تعریف می‌شوند؛ نوشتهٔ ستون «حساب» در مالی عمل باید با یکی از آن‌ها یکی باشد.", "muted"));
}
document.addEventListener("clinic:view", e => { if (e.detail === "surgerycontrol") renderSurgeryControl(); });
// فهرست حساب‌های دریافت‌کننده برای فرم مالی عمل (پیشنهاد هنگام تایپ)
function syncAccountList() { let dl = byId("receiving-accounts"); if (!dl) { dl = el("datalist"); dl.id = "receiving-accounts"; document.body.append(dl); } dl.replaceChildren(...fin.receivingAccounts().map(a => Object.assign(el("option"), { value: a.label, label: accountText(a.label) }))); }
syncAccountList();
document.addEventListener("focusin", e => { const k = e.target?.dataset?.key; if (k === "account" && e.target.tagName === "INPUT" && e.target.closest?.("form") && !e.target.getAttribute("list")) e.target.setAttribute("list", "receiving-accounts"); });

// ── اتصال ─────────────────────────────────────────────────────
const finRenderers = { "fin-treasury": renderTreasury, "fin-receipts": renderReceipts, "fin-costs": renderCosts, "fin-pettycash": renderPetty, "fin-transfers": renderTransfers, "fin-cheques": renderCheques, "fin-installments": renderInstallments, "fin-deposits": renderDeposits, "fin-vouchers": renderVouchers, "inv-factors": renderFactors, "inv-transfers": renderWhTransfers, "inv-count": renderCount, "inv-products": renderProducts, "fin-setup": renderSetup };
// E0/E7: خطاهای ثبت خودکار یک خط کهربایی کوتاه با «ببین»؛ پیام‌های یکسان ادغام و جزئیات فنی فقط در کادر بازشونده.
function finSyncNotice(errs) {
  const box = el("div", undefined, "panel data-message warning fin-sync-notice"), groups = new Map();
  for (const e of errs) groups.set(e.error, (groups.get(e.error) || 0) + 1);
  const more = el("details", undefined, "fin-sync-details"), sum = el("summary", "ببین");
  const ul = el("ul"); for (const [msg, n] of groups) ul.append(el("li", `${n > 1 ? `${faDigits(n)} مورد · ` : ""}${msg}`));
  more.append(sum, ul, action("فهرست اسناد", () => navigateToView("fin-vouchers"), "text-button"));
  box.append(el("span", `${faDigits(errs.length)} ثبت نیاز به بررسی دارد`), more);
  return box;
}
function rerenderFin() { const v = location.hash.slice(1); if (finRenderers[v]) { fin.sync(); const root = byId(`${v}-root`); root.replaceChildren(); const errs = fin.syncErrors(); if (errs.length && finCanUse()) root.append(finSyncNotice(errs)); if (v !== "fin-pettycash" && finGuard(root)) return; if (v === "fin-pettycash" && finGuard(root, fin.boxes.filter(b => b.holder).map(b => b.holder))) return; finRenderers[v](root); } }
for (const k of Object.keys(finRenderers)) internalRenderers[k] = rerenderFin;
document.addEventListener("clinic:view", e => { if (e.detail === "billing") renderBilling(); if (e.detail === "patientaccount") renderPatientAccount(); });
// مشاورهٔ مالی ← ثبت بیعانه در حساب بیمار
rerenderInternal(); if (location.hash === "#billing") renderBilling(); if (location.hash === "#patientaccount") renderPatientAccount();
