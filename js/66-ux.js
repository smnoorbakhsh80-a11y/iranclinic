"use strict";
// راحتی کار: انتخاب تاریخ با تقویم (کلیک روی هر فیلد تاریخ)، و نوشتن کوتاه تاریخ: «۷» (این ماه)، «۹/۷» (۷ آذر امسال)، «۷ آذر»، «۱۴۰۵.۹.۷».
const JALALI_MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
parseSheetDate = (orig => text => {
  let v = normalizeDigits(String(text ?? "").trim()); if (!v) return orig(v);
  const [cy, cm] = sheetDate(todayISO).split("/").map(Number);
  const named = JALALI_MONTHS.findIndex(m => v.includes(m));
  if (named >= 0) { const nums = v.replace(JALALI_MONTHS[named], " ").match(/\d+/g) || []; const day = nums.find(n => Number(n) <= 31), year = nums.find(n => n.length === 4) || cy; v = `${year}/${named + 1}/${day || 1}`; }
  v = v.replace(/[.\-\s]+/g, "/");
  const parts = v.split("/").filter(Boolean);
  if (parts.length === 1 && /^\d{1,2}$/.test(parts[0])) v = `${cy}/${cm}/${parts[0]}`;
  else if (parts.length === 2 && parts.every(p => /^\d{1,2}$/.test(p))) v = `${cy}/${parts[0]}/${parts[1]}`; // «۹/۷» = ۷ آذر امسال
  else if (parts.length === 3 && parts[0].length !== 4 && parts[2].length === 4) v = `${parts[2]}/${parts[1]}/${parts[0]}`;
  return orig(v);
})(parseSheetDate);

// تقویم کوچک کنار هر فیلد تاریخ شمسی (فیلدهایی که نمونهٔ ۱۴۰۵/… یا خالی = ۴۸ ساعت دارند)
const DATE_WORDS = /تاریخ|موعد|سررسید|نوبت عمل|روز عمل|تولد/, NOT_DATE = /ساعت|زمان تماس|مبلغ|تعداد|شماره|کد/;
const isDateField = t => { if (!(t instanceof HTMLInputElement) || t.readOnly || t.disabled || !["text", "search", ""].includes(t.type)) return false; if (t.dataset.date === "1") return true; if (t.dataset.date === "0") return false;
  const lbl = [t.getAttribute("aria-label"), t.dataset.field, t.placeholder, t.closest("label")?.querySelector("span")?.textContent, t.closest(".bt-field")?.querySelector(":scope > span")?.textContent, t.closest("label")?.firstChild?.textContent].filter(Boolean).join(" ");
  if (/^(۱۴۰|140)\d?[\/]/.test(t.placeholder || "") || /خالی = ۴۸/.test(t.placeholder || "") || /^[۰-۹0-9]{4}\/[۰-۹0-9]{1,2}\/[۰-۹0-9]{1,2}$/.test(normalizeDigits(t.value || "").trim())) return !NOT_DATE.test(lbl.replace(/تاریخ/g, ""));
  return DATE_WORDS.test(lbl) && !NOT_DATE.test(lbl.replace(/تاریخ[^ ]*/g, "")); };
