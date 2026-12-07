"use strict";
// لیدهای سایت: بارگذاری خروجی CSV فرم‌های سایت (فرم اصلی درخواست، و غربالگری آمپول) و تبدیل هر ردیف به لید.
// ردیف تکراری (همان موبایل، همان تاریخ) و ردیف آزمایشی («تست») کنار می‌رود؛ بیمار موجود با موبایل پیدا می‌شود و لید تکراری ساخته نمی‌شود.
const siteState = { ...rangeFor("month"), preset: "month", service: "all", fit: "all", report: null };
function parseCsv(text) {
  const rows = [], t = String(text).replace(/^﻿/, ""); let row = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) { const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true; else if (ch === ",") { row.push(cell); cell = ""; } else if (ch === "\n" || ch === "\r") { if (ch === "\r" && t[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; } else cell += ch; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim()));
}
const sitePhone = v => { const d = normalizeDigits(String(v || "")).replace(/\D/g, "").replace(/^98/, "0").replace(/^9/, "09"); return /^09\d{9}$/.test(d) ? d : ""; };
const siteName = v => String(v || "").replace(/نام\s*و\s*نام\s*خان?وا?دگی|نام\s*خانوادگی|نام\s*و|خانوادگی|\.{2,}|:/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
const siteService = (svc, url) => /آمپول/.test(svc) || (!svc && /aspartina|spartina|mounjaro|zicorpa|zcorpa|wegovy|weight-loss-injection|ozempic/.test(url)) ? "ampoule" : "surgery";
const siteTherapeutic = (svc, url) => /درمانی/.test(svc) || (!svc && /hernia|gallbladder/.test(url));
function importSiteRows(rows) {
  const head = rows[0].map(h => h.trim()), body = rows.slice(1), keys = (demo.state.siteImportKeys ||= {}), rep = { kind: "", rows: body.length, created: 0, merged: 0, skipped: 0, invalid: 0 };
  const col = re => head.findIndex(h => re.test(h));
  const screening = col(/نتیجه نهایی/) >= 0;
  rep.kind = screening ? "غربالگری آمپول" : "فرم درخواست سایت";
  const iPhone = screening ? col(/شماره تماس/) : col(/شماره تماس/), iName = screening ? col(/نام و نام/) : head.findIndex((h, k) => !h && k === 1) >= 0 ? 1 : col(/^نام/), iDate = screening ? col(/تاریخ و ساعت/) : col(/تاریخ ورودی/), iSvc = col(/خدمت درخواستی/), iUrl = col(/آدرس منبع/);
  for (const r of body) {
    const phone = sitePhone(r[iPhone]), name = siteName(r[iName]); let date = "";
    try { date = parseSheetDate(String(r[iDate] || "").trim().slice(0, 10)); } catch {}
    if (!phone || !date) { rep.invalid++; continue; }
    if (/^(تست|test)$/i.test(name) || /^تست/.test(name)) { rep.skipped++; continue; }
    const key = `${screening ? "s" : "m"}|${phone}|${date}`; if (keys[key]) { rep.skipped++; continue; }
    keys[key] = 1;
    const url = iUrl >= 0 ? String(r[iUrl] || "") : "", svcText = iSvc >= 0 ? String(r[iSvc] || "") : "";
    const service = screening ? "ampoule" : siteService(svcText, url);
    let p = demo.people.find(x => sitePhone(x.phone) === phone); if (!p) p = demo.registerPerson({ name: name || "بدون نام", phone });
    const field = re => { const k = col(re); return k >= 0 ? String(r[k] || "").trim() : ""; };
    const meta = { receivedDate: date, note: (screening ? `غربالگری آمپول: ${field(/نتیجه نهایی/)}` : `فرم سایت${siteTherapeutic(svcText, url) ? " · جراحی درمانی" : ""}${url ? ` · ${url.replace(/^https?:\/\/[^/]+/, "").split("?")[0].slice(0, 80)}` : ""}`).slice(0, 300) };
    if (screening) meta.bmi = field(/BMI/);
    const res = demo.ingest(p.id, screening ? "فرم BMI" : "فرم سایت", demo.owners[0], service, p.id, meta);
    res.duplicate ? rep.merged++ : rep.created++;
    const l = res.lead; l.intake = { ...(l.intake || {}), "کانال ورود": "سایت", "درخواست": svcText || (service === "ampoule" ? "آمپول لاغری" : "جراحی چاقی") };
    if (siteTherapeutic(svcText, url)) l.requestedTherapeutic = true;
    if (screening) l.screening = { at: date, result: field(/نتیجه نهایی/), reasons: field(/دلایل عدم تأیید/), bmi: field(/BMI/), gender: field(/جنسیت/), age: field(/سن/), weight: field(/وزن/), height: field(/قد/),
      history: field(/سابقه کاهش وزن/), conditions: field(/بیماری‌های فعلی/), meds: field(/داروهای مصرفی/), insulin: field(/انسولین/), mental: field(/کدام‌یک را در حال حاضر/), selfHarm: field(/خودآسیب/) };
  }
  return rep;
}
function renderSiteForms() {
  const root = byId("websiteintake-root"); if (!root) return; root.replaceChildren();
  const up = el("section", undefined, "panel site-upload"), inp = el("input"); inp.type = "file"; inp.accept = ".csv,text/csv"; inp.multiple = true; inp.setAttribute("aria-label", "فایل CSV فرم‌های سایت");
  up.append(el("h3", "بارگذاری فرم‌های سایت"), el("p", "خروجی CSV فرم اصلی درخواست یا فرم غربالگری آمپول را انتخاب کنید. ردیف‌های تکراری و آزمایشی کنار می‌روند و هر بیمار یک لید می‌گیرد.", "muted"), inp);
  inp.addEventListener("change", async () => { const reps = []; for (const f of inp.files) { try { const rows = parseCsv(await f.text()); if (rows.length < 2) throw Error("فایل خالی است."); reps.push(importSiteRows(rows)); } catch (e) { message("websiteintake-status", `${f.name}: ${e.message}`, true); } }
    siteState.report = reps; renderAll?.(); renderSiteForms(); if (typeof storeSoon === "function") storeSoon(); });
  if (siteState.report?.length) for (const r of siteState.report) up.append(el("p", `${r.kind}: ${faDigits(r.rows)} ردیف · ${faDigits(r.created)} لید تازه · ${faDigits(r.merged)} بیمار موجود · ${faDigits(r.skipped)} تکراری یا آزمایشی · ${faDigits(r.invalid)} بدون موبایل یا تاریخ معتبر`, "data-message"));
  root.append(up);
  const manual = el("form", undefined, "panel bt-form"), g = section(manual, "ثبت لید دایرکتوری");
  const source = field(g, "منبع", finSel(["ایزوویزیت", "دایرکتوری‌ها", ...Object.values(ads.data.sources)].filter((x, i, all) => all.indexOf(x) === i).map(x => [x, x]), "ایزوویزیت"));
  const name = field(g, "نام و نام خانوادگی", textInput("", 100)), mobile = field(g, "شمارهٔ همراه", textInput("", 18)); mobile.inputMode = "tel";
  const date = field(g, "تاریخ دریافت", dateInput(todayISO)), service = field(g, "خدمت", finSel([["surgery", "جراحی"], ["ampoule", "آمپول"]], "surgery")), note = field(g, "توضیحات", textInput("", 300), true);
  actionsBar(manual, submitButton("ثبت لید دایرکتوری"));
  manual.addEventListener("submit", e => { e.preventDefault(); guarded("websiteintake-status", () => {
    const phone = sitePhone(mobile.value), receivedDate = readDate(date);
    if (!phone || !receivedDate || !name.value.trim()) throw Error("نام، شمارهٔ همراه معتبر و تاریخ دریافت را وارد کنید.");
    const p = demo.people.find(x => sitePhone(x.phone) === phone || sitePhone(x.phone2) === phone) || demo.registerPerson({ name: name.value.trim(), phone });
    const label = rememberAdSource(source.value), result = demo.ingest(p.id, label, demo.owners[0], service.value, p.id, { receivedDate, note: note.value.trim() });
    if (!result.duplicate) result.lead.intake = { ...(result.lead.intake || {}), "کانال ورود": "دایرکتوری" };
    storeSoon(); renderAll(); renderSiteForms(); message("websiteintake-status", result.duplicate ? "این لید از قبل وجود دارد؛ رکورد تکراری ساخته نشد." : `لید ${label} ثبت شد.`);
  }); }); root.append(manual);
  const leads = demo.state.leads.filter(l => (["فرم سایت", "فرم BMI", "تماس مستقیم ۰۹۲۱ (سایت)"].includes(l.source) || l.intake?.["کانال ورود"] === "دایرکتوری") && inRange(l.receivedDate || "", siteState) && (siteState.service === "all" || l.service === siteState.service) && (siteState.fit === "all" || (siteState.fit === "ok" ? /واجد شرایط/.test(l.screening?.result || "") : /واجد نیست/.test(l.screening?.result || ""))))
    .sort((a, b) => String(b.receivedDate).localeCompare(String(a.receivedDate)));
  const body = listShell(root, [dateRangeControl(siteState, renderSiteForms, "تاریخ ورود"),
    selectFilter("خدمت", [["all", "همه"], ["surgery", "جراحی"], ["ampoule", "آمپول"]], siteState.service, v => { siteState.service = v; renderSiteForms(); }),
    selectFilter("غربالگری آمپول", [["all", "همه"], ["ok", "واجد شرایط"], ["no", "واجد نیست"]], siteState.fit, v => { siteState.fit = v; renderSiteForms(); })], ["نام", "تاریخ", "منبع", "خدمت", "غربالگری", "کال‌سنتر مسئول", "وضعیت"]);
  for (const l of leads.slice(0, 400)) rowWith(body, person(l.personId), () => openOperatorLead(l, "websiteintake"), [jalaliText(l.receivedDate), l.source || "—", `${demo.services[l.service] || ""}${l.requestedTherapeutic ? " (درمانی)" : ""}`, l.screening ? `${l.screening.result}${l.screening.bmi ? ` · BMI ${faDigits(l.screening.bmi)}` : ""}` : "—", opLabel(l.owner), ccStatusTag(ccState(l))]);
  if (!leads.length) emptyRow(body, "لید سایتی در این بازه نیست. فایل فرم‌ها را بالا بارگذاری کنید.", 7);
}
document.addEventListener("clinic:view", e => { if (e.detail === "websiteintake") renderSiteForms(); });
