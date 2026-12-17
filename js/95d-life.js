"use strict";
// دور ۴ — لایهٔ «زنده و آرام»: رنگ ملایم هر بخش، ورود نرم کارت‌ها، شمارش عددها، تصویر کوچک حالت خالی.
// فقط ظاهر است؛ منطق صفحه‌ها دست نمی‌خورد. با «کاهش حرکت» سیستم یا مرورگر خودکار (آزمون‌ها) حرکت خاموش است.

const LIFE_CALM = matchMedia("(prefers-reduced-motion: reduce)").matches || navigator.webdriver === true;
if (LIFE_CALM) document.documentElement.classList.add("life-calm");

// رنگ بخش فعال روی html نشانده می‌شود تا زبانه‌ها، عنوان و دکمه‌های فرعی همان رنگ را بگیرند.
function lifeMarkHub(view) {
  const h = view && typeof hubOf === "function" ? hubOf(view) : null;
  document.documentElement.dataset.hub = h?.id || "";
}

// ورود نرم: فقط وقتی صفحه عوض می‌شود (نه با هر بازسازی فهرست هنگام تایپ)
let lifeEnterTimer = 0;
function lifeEnter(view) {
  const root = byId(`view-${view}`); if (!root || LIFE_CALM) return;
  // بدون خواندن اندازه (که کل صفحه را دوباره می‌چیند): کلاس در قاب بعدی دوباره گذاشته می‌شود.
  root.classList.remove("life-enter"); requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("life-enter")));
  clearTimeout(lifeEnterTimer); lifeEnterTimer = setTimeout(() => root.classList.remove("life-enter"), 900);
  setTimeout(() => lifeCount(root), 30);
}

// شمارش عددها از صفر تا مقدار (رقم فارسی و جداکنندهٔ هزارگان حفظ می‌شود)
const FA = "۰۱۲۳۴۵۶۷۸۹";
const lifeToEn = s => String(s).replace(/[۰-۹]/g, d => FA.indexOf(d)).replace(/[٬,]/g, "");
function lifeCount(root) {
  // متن واقعی عدد هرگز عوض نمی‌شود؛ شمارش فقط روی آن کشیده می‌شود (شمارندهٔ CSS با رقم فارسی) و بعد برداشته می‌شود.
  if (LIFE_CALM) return;
  const sel = ".demo-metric strong, .desk-stat strong, .desk-n, .desk-hello-num, .dash-val, .lq-card strong, .ov-num, .dec-n, .kpi-n, .m-cards strong, .summary-card strong, .mk-step b";
  for (const n of root.querySelectorAll(sel)) {
    if (n.dataset.counted || n.children.length) continue;
    const raw = n.textContent.trim(); if (!/^[۰-۹0-9][۰-۹0-9٬,]*$/.test(raw)) continue;
    const to = Number(lifeToEn(raw)); if (!Number.isFinite(to) || to < 2 || to > 2e9) continue;
    n.dataset.counted = "1"; n.style.setProperty("--life-to", String(to)); n.style.setProperty("--life-c", getComputedStyle(n).color);
    n.style.setProperty("--life-d", `${Math.min(900, 380 + String(to).length * 60)}ms`);
    n.classList.add("life-counting"); n.addEventListener("animationend", () => n.classList.remove("life-counting"), { once: true });
    setTimeout(() => n.classList.remove("life-counting"), 1200);
  }
}

// حالت خالی: یک تصویر کوچک آرام بالای جملهٔ «چیزی نیست»
function lifeEmpty(root = document) {
  for (const c of root.querySelectorAll("td.bt-empty, .desk-none, .empty-state")) {
    if (c.querySelector(".life-empty-art")) continue;
    const art = el("span", undefined, "life-empty-art"); art.setAttribute("aria-hidden", "true");
    c.prepend(art);
  }
}

document.addEventListener("clinic:view", e => { lifeMarkHub(e.detail); lifeEnter(e.detail); setTimeout(() => lifeEmpty(byId(`view-${e.detail}`) || document), 60); });
new MutationObserver(muts => { if (muts.some(m => m.addedNodes.length)) { clearTimeout(lifeEmpty.t); lifeEmpty.t = setTimeout(() => lifeEmpty(document.querySelector(".view.active") || document), 80); } })
  .observe(document.querySelector(".main-content") || document.body, { childList: true, subtree: true });
setTimeout(() => { const v = document.querySelector(".view.active")?.id?.slice(5); lifeMarkHub(v); lifeEmpty(); }, 200);
