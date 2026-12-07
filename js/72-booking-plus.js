"use strict";
// نوبت‌دهی: «نام ثبت‌کننده» فهرست کشویی همهٔ افراد همان بخش (نه یک نام پیش‌فرض)؛ بخش‌های بیشتر برای ثبت‌کننده.
{
  const origin = byId("booking-origin"), old = byId("booking-registrar");
  if (origin && old && old.tagName === "INPUT") {
    for (const [v, t] of [["room", "اتاق قوتی"], ["beauty", "زیبایی"], ["nutrition", "تغذیه"]]) if (![...origin.options].some(o => o.value === v)) { const o = el("option", t); o.value = v; origin.append(o); }
    const sel = el("select"); sel.id = "booking-registrar"; sel.required = true; sel.setAttribute("aria-label", "نام ثبت‌کننده"); old.replaceWith(sel);
    const fill = keep => { const unit = origin.value, people = staff.filter(s => s.unit === unit).map(s => s.name), mine = typeof staffName === "function" && internal?.me ? staffName(internal.me) : ""; const prev = keep ?? sel.value;
      options(sel, [{ id: "", name: "انتخاب کنید" }, ...[...new Set([...people, ...(prev && !people.includes(prev) ? [prev] : [])])].map(n => ({ id: n, name: n }))], people.includes(mine) ? mine : prev && [...sel.options].some(o => o.value === prev) ? prev : ""); };
    // مقدارگذاری کدهای قدیمی (value = نامی خارج از فهرست) هم کار کند
    Object.defineProperty(sel, "readOnly", { set() {}, get() { return false; } });
    origin.addEventListener("change", () => fill(""));
    const setValue = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
    Object.defineProperty(sel, "value", { get() { return setValue.get.call(this); }, set(v) { if (typeof session !== "undefined" && session.user) v = session.user.name; else if (/آزمایشی$/.test(v || "") && !session?.demo) v = ""; if (v && ![...this.options].some(o => o.value === v)) fill(v); setValue.set.call(this, v || ""); } });
    document.addEventListener("clinic:view", e => { if (e.detail === "appointments" && session.user) { sel.value = session.user.name; sel.disabled = true; } });
    fill("");
  }
}
// نمایش ساعت‌های چند روز انتخاب‌شده زیر هم (هر روز بخش خودش؛ کلیک روی ساعت خالی همان روز را رزرو می‌کند).
renderBookingDay = (orig => function () {
  const days = bookingState.days; if (!days || days.length < 2) return orig();
  const root = byId("booking-day"), keep = bookingState.day, parts = [];
  for (const d of days) { bookingState.day = d; byId("demo-date").value = d; orig(); const sec = el("section", undefined, "booking-day-part"); sec.append(...root.childNodes); parts.push(sec); }
  bookingState.day = keep; byId("demo-date").value = keep;
  // ماه کامل: هر روز یک کارت فشرده کنار هم (نه یک ستون بلند)
  const wrap = el("div", undefined, `booking-days${days.length > 6 ? " booking-month" : ""}`); wrap.append(...parts);
  root.replaceChildren(el("p", `${faDigits(days.length)} روز · ${faDigits(parts.reduce((n, p) => n + p.querySelectorAll(".slot.booked").length, 0))} نوبت ثبت‌شده و ${faDigits(parts.reduce((n, p) => n + p.querySelectorAll(".slot.empty").length, 0))} ساعت خالی`, "muted"), wrap);
})(renderBookingDay);
// تقویم ماه نوبت‌دهی کلینیک مثل تقویم بیمارستان: هر روز نوبت‌هایش (ساعت و نام) را نشان می‌دهد؛ کلیک روی نام = پروندهٔ بیمار، کلیک روی روز = ساعت‌های همان روز.
renderBookingCalendar = (orig => function () {
  orig(); const root = byId("booking-calendar"); root.closest(".booking-layout")?.classList.add("booking-layout-month");
  for (const cell of root.querySelectorAll(".calendar-day[data-day]")) {
    const day = cell.dataset.day, list = demo.state.appointments.filter(a => a.date === day && a.status !== "cancelled" && matchesBookingFilters(a) && (!bookingState.category || appointmentCategory(a) === bookingState.category)).sort((x, y) => String(x.time).localeCompare(String(y.time)));
    cell.querySelector("small")?.remove(); if (!list.length) continue;
    const box = el("span", undefined, "bk-cal-list");
    for (const a of list.slice(0, 4)) { const it = el("span", `${faDigits(a.time || "")} ${person(a.personId)}`, `bk-cal-item bk-${appointmentCategory(a)}${a.status === "arrived" ? " arrived" : a.status === "no_show" ? " noshow" : ""}`); it.setAttribute("role", "button"); it.tabIndex = 0;
      const go = ev => { ev.stopPropagation(); const c = demo.state.cases.find(x => x.id === a.caseId) || demo.state.cases.filter(x => x.personId === a.personId).at(-1); if (c) openCase(c.id); else { bookingState.day = day; byId("demo-date").value = day; renderBooking(); } };
      it.addEventListener("click", go); it.addEventListener("keydown", ev => { if (ev.key === "Enter") go(ev); }); box.append(it); }
    if (list.length > 4) box.append(el("span", `و ${faDigits(list.length - 4)} نوبت دیگر`, "bk-cal-more"));
    cell.append(box);
  }
})(renderBookingCalendar);