let pickerBox = null, pickerFor = null, pickerMonth = null;
function closePicker() { pickerBox?.remove(); pickerBox = null; pickerFor = null; }
function drawPicker() {
  if (!pickerBox || !pickerFor) return; pickerBox.replaceChildren();
  const head = el("div", undefined, "jp-head"), prev = action("‹", () => { pickerMonth = jalaliMonthStart(addDays(pickerMonth, -1)); drawPicker(); }, "jp-nav"), next = action("›", () => { pickerMonth = jalaliMonthStart(addDays(pickerMonth, 32)); drawPicker(); }, "jp-nav");
  prev.setAttribute("aria-label", "ماه قبل"); next.setAttribute("aria-label", "ماه بعد");
  head.append(next, el("strong", jalaliMonthName(pickerMonth)), prev); pickerBox.append(head);
  const grid = el("div", undefined, "jp-grid"); for (const w of ["ش", "ی", "د", "س", "چ", "پ", "ج"]) grid.append(el("span", w, "jp-wd"));
  const days = jalaliMonthDays(pickerMonth); for (let i = 0; i < persianWeekday(days[0]); i++) grid.append(el("span", ""));
  let cur = ""; try { cur = parseSheetDate(pickerFor.value); } catch {}
  for (const d of days) { const b = action(faDigits(Number(sheetDate(d).slice(8))), () => { pickerFor.value = sheetDate(d); pickerFor.dispatchEvent(new Event("input", { bubbles: true })); pickerFor.dispatchEvent(new Event("change", { bubbles: true })); closePicker(); }, `jp-day${d === todayISO ? " today" : ""}${d === cur ? " selected" : ""}`); grid.append(b); }
  pickerBox.append(grid, action("امروز", () => { pickerFor.value = sheetDate(todayISO); pickerFor.dispatchEvent(new Event("change", { bubbles: true })); closePicker(); }, "text-button jp-today"));
}
function showDatePicker(e) {
  const t = e.target; if (!isDateField(t)) { if (pickerBox && !pickerBox.contains(t)) closePicker(); return; }
  if (pickerFor === t || !t.isConnected) return; closePicker(); pickerFor = t;
  let base = todayISO; try { base = parseSheetDate(t.value) || todayISO; } catch {} pickerMonth = jalaliMonthStart(base);
  pickerBox = el("div", undefined, "jalali-picker"); pickerBox.setAttribute("role", "dialog"); pickerBox.setAttribute("aria-label", "انتخاب تاریخ");
  (t.closest("dialog[open]") || document.body).append(pickerBox); const r = t.getBoundingClientRect(); pickerBox.style.top = `${scrollY + r.bottom + 4}px`; pickerBox.style.left = `${Math.max(8, Math.min(innerWidth - 268, scrollX + r.right - 260))}px`;
  drawPicker();
  const height = pickerBox.getBoundingClientRect().height;
  pickerBox.style.position = "fixed";
  pickerBox.style.top = Math.max(4, Math.min(innerHeight - height - 4, r.bottom + 4)) + "px";
  pickerBox.style.left = Math.max(4, Math.min(innerWidth - 268, r.right - 260)) + "px";
}
document.addEventListener("focusin", showDatePicker);
document.addEventListener("click", e => { if (isDateField(e.target)) showDatePicker(e); });
document.addEventListener("mousedown", e => { if (pickerBox && !pickerBox.contains(e.target) && e.target !== pickerFor) closePicker(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") closePicker(); });
// فیلدهای تاریخ میلادی مرورگر (type=date) ← کادر شمسی با تقویم؛ مقدار ISO در همان فیلد پنهان می‌ماند تا کد قبلی بدون تغییر کار کند.
function jalaliShim(native) { if (native.dataset.shim) return; native.dataset.shim = "1"; const box = document.createElement("input"); box.type = "text"; box.inputMode = "numeric"; box.dataset.date = "1"; box.placeholder = "۱۴۰۵/۰۹/۱۵"; box.setAttribute("aria-label", native.getAttribute("aria-label") || native.closest("label")?.firstChild?.textContent?.trim() || "تاریخ");
  const fromNative = () => { try { box.value = native.value ? sheetDate(native.value) : ""; } catch { box.value = ""; } };
  box.addEventListener("change", () => { try { const iso = box.value.trim() ? parseSheetDate(box.value) : ""; if (native.value !== iso) { native.value = iso; native.dispatchEvent(new Event("input", { bubbles: true })); native.dispatchEvent(new Event("change", { bubbles: true })); } box.removeAttribute("aria-invalid"); } catch { box.setAttribute("aria-invalid", "true"); } });
  if (native.required) { native.required = false; box.required = true; } // فیلد پنهانِ اجباری جلوی ثبت فرم را بی‌صدا می‌گیرد
  native.addEventListener("change", fromNative); native.hidden = true; native.after(box); fromNative();
  const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value"); Object.defineProperty(native, "value", { get() { return d.get.call(this); }, set(v) { d.set.call(this, v); try { box.value = v ? sheetDate(v) : ""; } catch {} } }); }
document.querySelectorAll('input[type="date"]').forEach(jalaliShim);
