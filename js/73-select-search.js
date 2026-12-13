"use strict";
// فهرست‌های کشویی بلند (۱۰ گزینه و بیشتر) قابل جست‌وجو: کنار فهرست یک کادر کوچک «جست‌وجو» می‌آید؛ با تایپ، گزینه‌ها محدود می‌شوند
// و Enter اولین گزینهٔ پیدا شده را انتخاب می‌کند (یا از خود فهرست، که حالا فقط گزینه‌های پیدا شده را دارد). خود فهرست کشویی همان می‌ماند.
const ssNorm = v => normalizeDigits(String(v || "")).replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[‌\s]+/g, " ").trim().toLowerCase();
function attachSelectSearch(sel) {
  if (sel.dataset.search || sel.multiple || sel.hidden || (sel.options.length < 10 && !sel.dataset.searchable) || (!sel.closest("label") && !sel.dataset.searchable) || sel.closest(".jalali-picker, .data-tools, .minutes-row, header, .topbar, .app-header, .internal-me, .list-filters")) return;
  sel.dataset.search = "1";
  const box = el("input", undefined, "select-search"); box.type = "search"; box.placeholder = "جست‌وجو در فهرست…"; box.setAttribute("aria-label", `جست‌وجو در ${sel.getAttribute("aria-label") || sel.closest("label")?.querySelector("span")?.textContent || "فهرست"}`);
  sel.after(box); box.hidden = true;
  // کادر جست‌وجو فقط وقتی فهرست انتخاب شده دیده می‌شود (فرم شلوغ نشود).
  const show = () => { box.hidden = false; }, hide = () => setTimeout(() => { if (document.activeElement !== box && document.activeElement !== sel && !box.value) box.hidden = true; }, 150);
  sel.addEventListener("focus", show); sel.addEventListener("blur", hide); box.addEventListener("blur", hide);
  const apply = () => { const q = ssNorm(box.value); let first = null; for (const o of sel.options) { const hit = !q || !o.value || ssNorm(o.textContent).includes(q); o.hidden = !hit; if (hit && o.value && !first) first = o; } return first; };
  box.addEventListener("input", apply);
  box.addEventListener("keydown", e => { if (e.key !== "Enter") return; e.preventDefault(); const f = apply(); if (f) { sel.value = f.value; sel.dispatchEvent(new Event("change", { bubbles: true })); box.value = ""; apply(); sel.focus(); } });
  new MutationObserver(() => { if (box.value) apply(); }).observe(sel, { childList: true });
}
const ssScan = root => { for (const s of root.querySelectorAll ? root.querySelectorAll("select") : []) attachSelectSearch(s); };
new MutationObserver(ms => { for (const m of ms) { if (m.target.tagName === "SELECT") attachSelectSearch(m.target); for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.tagName === "SELECT") attachSelectSearch(n); else ssScan(n); } } }).observe(document.documentElement, { childList: true, subtree: true });
document.addEventListener("DOMContentLoaded", () => ssScan(document));
