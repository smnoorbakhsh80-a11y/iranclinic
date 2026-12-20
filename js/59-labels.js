"use strict";
// نمایش کارشناسان کال‌سنتر با شماره به‌جای نام (درخواست مدیر): کال‌سنتر ۱ = خط ۰۹۲۰، کال‌سنتر ۲ = خط ۰۹۲۱، کال‌سنتر آمپول.
// فقط نمایش عوض می‌شود؛ مقدار ذخیره‌شده و تطبیق با شیت‌ها همان نام است. فقط متن «دقیقاً برابر» نام جایگزین می‌شود تا نام بیماران دست نخورد.
const opLabels = { "محسنی‌پور": "کال‌سنتر ۱", "محسنی پور": "کال‌سنتر ۱", "سلمانی": "کال‌سنتر ۲", "مسئول آمپول": "کال‌سنتر آمپول", "عبداللهی": "کال‌سنتر آمپول" };
const opLabel = name => opLabels[String(name || "").trim()] || name;
// فقط صفحهٔ باز بررسی می‌شود (نه همهٔ صفحه‌های پنهان)؛ با هر بار باز شدن صفحه هم یک بار اجرا می‌شود.
function relabelOperators(root = document.querySelector(".view.active") || document.querySelector("main")) {
  if (!root) return;
  for (const n of root.querySelectorAll("td, th, option, .tag, .bar-label, dd, strong")) {
    if (n.children.length) continue; const t = n.textContent.trim(); if (!opLabels[t]) continue;
    // گزینهٔ بدون value مقدارش را از متن می‌گیرد؛ پیش از عوض کردن متن، مقدار اصلی (نام کارشناس) ثابت می‌شود تا فیلتر خراب نشود.
    if (n.tagName === "OPTION" && !n.hasAttribute("value")) n.value = t;
    n.textContent = opLabels[t];
  }
  for (const n of root.querySelectorAll("td, p, span")) { if (n.children.length) continue; const t = n.textContent; if (/کال‌سنتر · (سلمانی|محسنی‌پور|محسنی پور|عبداللهی)/.test(t)) n.textContent = t.replace(/کال‌سنتر · (سلمانی|محسنی‌پور|محسنی پور|عبداللهی)/g, (_, x) => opLabel(x)); }
}
{
  const set = (sel, text) => { const n = document.querySelector(sel); if (n) n.textContent = text; };
  set('.nav-item[data-view="ccmohseni"] span:last-child', "ثبت لید کال‌سنتر ۱ (۰۹۲۰)"); set('.nav-item[data-view="ccsalmani"] span:last-child', "ثبت لید کال‌سنتر ۲ (۰۹۲۱)");
  set("#ccmohseni-title", "ثبت لید کال‌سنتر ۱ (۰۹۲۰)"); set("#ccsalmani-title", "ثبت لید کال‌سنتر ۲ (۰۹۲۱)");
  titles.ccmohseni = "ثبت لید کال‌سنتر ۱ (۰۹۲۰)"; titles.ccsalmani = "ثبت لید کال‌سنتر ۲ (۰۹۲۱)";
  const h = document.querySelector("#view-ampoulepool h2"); if (h) h.textContent = "لیدهای تقسیم‌شده آمپول";
  const s2 = document.querySelector("#saleswork-title"); if (s2) s2.textContent = "پیگیری";
  let pending = false; const run = () => { pending = false; relabelOperators(); };
  new MutationObserver(() => { if (!pending) { pending = true; requestAnimationFrame(run); } }).observe(document.querySelector("main"), { childList: true, subtree: true });
  run();
  document.addEventListener("clinic:view", () => requestAnimationFrame(() => relabelOperators()));
}
// نام بخش‌ها بدون نام مسئول (درخواست مدیر ۱۴۰۵/۰۹/۰۸): منو، عنوان صفحه، تب، سربرگ و مسیر صفحه. داده و نام بیماران دست نمی‌خورد.
const sectionRenames = [["ثبت لید خانم آمپول — عبداللهی", "ثبت لید آمپول"], ["تماس و پیگیری (قاسمی، درسا)", "تماس و پیگیری"], ["لیدهای اینستاگرام (ستایش)", "لیدهای اینستاگرام"], ["لیدهای ستایش", "لیدهای اینستاگرام"],
  ["لیدهای سایت (فاطمه)", "لیدهای سایت"], ["فرم‌های فاطمه", "فرم‌های سایت"], ["تبلیغات فاطمه", "ثبت تبلیغات"], ["پزشک‌ها و اتاق قوتی", "پزشک‌ها و هماهنگی عمل"], ["شیت قوتی", "شیت عمل"],
  ["مشاورهٔ مالی با آقای قوتی", "مشاورهٔ مالی عمل"], ["مشاورهٔ غیرحضوری با آقای قوتی", "مشاورهٔ غیرحضوری عمل"], ["بازگشت به آقای قوتی", "بازگشت به مشاورهٔ مالی"], ["آقای قوتی", "هماهنگی عمل"], ["اتاق قوتی", "هماهنگی عمل"], ["نمای ماهانهٔ قوتی", "نمای ماهانهٔ عمل"], ["اتاق عمل یا قوتی", "اتاق عمل یا هماهنگی عمل"]];
const renameSection = t => { let v = t; for (const [a, b] of sectionRenames) if (v.includes(a)) v = v.split(a).join(b); return v; };
for (const k of Object.keys(titles)) titles[k] = renameSection(titles[k]);
function renameSections(root = document) {
  for (const n of qsaIn(root, ".nav-item span, .nav-group-toggle span, [data-toggle-group], [data-toggle-group] span, h2, h3, legend, .bt-tab, #page-crumbs, #page-title, .booking-box span, summary, .cc-record-head small")) {
    for (const tn of n.childNodes) if (tn.nodeType === 3 && /قوتی|عبداللهی|قاسمی|درسا|ستایش|فاطمه/.test(tn.nodeValue)) { const v = renameSection(tn.nodeValue); if (v !== tn.nodeValue) tn.nodeValue = v; }
  }
}
{ let p = false; const run = () => { p = false; for (const r of liveRoots()) renameSections(r); }; renameSections(); document.addEventListener("clinic:view", () => requestAnimationFrame(run)); new MutationObserver(() => { if (!p) { p = true; requestAnimationFrame(run); } }).observe(document.body, { childList: true, subtree: true, characterData: true }); run(); }
