"use strict";
// یادآوری تکرار خدمات زیبایی (مثل یادآور خدمات CRM): از آخرین خدمت هر مشتری و فاصلهٔ تکرار آن خدمت، موعد بعدی ساخته می‌شود
// و از یک هفته قبل از موعد در فهرست فروشنده می‌آید. فاصله‌ها در همین صفحه قابل ویرایش‌اند.
const beautyRepeatDefaults = [["لیزر", 35], ["بوتاکس", 120], ["فیلر", 270], ["مزو", 21], ["PRP", 30], ["پی آر پی", 30], ["هیدرافیشیال", 30], ["پاکسازی", 30], ["میکرونیدلینگ", 30], ["کرایو", 60], ["هایفو", 180], ["تزریق چربی", 180]];
const beautyRepeatState = { show: "due", seller: "", editRules: false };
function beautyRepeatRules() { return (demo.state.beautyRepeatRules ||= beautyRepeatDefaults.map(([k, d]) => ({ key: k, days: d }))); }
function beautyRepeatList() {
  const rules = beautyRepeatRules(), last = new Map(), done = demo.state.beautyRepeatDone ||= {};
  for (const s of beauty.data.sales.filter(x => !x.void)) for (const l of s.lines?.length ? s.lines : [{ name: s.service || "" }]) {
    const name = String(l.name || l.category || ""), rule = rules.find(r => name.includes(r.key)); if (!rule || !s.date) continue;
    const key = `${s.personId}|${rule.key}`, cur = last.get(key); if (!cur || s.date > cur.date) last.set(key, { personId: s.personId, service: rule.key, line: name, date: s.date, seller: s.seller || "", count: (cur?.count || 0) + 1, days: rule.days }); else cur.count++;
  }
  return [...last.values()].map(x => { const d = new Date(`${x.date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + x.days); const due = d.toISOString().slice(0, 10), left = Math.round((Date.parse(due) - Date.parse(todayISO)) / 864e5), key = `${x.personId}|${x.service}|${due}`; return { ...x, due, left, key, contacted: done[key] || "" }; }).sort((a, b) => a.due.localeCompare(b.due));
}
function renderBeautyRepeat() {
  const root = byId("beautyrepeat-root"); if (!root) return; root.replaceChildren();
  const bar = el("div", undefined, "panel list-filters"), pick = el("select"); options(pick, [{ id: "due", name: "موعد تا یک هفتهٔ دیگر و گذشته" }, { id: "open", name: "همهٔ موعدهای باز" }, { id: "all", name: "همه (با تماس‌گرفته‌ها)" }], beautyRepeatState.show); pick.addEventListener("change", () => { beautyRepeatState.show = pick.value; renderBeautyRepeat(); });
  const sellers = [...new Set(beauty.data.sales.filter(x => !x.void).map(x => x.seller).filter(Boolean))].sort();
  const sellerPick = finSel(sellers.map(x => [x, x]), beautyRepeatState.seller, "همه");
  sellerPick.addEventListener("change", () => { beautyRepeatState.seller = sellerPick.value; renderBeautyRepeat(); });
  bar.append(labelled("نمایش", pick), labelled("فروشنده", sellerPick), action(beautyRepeatState.editRules ? "بستن فاصله‌ها" : "فاصلهٔ تکرار خدمات", () => { beautyRepeatState.editRules = !beautyRepeatState.editRules; renderBeautyRepeat(); }, "text-button")); root.append(bar);
  if (beautyRepeatState.editRules) { const rules = beautyRepeatRules(), f = el("form", undefined, "panel bt-form"), g = el("div", undefined, "bt-grid"); const ins = rules.map(r => { const i = el("input"); i.inputMode = "numeric"; i.value = r.days; g.append(labelled(`${r.key} (روز)`, i)); return i; }); f.append(g, submitButton("ذخیرهٔ فاصله‌ها")); f.addEventListener("submit", e => { e.preventDefault(); rules.forEach((r, k) => { const v = Number(faToEn(ins[k].value)); if (v >= 1 && v <= 720) r.days = v; }); beautyRepeatState.editRules = false; renderBeautyRepeat(); if (typeof storeSoon === "function") storeSoon(); }); root.append(f); }
  const rows = beautyRepeatList().filter(x => (!beautyRepeatState.seller || x.seller === beautyRepeatState.seller) && (beautyRepeatState.show === "all" || (!x.contacted && (beautyRepeatState.show === "open" || x.left <= 7))));
  const body = el("tbody"), t = el("table", undefined, "bt-table"), hr = el("tr"); for (const h of ["مشتری", "خدمت", "آخرین خدمت", "دفعه", "موعد تکرار", "مانده", "فروشنده", ""]) hr.append(el("th", h)); const th = el("thead"); th.append(hr); t.append(th, body);
  for (const x of rows) { const tr = el("tr"), name = el("td"), act = el("td"); name.append(el("strong", person(x.personId)));
    if (!x.contacted) act.append(action("تماس گرفته شد", () => { demo.state.beautyRepeatDone[x.key] = todayISO; renderBeautyRepeat(); if (typeof storeSoon === "function") storeSoon(); }, "text-button")); else act.append(el("span", `تماس ${jalaliText(x.contacted)}`, "tag success"));
    tr.append(name, el("td", x.line || x.service), el("td", jalaliText(x.date)), el("td", faDigits(x.count)), el("td", jalaliText(x.due)), el("td", x.left < 0 ? `${faDigits(-x.left)} روز گذشته` : x.left === 0 ? "امروز" : `${faDigits(x.left)} روز`, x.left < 0 ? "late" : ""), el("td", x.seller || "—"), act); body.append(tr); }
  if (!rows.length) { const tr = el("tr"), td = el("td", "موعد تکراری در این فهرست نیست.", "bt-empty"); td.colSpan = 8; tr.append(td); body.append(tr); }
  const wrap = el("div", undefined, "panel list-table"); wrap.append(t); root.append(wrap);
}
document.addEventListener("clinic:view", e => { if (e.detail === "beautyrepeat") renderBeautyRepeat(); });
