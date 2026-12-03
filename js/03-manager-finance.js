"use strict";
// ورود مدیر و داشبورد مالی.

const managerEntryButton = document.getElementById("manager-entry");
const managerNavButton = document.getElementById("manager-nav");
const managerLoginForm = document.getElementById("manager-login");
const managerLoginStatus = document.getElementById("manager-login-status");
const managerLoginSubmit = document.getElementById("manager-login-submit");
const financialDashboard = document.getElementById("financial-dashboard");
const financeAccessStatus = document.getElementById("finance-access-status");
const financeSourceStatus = document.getElementById("finance-source-status");
const financeOverview = document.getElementById("finance-overview");
const financeCenters = document.getElementById("finance-centers");
const financeSurgeryItems = document.getElementById("finance-surgery-items");
const financeBeautyIncome = document.getElementById("finance-beauty-income");
const financeBeautyIssues = document.getElementById("finance-beauty-issues");
const financeRefreshButton = document.getElementById("finance-refresh");
const managerLogoutButton = document.getElementById("manager-logout");
let managerAuthenticated = false;
let managerIdleTimer = null;
let lastManagerSessionCheck = 0;
const managerIdleTimeout = 30 * 60 * 1000;

function setManagerAccess(authenticated) {
  managerAuthenticated = authenticated;
  setCrmAccessState(authenticated);
  managerNavButton.hidden = !authenticated;
  managerLoginForm.hidden = authenticated;
  financialDashboard.hidden = !authenticated;
  managerEntryButton.textContent = authenticated ? "بخش مالی" : "ورود مدیر";
  financeAccessStatus.textContent = authenticated ? "نشست مدیر فعال است" : "ورود مدیر لازم است";
  if (managerIdleTimer) clearTimeout(managerIdleTimer);
  if (!authenticated) {
    financeOverview.replaceChildren();
    financeCenters.replaceChildren();
    financeSurgeryItems.replaceChildren();
    financeBeautyIncome.replaceChildren();
    return;
  }
  lastManagerSessionCheck = Date.now();
  managerIdleTimer = setTimeout(lockManagerView, managerIdleTimeout);
  if (pendingAnchor) requestAnimationFrame(scrollToPendingAnchor);
  if (location.hash === "#crm") loadCrmReports();
}

function lockManagerView() {
  setManagerAccess(false);
  managerLoginStatus.textContent = "نشست مالی پس از بی‌کاری قفل شد؛ برای ادامه دوباره وارد شوید.";
  managerLoginStatus.classList.add("warning");
}

async function checkManagerSession() {
  const response = await fetch("/api/manager/session", {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) throw new Error("وضعیت نشست مدیر بررسی نشد.");
  const session = await response.json();
  if (session.authenticated !== true) lockManagerView();
  else lastManagerSessionCheck = Date.now();
}

function registerManagerActivity() {
  if (!managerAuthenticated) return;
  if (managerIdleTimer) clearTimeout(managerIdleTimer);
  managerIdleTimer = setTimeout(lockManagerView, managerIdleTimeout);
  if (Date.now() - lastManagerSessionCheck > 5 * 60 * 1000) {
    checkManagerSession().catch((error) => {
      lockManagerView();
      managerLoginStatus.textContent = error instanceof Error
        ? error.message
        : "وضعیت نشست مدیر بررسی نشد؛ برای ادامه دوباره وارد شوید.";
      managerLoginStatus.classList.add("warning");
    });
  }
}

managerEntryButton.addEventListener("click", () => navigateToView("financial"));

managerLoginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  managerLoginSubmit.disabled = true;
  managerLoginStatus.classList.remove("warning");
  managerLoginStatus.textContent = "در حال بررسی رمز مدیریتی…";
  try {
    const response = await fetch("/api/manager/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ password: managerLoginForm.elements.password.value }),
      cache: "no-store",
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "ورود مدیر ناموفق بود.");
    managerLoginForm.reset();
    setManagerAccess(true);
    await loadFinance();
    scrollToPendingAnchor();
  } catch (error) {
    managerLoginStatus.textContent = error instanceof Error
      ? error.message
      : "ورود مدیر ناموفق بود؛ اتصال سرویس را بررسی کنید.";
    managerLoginStatus.classList.add("warning");
  } finally {
    managerLoginSubmit.disabled = false;
  }
});

function addTableCell(row, value, heading = false) {
  const cell = document.createElement(heading ? "th" : "td");
  cell.textContent = value;
  row.append(cell);
}

function renderFinance(data) {
  financeOverview.replaceChildren();
  financeCenters.replaceChildren();
  financeSurgeryItems.replaceChildren();
  financeBeautyIncome.replaceChildren();
  const pnl = data.profitAndLoss;
  for (let index = 0; index < pnl.periods.length; index += 1) {
    financeOverview.append(addDataCard(
      "سود و زیان",
      pnl.periods[index],
      [
        ["درآمد ناخالص", `${formatNumber(pnl.grossRevenue[index])} ریال`],
        ["درآمد خالص", `${formatNumber(pnl.netRevenue[index])} ریال`],
        ["سود عملیاتی", `${formatNumber(pnl.operatingProfit[index])} ریال`],
        ["حاشیه سود عملیاتی", `${formatPercent(pnl.operatingMargin[index])}٪`],
        ["تعداد عمل جراحی", formatNumber(pnl.operations[index])],
      ],
      data.sources[0].modifiedAt,
    ));
  }

  const table = document.createElement("table");
  table.className = "finance-table";
  const head = document.createElement("thead");
  const headerRow = document.createElement("tr");
  ["مرکز سود", "ماه", "درآمد خالص (ریال)", "سود عملیاتی (ریال)", "حاشیه سود"].forEach((value) =>
    addTableCell(headerRow, value, true),
  );
  head.append(headerRow);
  table.append(head);
  const body = document.createElement("tbody");
  for (const center of pnl.centers) {
    for (let index = 0; index < pnl.periods.length; index += 1) {
      const row = document.createElement("tr");
      [
        center.name,
        pnl.periods[index],
        formatNumber(center.netRevenue[index]),
        formatNumber(center.operatingProfit[index]),
        `${formatPercent(center.monthlyMargins[index])}٪`,
      ].forEach((value) => addTableCell(row, value));
      body.append(row);
    }
  }
  table.append(body);
  financeCenters.append(table);

  const items = data.surgeryItems;
  financeSurgeryItems.append(addDataCard(
    "اقلام و واریزی جراحی",
    `${items.period.from} تا ${items.period.to}`,
    [
      ["تعداد عمل", formatNumber(items.operations)],
      ["واریزی کل", `${formatNumber(items.depositsToman)} تومان`],
      ["درآمد اتاق عمل", `${formatNumber(items.operatingRoomToman)} تومان`],
      ["درآمد تجهیزات", `${formatNumber(items.equipmentToman)} تومان`],
    ],
    data.sources[1].modifiedAt,
  ));

  for (const month of data.beautyIncome.months) {
    financeBeautyIncome.append(addDataCard(
      "درآمد زیبایی",
      month.month,
      [
        ["تعداد خدمت", formatNumber(month.services)],
        ["فروش", `${formatNumber(month.sales)} تومان`],
        ["قیمت خرید", `${formatNumber(month.purchaseCost)} تومان`],
        ["سود", month.profit == null ? "خطای فرمول" : `${formatNumber(month.profit)} تومان`],
      ],
      data.sources[2].modifiedAt,
    ));
  }

  // تاریخ به‌روزرسانی هر منبع یادداشت است، نه هشدار قرمز (فایل‌های ماه بسته‌شده عمداً تغییر نمی‌کنند). ایرادهای زیبایی فقط در بخش خودش.
  const ages = data.sources.map(source => `${source.file} (${new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeZone: "Asia/Tehran" }).format(new Date(source.modifiedAt))})`);
  financeSourceStatus.textContent = `منابع و آخرین به‌روزرسانی: ${ages.join("، ")}.`;
  financeSourceStatus.classList.remove("warning");
  financeBeautyIssues.textContent = data.beautyIncome.issues.join(" ");
  financeBeautyIssues.classList.toggle("warning", data.beautyIncome.issues.length > 0);
}

async function loadFinance() {
  if (!managerAuthenticated) return;
  financeRefreshButton.disabled = true;
  financeSourceStatus.textContent = "در حال خواندن خلاصه‌های مالی مجاز…";
  try {
    const response = await fetch("/api/finance", {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    const payload = await response.json();
    if (response.status === 401) {
      setManagerAccess(false);
      managerLoginStatus.textContent = "نشست منقضی شده است؛ دوباره وارد شوید.";
      managerLoginStatus.classList.add("warning");
      return;
    }
    if (!response.ok) throw new Error(payload.error || "خواندن خلاصه‌های مالی ناموفق بود.");
    renderFinance(payload);
  } catch (error) {
    financeSourceStatus.textContent = error instanceof Error
      ? error.message
      : "خواندن خلاصه‌های مالی ناموفق بود.";
    financeSourceStatus.classList.add("warning");
  } finally {
    financeRefreshButton.disabled = false;
  }
}

async function logoutManager() {
  managerLogoutButton.disabled = true;
  try {
    const response = await fetch("/api/manager/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({}),
      cache: "no-store",
    });
    if (!response.ok) throw new Error("خروج امن از بخش مالی تأیید نشد.");
  } catch (error) {
    managerLoginStatus.textContent = error instanceof Error
      ? error.message
      : "خروج از بخش مالی ناموفق بود.";
    managerLoginStatus.classList.add("warning");
  } finally {
    setManagerAccess(false);
    managerLogoutButton.disabled = false;
    navigateToView("overview");
  }
}

financeRefreshButton.addEventListener("click", loadFinance);
managerLogoutButton.addEventListener("click", logoutManager);
document.addEventListener("pointerdown", registerManagerActivity);
document.addEventListener("keydown", registerManagerActivity);

async function restoreManagerSession() {
  try {
    const response = await fetch("/api/manager/session", {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) throw new Error("وضعیت ورود مدیر بررسی نشد.");
    const session = await response.json();
    setManagerAccess(session.authenticated === true);
    if (session.authenticated && location.hash === "#financial") loadFinance();
  } catch (error) {
    setManagerAccess(false);
    managerLoginStatus.textContent = error instanceof Error
      ? error.message
      : "وضعیت ورود مدیر بررسی نشد.";
    managerLoginStatus.classList.add("warning");
  }
}

restoreManagerSession();
