"use strict";
// نمای کلی (کارت‌های ماه)، شاخص‌های تجمیعی، داشبورد زیبایی، سفر بیمار و تبلیغات، بنچمارک، گزارش CRM.

const refreshButton = document.getElementById("refresh-data");
const dataMessage = document.getElementById("data-message");
const dataCards = document.getElementById("live-data-cards");
const updatedLabel = document.getElementById("data-updated");
const connectionLabel = document.getElementById("connection-label");
const connectionDot = document.getElementById("connection-dot");
const syncStatus = document.getElementById("sync-status");
const numberFormat = new Intl.NumberFormat("fa-IR");

function formatNumber(value) {
  return value == null ? "—" : numberFormat.format(value);
}

function formatUpdated(value) {
  return new Intl.DateTimeFormat("fa-IR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function jalaliOrdinal(dateText) {
  const match = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(dateText || "");
  if (!match) return null;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (month < 1 || month > 12 || day < 1 || day > (month <= 6 ? 31 : 30)) return null;
  const before = month <= 7 ? (month - 1) * 31 : 186 + (month - 7) * 30;
  return year * 365 + before + day;
}

function currentTehranJalaliOrdinal() {
  const parts = new Intl.DateTimeFormat("en-u-ca-persian-nu-latn", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const month = Number(values.month);
  const day = Number(values.day);
  const year = Number(values.year);
  const before = month <= 7 ? (month - 1) * 31 : 186 + (month - 7) * 30;
  return year * 365 + before + day;
}

function addMetric(container, label, value) {
  const metric = document.createElement("div");
  metric.className = "live-metric";
  const name = document.createElement("span");
  name.textContent = label;
  const amount = document.createElement("strong");
  amount.textContent = value;
  metric.append(name, amount);
  container.append(metric);
}

function addDataCard(titleText, periodText, metrics, modifiedAt) {
  const card = document.createElement("article");
  card.className = "panel live-data-card";
  const heading = document.createElement("div");
  heading.className = "live-card-heading";
  const titleElement = document.createElement("h3");
  titleElement.textContent = titleText;
  const period = document.createElement("span");
  period.className = "tag neutral";
  period.textContent = periodText;
  heading.append(titleElement, period);
  card.append(heading);
  const metricGrid = document.createElement("div");
  metricGrid.className = "live-metrics";
  for (const [label, value] of metrics) {
    addMetric(metricGrid, label, value);
  }
  card.append(metricGrid);
  const source = document.createElement("p");
  source.className = "live-source";
  source.textContent = `آخرین تغییر فایل: ${formatUpdated(modifiedAt)}`;
  card.append(source);
  return card;
}

function renderDashboard(data) {
  dataCards.replaceChildren();
  const warnings = [];
  const freshnessLimitMs = 2 * 24 * 60 * 60 * 1000;
  for (const [label, modifiedAt] of [
    ["فایل کال‌سنتر", data.callCenter.modifiedAt],
    ["فایل پشتیبانی", data.support.modifiedAt],
    ["فایل جراحی", data.surgery.modifiedAt],
  ]) {
    if (Date.now() - new Date(modifiedAt).getTime() > freshnessLimitMs) {
      warnings.push(`${label} بیش از دو روز است به‌روزرسانی نشده.`);
    }
  }
  const week = data.callCenter.windows.thisWeek;
  const month = data.callCenter.windows.monthToDate;
  const mature = data.callCenter.windows.matureCohort30to60daysAgo;
  renderOverviewCards(data.overview, month.leads, "شیت‌های همگام‌شده");
  dataCards.append(
    addDataCard("کال‌سنتر", "۷ روز اخیر", [
      ["لید", formatNumber(week.leads)],
      ["نوبت", formatNumber(week.appt)],
      ["حضور", formatNumber(week.attend)],
      ["عملِ منتسب به گروه لید", formatNumber(week.operated)],
    ], data.callCenter.modifiedAt),
    addDataCard("کال‌سنتر", "از ابتدای ماه تا امروز", [
      ["لید", formatNumber(month.leads)],
      ["نوبت", formatNumber(month.appt)],
      ["حضور", formatNumber(month.attend)],
      ["عملِ منتسب به گروه لید", formatNumber(month.operated)],
      ["تبدیل نهایی گروه ۳۰ تا ۶۰ روزه", `${formatNumber(mature.pct.operatedOfLeads)}٪`],
    ], data.callCenter.modifiedAt),
    addDataCard("پشتیبانی", `${data.support.period.from} تا ${data.support.period.to}`, [
      ["کل تماس‌های ثبت‌شده", formatNumber(data.support.totalCalls)],
      ["ارجاع اورژانسی", formatNumber(data.support.urgentReferrals)],
      ["نارضایتی یا اعتراض", formatNumber(data.support.complaints)],
      ["دارای یادداشت پیگیری", `${formatNumber(data.support.followupNotePct)}٪`],
    ], data.support.modifiedAt),
    addDataCard("اتاق عمل", `ماه جاری: ${data.surgery.currentPeriod}`, [
      ["عمل ثبت‌شده در ماه جاری", formatNumber(data.surgery.currentTotalOperations)],
      ["حضوری", formatNumber(data.surgery.currentInPerson)],
      ["آنلاین", formatNumber(data.surgery.currentOnline)],
      ["عدد تب تجمیعی روی دوره‌ی انتخابی", `${data.surgery.period}: ${formatNumber(data.surgery.totalOperations)}`],
    ], data.surgery.modifiedAt),
  );
  const todayOrdinal = currentTehranJalaliOrdinal();
  const latestLeadOrdinal = jalaliOrdinal(data.callCenter.latestLeadDate);
  const supportEndOrdinal = jalaliOrdinal(data.support.period.to);
  if (latestLeadOrdinal != null && todayOrdinal - latestLeadOrdinal > 2) {
    warnings.push(`آخرین لید مربوط به ${data.callCenter.latestLeadDate} است و داده‌ی لید بیش از دو روز به‌روز نشده.`);
  }
  if (supportEndOrdinal != null && todayOrdinal - supportEndOrdinal > 2) {
    warnings.push(`بازه‌ی داشبورد پشتیبانی در ${data.support.period.to} تمام شده و از دو روز قبل قدیمی‌تر است.`);
  }
  if (data.callCenter.latestLeadDate == null) {
    warnings.push("در خروجی کال‌سنتر تاریخ لید معتبری پیدا نشد؛ پیش از نتیجه‌گیری، داده بررسی شود.");
  }
  if (data.surgery.period !== data.surgery.currentPeriod) {
    warnings.push(`تب تجمیعی جراحی روی ${data.surgery.period} تنظیم است؛ عدد ماه جاری جداگانه محاسبه شده.`);
  }
  if (data.surgery.unassignedOperations > 0) {
    warnings.push(`${formatNumber(data.surgery.unassignedOperations)} ردیف با وضعیت «عمل شده» ماه نوبت معتبر ندارند و در جمع ماهانه وارد نشده‌اند.`);
  }
  const statusNote = `آخرین تاریخ لید: ${data.callCenter.latestLeadDate || "نامشخص"}. عدد عمل ماه جاری از همان فرمول تب تجمیعی (وضعیت «عمل شده» و ماه «نوبت عمل») محاسبه شده؛ تاریخ مستقل انجام عمل در ردیف‌های خام وجود ندارد. این آمار از عمل‌های منتسب به گروه تاریخ لید جداست.`;
  dataMessage.textContent = warnings.length
    ? `${warnings.join(" ")} ${statusNote}`
    : statusNote;
  dataMessage.classList.toggle("warning", warnings.length > 0);
  updatedLabel.textContent = `دریافت از فایل‌های محلی: ${formatUpdated(data.generatedAt)}. این اتصال از خروجی همگام‌شده می‌خواند، نه مستقیماً از گوگل.`;
  connectionLabel.textContent = "اتصال محلی برقرار";
  connectionDot.classList.add("connected");
  syncStatus.textContent = "خروجی‌های محلی خوانده شد";
  syncStatus.classList.remove("neutral");
  syncStatus.classList.add("success");
}

const beautyDashboardRefresh = document.getElementById("refresh-beauty-dashboard");
const beautyDashboardStatus = document.getElementById("beauty-dashboard-status");
const beautyDashboardMetrics = document.getElementById("beauty-dashboard-metrics");

function renderBeautyDashboard(data) {
  const metrics = data.metrics;
  beautyDashboardMetrics.replaceChildren(addDataCard(
    "قیف فروش زیبایی",
    "خلاصه‌ی تجمیعی",
    [
      ["کل تماس ثبت‌شده", formatNumber(metrics.registeredContacts)],
      ["تماس برقرار", `${formatNumber(metrics.connectedContacts)} (${formatNumber(metrics.connectedRate)}٪)`],
      ["رزرو نوبت", `${formatNumber(metrics.bookings)} (${formatNumber(metrics.bookingRateOfConnected)}٪ از تماس‌های برقرار)`],
      ["حضور", formatNumber(metrics.attended)],
      ["حضور از نوبت‌های تعیین‌تکلیف‌شده", `${formatNumber(metrics.attendanceRateOfResolvedBookings)}٪`],
      ["نوبت باز؛ وضعیت حضور ثبت نشده", formatNumber(metrics.openBookings)],
      ["عدم مراجعه یا لغو", formatNumber(metrics.missedOrCancelled)],
    ],
    data.modifiedAt,
  ));

  const modifiedAt = new Date(data.modifiedAt);
  const stale = Number.isNaN(modifiedAt.getTime())
    || Date.now() - modifiedAt.getTime() > 2 * 24 * 60 * 60 * 1000;
  beautyDashboardStatus.textContent = stale
    ? `خروجی فایل زیبایی قدیمی است یا زمان آن معتبر نیست (${formatUpdated(data.modifiedAt)}).`
    : `آمار از تب تجمیعی داشبورد زیبایی خوانده شد؛ آخرین تغییر فایل: ${formatUpdated(data.modifiedAt)}. یازده نوبت باز جدا از نوبت‌های تعیین‌تکلیف‌شده‌اند.`;
  beautyDashboardStatus.classList.toggle("warning", stale);
}

async function loadBeautyDashboard() {
  if (!beautyDashboardRefresh) return;
  beautyDashboardRefresh.disabled = true;
  beautyDashboardStatus.textContent = "در حال خواندن خروجی محلی داشبورد زیبایی…";
  beautyDashboardStatus.classList.remove("warning");
  try {
    const response = await fetch("/api/beauty", {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "خواندن داشبورد زیبایی ناموفق بود.");
    renderBeautyDashboard(payload);
  } catch (error) {
    beautyDashboardMetrics.replaceChildren();
    beautyDashboardStatus.textContent = error instanceof Error
      ? `${error.message} پس از همگام‌سازی Google Drive دوباره تلاش کنید.`
      : "خواندن داشبورد زیبایی ناموفق بود؛ پس از همگام‌سازی دوباره تلاش کنید.";
    beautyDashboardStatus.classList.add("warning");
  } finally {
    beautyDashboardRefresh.disabled = false;
  }
}

// Month at a glance: operations by kind against targets, pending obesity bookings, ampoule visits and new leads.
// Targets come only from the manager's goals file; an empty target is shown as «هدف ثبت نشده», never guessed.
function renderOverviewCards(o, leads, sourceLabel) {
  const root = document.getElementById("overview-cards");
  if (!root) return;
  root.replaceChildren();
  if (!o || o.error) {
    const p = document.createElement("p"); p.className = "data-message warning"; p.textContent = o?.error || "اطلاعات ماه خوانده نشد."; root.append(p); return;
  }
  const t = o.targets || {};
  const fmt = n => n == null ? "—" : new Intl.NumberFormat("fa-IR").format(n);
  const target = entry => !t.available ? "فایل اهداف خوانده نشد" : entry?.value == null ? "هدف ثبت نشده" : `هدف ${fmt(entry.value)}${entry.proposed ? " · پیشنهادی، تأییدنشده" : ""}`;
  const total = (o.done?.obesity || 0) + (o.done?.therapeutic || 0) + (o.done?.other || 0);
  const cards = [
    ["عمل چاقی", o.done?.obesity, target(t.obesity), "ok", t.obesity?.value],
    ["عمل درمانی", o.done?.therapeutic, target(t.therapeutic), "ok", t.therapeutic?.value],
    ["جمع عمل‌ها", total, target(t.surgeryTotal), "ok", t.surgeryTotal?.value],
    [`رزرو چاقی ${o.period?.split(" ")[0] || "این ماه"}`, o.bookedObesity?.current, "رزرو شده، هنوز انجام نشده", "info"],
    [`رزرو چاقی ${o.nextPeriod || "ماه بعد"}`, o.bookedObesity?.next, "رزرو شده برای ماه بعد", "info"],
    ["نوبت مطب آمپول", o.ampouleClinicVisits, o.ampouleClinicVisits==null?"در انتظار خواندن نوبت‌های CRM":o.ampouleCountIsPartial?`CRM · شمارش حداقلی؛ ${fmt(o.ampouleUnclassifiedAppointments)} نوبت فاقد خدمت مشخص`:`CRM · ${target(t.ampoule)}`, "violet", t.ampoule?.value],
    ["لیدهای کال‌سنتر", leads, "از ابتدای ماه تا امروز", "neutral"],
  ];
  for (const [label, value, foot, tone, goal] of cards) {
    const card = document.createElement("article"); card.className = `summary-card overview-card tone-${tone}`;
    const l = document.createElement("span"); l.className = "card-label"; l.textContent = label;
    const v = document.createElement("strong"); v.textContent = fmt(value);
    const f = document.createElement("span"); f.className = "card-foot"; f.textContent = foot;
    card.append(l, v, f);
    if (goal && value != null) { const bar = document.createElement("span"); bar.className = "overview-progress"; bar.setAttribute("role", "img"); bar.setAttribute("aria-label", `${Math.round(100 * value / goal)}٪ هدف`); const fill = document.createElement("span"); fill.style.width = `${Math.min(100, 100 * value / goal)}%`; bar.append(fill); card.append(bar); }
    root.append(card);
  }
  const period = document.getElementById("overview-period");
  if (period) period.textContent = `${o.period || ""} · ${sourceLabel}`;
}

async function loadDashboard() {
  refreshButton.disabled = true;
  refreshButton.textContent = "در حال خواندن…";
  dataMessage.textContent = "در حال خواندن خروجی‌های مجاز از پوشه‌ی همگام‌شده…";
  try {
    const response = await fetch("/api/dashboard", {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    const payload = await response.json();
    if (response.ok && payload.demo === true) {
      if(typeof demo!=="undefined" && demo.state.importedAban){const review=await fetch('/api/aban-review',{cache:'no-store'});if(!review.ok)throw Error('نمای کلی آبان دریافت نشد.');const snapshot=await review.json();demo.state.sourceOverview=snapshot.summary.overview;}
      document.dispatchEvent(new CustomEvent("clinic:demo-overview"));
      dataCards.replaceChildren();
      dataMessage.textContent = typeof demo!=="undefined" && demo.state.importedAban?"شمارش از شیت اتاق قوتی؛ اکشن‌های گردش کار محلی و آزمایشی‌اند.":"دموی مسیر بیمار آماده است. گزارش‌های واقعی در این اجرا فعال نیستند.";
      dataMessage.classList.remove("warning");
      connectionLabel.textContent = "دمو آماده است";
      connectionDot.classList.add("connected");
      syncStatus.textContent = "پیش‌نمایش";
      updatedLabel.textContent = "";
      return;
    }
    if (response.status === 401 || response.status === 403) {
      dataCards.replaceChildren();
      dataMessage.textContent = "گزارش تجمیعی فقط برای نقش‌های مجاز نمایش داده می‌شود.";
      dataMessage.classList.remove("warning");
      return;
    }
    if (!response.ok) {
      throw new Error(payload.error || "خواندن خروجی‌های همگام‌شده ناموفق بود.");
    }
    renderDashboard(payload);
  } catch (error) {
    dataCards.replaceChildren();
    dataMessage.textContent = `${error.message} مطمئن شوید سرویس پرتال اجراست و Google Drive فایل‌ها را همگام کرده است.`;
    dataMessage.classList.add("warning");
    connectionLabel.textContent = "داده دریافت نشد";
    connectionDot.classList.remove("connected");
    syncStatus.textContent = "نیازمند بررسی";
    syncStatus.classList.remove("success");
    syncStatus.classList.add("neutral");
    updatedLabel.textContent = "";
  } finally {
    refreshButton.disabled = false;
    refreshButton.textContent = "دریافت تازه‌ترین خروجی";
  }
}

refreshButton.addEventListener("click", loadDashboard);
loadDashboard();
beautyDashboardRefresh.addEventListener("click", loadBeautyDashboard);
if (location.hash === "#beautyentry") loadBeautyDashboard();

const marketingRefreshButton = document.getElementById("refresh-marketing");
const adsSourceStatus = document.getElementById("ads-source-status");
const digitalContentStatus = document.getElementById("digital-content-status");
const ampouleSourceStatus = document.getElementById("ampoule-source-status");
const journeySourceStatus = document.getElementById("journey-source-status");
const journeyPeriod = document.getElementById("journey-period");
const journeyDateFilter = document.getElementById("journey-date-filter");
const journeyStartMonth = document.getElementById("journey-start-month");
const journeyEndMonth = document.getElementById("journey-end-month");
const journeyFilterStatus = document.getElementById("journey-filter-status");
const journeyMetrics = document.getElementById("journey-metrics");
const journeySourceTable = document.getElementById("journey-source-table");
const journeyCampaignTable = document.getElementById("journey-campaign-table");
const journeyMonthTable = document.getElementById("journey-month-table");
const journeySourceDetails = document.getElementById("journey-source-details");
const journeyCampaignDetails = document.getElementById("journey-campaign-details");
const journeyDetailFilterNote = document.getElementById("journey-detail-filter-note");
const benchmarkRefreshButton = document.getElementById("benchmark-refresh");
const benchmarkSourceStatus = document.getElementById("benchmark-source-status");
const benchmarkTabs = document.getElementById("benchmark-tabs");
const crmAccessStatus = document.getElementById("crm-access-status");
const crmAccessRequired = document.getElementById("crm-access-required");
const crmManagerContent = document.getElementById("crm-manager-content");
const crmImportForm = document.getElementById("crm-import-form");
const crmMonthInput = document.getElementById("crm-month");
const crmWorkbookInput = document.getElementById("crm-workbook");
const crmInspectButton = document.getElementById("crm-inspect");
const crmImportStatus = document.getElementById("crm-import-status");
const crmColumnMapping = document.getElementById("crm-column-mapping");
const crmSaveActions = document.getElementById("crm-save-actions");
const crmReplaceExisting = document.getElementById("crm-replace-existing");
const crmImportSubmit = document.getElementById("crm-import-submit");
const crmRefreshButton = document.getElementById("crm-refresh");
const crmHistoryStatus = document.getElementById("crm-history-status");
const crmReportList = document.getElementById("crm-report-list");
let crmWorkbookBase64 = "";
let crmWorkbookTabs = [];
let currentJourney = null;

function renderMarketing(data) {
  const updatedAt = formatUpdated(data.advertising.modifiedAt);
  const stale = Date.now() - new Date(data.advertising.modifiedAt).getTime() > 2 * 24 * 60 * 60 * 1000;
  adsSourceStatus.textContent = `فایل ${data.advertising.file} پیدا شد؛ آخرین تغییر: ${updatedAt}.${stale ? " فایل بیش از دو روز به‌روز نشده است." : ""}`;
  adsSourceStatus.classList.toggle("warning", stale);

  if (data.digitalContent.available) {
    const modifiedText = data.digitalContent.modifiedAt
      ? ` آخرین تغییر: ${formatUpdated(data.digitalContent.modifiedAt)}.`
      : "";
    digitalContentStatus.textContent = `فایل ${data.digitalContent.file} موجود است، اما سرستون‌ها و اعتبارسنجی آن هنوز برای فرم بررسی نشده‌اند.${modifiedText}`;
  } else {
    digitalContentStatus.textContent = `خروجی محلی ${data.digitalContent.file} پیدا نشد؛ برای جلوگیری از فرم حدسی، ورود دیجیتال تا همگام‌سازی و بررسی سرستون‌ها غیرفعال است.`;
  }

  const ampoule = data.ampoule;
  const ampouleModified = ampoule?.modifiedAt
    ? ` آخرین تغییر محلی: ${formatUpdated(ampoule.modifiedAt)}.`
    : "";
  ampouleSourceStatus.textContent = !ampoule
    ? "نسخه‌ی فعلی سرویس هنوز وضعیت آمپول را ارائه نمی‌کند؛ سرور را دوباره راه‌اندازی کنید."
    : ampoule.available
      ? `خروجی ${ampoule.file} همگام شده است؛ هنوز ساختار تب‌ها بررسی نشده است.${ampouleModified}`
      : `خروجی محلی ${ampoule.file} پیدا نشد؛ پس از اجرای exportAll و همگام‌شدن Google Drive دوباره بررسی کنید.`;
  ampouleSourceStatus.classList.toggle("warning", !ampoule?.available);

  currentJourney = data.journey;
  const sheetStart = journeyMonthNumber(data.journey.period.from);
  const sheetEnd = journeyMonthNumber(data.journey.period.to);
  const availableMonths = data.journey.byMonth
    .map((row) => journeyMonthKey(row))
    .filter(Number.isInteger)
    .sort((a, b) => a - b);
  const selectedStart = journeyMonthNumber(journeyStartMonth.value);
  const selectedEnd = journeyMonthNumber(journeyEndMonth.value);
  const preserveSelection = availableMonths.length
    && Number.isInteger(selectedStart) && Number.isInteger(selectedEnd)
    && selectedStart >= availableMonths[0]
    && selectedEnd <= availableMonths[availableMonths.length - 1];
  const startMonth = preserveSelection ? selectedStart : sheetStart;
  const endMonth = preserveSelection ? selectedEnd : sheetEnd;
  journeyStartMonth.value = journeyMonthLabel(startMonth);
  journeyEndMonth.value = journeyMonthLabel(endMonth);
  journeyFilterStatus.classList.remove("warning");
  renderJourneyReport(startMonth, endMonth);
  journeySourceStatus.textContent = `خلاصه‌ی تجمیعی از تب «سفر بیمار» در ${data.advertising.file}؛ آخرین تغییر فایل: ${updatedAt}. اعداد مطابق خروجی ذخیره‌شده‌ی شیت‌اند.`;
  journeySourceStatus.classList.toggle("warning", stale);
}

function latinDigits(value) {
  return String(value || "").replace(/[۰-۹٠-٩]/g, (digit) =>
    String("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩".indexOf(digit) % 10)
  );
}

function journeyMonthNumber(value) {
  const normalized = latinDigits(value).trim();
  const dateMatch = /^(\d{4})\/(\d{1,2})\/\d{1,2}$/.exec(normalized);
  const monthMatch = /^(\d{4})[./-](\d{1,2})$/.exec(normalized);
  const compactMatch = /^(\d{4})(\d{2})$/.exec(normalized);
  const match = dateMatch || monthMatch || compactMatch;
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return year >= 1300 && year <= 1600 && month >= 1 && month <= 12
    ? year * 100 + month
    : null;
}

function journeyMonthLabel(monthNumber) {
  if (!Number.isInteger(monthNumber)) return "";
  const year = Math.floor(monthNumber / 100);
  const month = String(monthNumber % 100).padStart(2, "0");
  return `${year}/${month}`;
}

function journeyMonthKey(row) {
  return journeyMonthNumber(row.month);
}

function sumJourneyMonths(rows, key) {
  const values = rows.map((row) => row[key]);
  return values.length && values.every((value) => Number.isFinite(value))
    ? values.reduce((total, value) => total + value, 0)
    : null;
}

function journeyMonthSpan(start, end) {
  return (Math.floor(end / 100) - Math.floor(start / 100)) * 12 + end % 100 - start % 100 + 1;
}

function renderJourneyReport(startMonth, endMonth) {
  if (!currentJourney) return;
  const availableMonths = currentJourney.byMonth
    .map((row) => journeyMonthKey(row))
    .filter(Number.isInteger)
    .sort((a, b) => a - b);
  const firstAvailableMonth = availableMonths[0];
  const lastAvailableMonth = availableMonths[availableMonths.length - 1];
  journeyFilterStatus.classList.remove("warning");
  journeyDetailFilterNote.hidden = true;

  if (
    !Number.isInteger(startMonth) || !Number.isInteger(endMonth)
    || startMonth > endMonth
  ) {
    showJourneyFilterError("ماه شروع و پایان را با قالب سال/ماه شمسی وارد کنید.");
    return;
  }
  if (!availableMonths.length) {
    showJourneyFilterError("جدول ماهانه‌ی سفر بیمار در فایل، ماه قابل‌استفاده‌ای ندارد.");
    return;
  }
  if (startMonth < firstAvailableMonth || endMonth > lastAvailableMonth) {
    showJourneyFilterError(
      `در خروجی فعلی فقط ماه‌های ${journeyMonthLabel(firstAvailableMonth)} تا ${journeyMonthLabel(lastAvailableMonth)} موجود است.`
    );
    return;
  }

  const rows = currentJourney.byMonth.filter((row) => {
    const month = journeyMonthKey(row);
    return Number.isInteger(month) && month >= startMonth && month <= endMonth;
  });
  if (!rows.length) {
    showJourneyFilterError("برای این بازه ردیف ماهانه‌ای در خروجی شیت وجود ندارد.");
    return;
  }
  if (new Set(rows.map(journeyMonthKey)).size !== rows.length) {
    showJourneyFilterError("در جدول ماهانه برای یک ماه بیش از یک ردیف وجود دارد؛ جمع‌بندی قابل اتکا نیست.");
    return;
  }

  const span = journeyMonthSpan(startMonth, endMonth);
  const hasMissingMonths = new Set(rows.map(journeyMonthKey)).size < span;
  const totals = {
    leads: sumJourneyMonths(rows, "leads"),
    appointments: sumJourneyMonths(rows, "appointments"),
    attendances: sumJourneyMonths(rows, "attendances"),
    operations: sumJourneyMonths(rows, "operations"),
  };
  const rate = (numerator, denominator) =>
    numerator == null || denominator == null || !denominator ? null : numerator / denominator;
  const formatJourneyRate = (value) => value == null ? "—" : `${formatPercent(value)}٪`;
  const hasCountAnomaly = (
    (totals.appointments != null && totals.leads != null && totals.appointments > totals.leads)
    || (totals.attendances != null && totals.appointments != null && totals.attendances > totals.appointments)
    || (totals.operations != null && totals.attendances != null && totals.operations > totals.attendances)
  );

  journeyPeriod.textContent = `${journeyMonthLabel(startMonth)} تا ${journeyMonthLabel(endMonth)}`;
  journeyMetrics.replaceChildren();
  for (const [label, value] of [
    ["لید", formatNumber(totals.leads)],
    ["نوبت مطب", formatNumber(totals.appointments)],
    ["حضور", formatNumber(totals.attendances)],
    ["عمل", formatNumber(totals.operations)],
    ["نرخ نوبت از لید", formatJourneyRate(rate(totals.appointments, totals.leads))],
    ["نرخ حضور از نوبت", formatJourneyRate(rate(totals.attendances, totals.appointments))],
    ["نرخ عمل از لید", formatJourneyRate(rate(totals.operations, totals.leads))],
  ]) {
    addMetric(journeyMetrics, label, value);
  }

  renderDataTable(journeyMonthTable, [
    ["ماه ورود لید", (row) => journeyMonthLabel(journeyMonthKey(row))],
    ["لید", (row) => formatNumber(row.leads)],
    ["نوبت", (row) => formatNumber(row.appointments)],
    ["حضور", (row) => formatNumber(row.attendances)],
    ["عمل", (row) => formatNumber(row.operations)],
  ], rows, "تفکیک ماهانه در تب سفر بیمار خالی است.");

  const sheetStart = journeyMonthNumber(currentJourney.period.from);
  const sheetEnd = journeyMonthNumber(currentJourney.period.to);
  const matchesSheetRange = startMonth === sheetStart && endMonth === sheetEnd;
  journeySourceDetails.hidden = !matchesSheetRange;
  journeyCampaignDetails.hidden = !matchesSheetRange;
  if (matchesSheetRange) {
    renderDataTable(journeySourceTable, [
      ["منبع لید", (row) => row.source],
      ["لید", (row) => formatNumber(row.leads)],
      ["نوبت", (row) => formatNumber(row.appointments)],
      ["حضور", (row) => formatNumber(row.attendances)],
      ["عمل", (row) => formatNumber(row.operations)],
    ], currentJourney.bySource, "برای این بازه، تفکیک منبع در تب سفر بیمار ثبت نشده است.");
    renderDataTable(journeyCampaignTable, [
      ["کمپین", (row) => row.campaign],
      ["روش", (row) => row.method || "—"],
      ["منبع لید", (row) => row.source || "—"],
      ["هزینه (تومان)", (row) => formatMoney(row.costToman)],
      ["لید", (row) => formatNumber(row.leads)],
      ["نوبت", (row) => formatNumber(row.appointments)],
      ["حضور", (row) => formatNumber(row.attendances)],
      ["عمل", (row) => formatNumber(row.operations)],
      ["هزینه هر لید", (row) => formatMoney(row.costPerLeadToman)],
      ["هزینه هر نوبت", (row) => formatMoney(row.costPerAppointmentToman)],
      ["هزینه هر عمل", (row) => formatMoney(row.costPerOperationToman)],
      ["درآمد تخمینی", (row) => formatMoney(row.estimatedRevenueToman)],
      ["بازده سود ثبت‌شده", (row) => row.profitRoi == null ? "—" : `${formatPercent(row.profitRoi)}٪`],
    ], currentJourney.byCampaign, "در این بازه کمپینی در جدول سفر بیمار ثبت نشده است.");
  } else {
    journeyDetailFilterNote.textContent =
      `تفکیک منبع و کمپین فقط برای بازه‌ی ${currentJourney.period.from} تا ${currentJourney.period.to} که در خود شیت ثبت شده معتبر است؛ برای فیلتر انتخابی این جدول‌ها قابل محاسبه نیستند.`;
    journeyDetailFilterNote.hidden = false;
  }

  const warnings = [];
  if (hasMissingMonths) {
    warnings.push("بعضی ماه‌های بازه ردیف ندارند؛ جمع فقط بر اساس ماه‌های موجود محاسبه شده است");
  }
  if (hasCountAnomaly) {
    warnings.push("ترتیب شمارش‌های قیف ناسازگار است؛ اعداد را به‌عنوان مشکل داده بررسی کنید");
  }
  journeyFilterStatus.textContent = warnings.length
    ? `هشدار: ${warnings.join("؛ ")}.`
    : "جمع شاخص‌ها از ردیف‌های ماهانه‌ی موجود در خروجی شیت محاسبه شده است.";
  journeyFilterStatus.classList.toggle("warning", warnings.length > 0);
}

function showJourneyFilterError(message) {
  journeyPeriod.textContent = "فیلتر معتبر نیست";
  journeyMetrics.replaceChildren();
  journeyMonthTable.replaceChildren();
  journeySourceDetails.hidden = true;
  journeyCampaignDetails.hidden = true;
  journeyDetailFilterNote.textContent = message;
  journeyDetailFilterNote.hidden = false;
  journeyFilterStatus.textContent = message;
  journeyFilterStatus.classList.add("warning");
}

journeyDateFilter.addEventListener("submit", (event) => {
  event.preventDefault();
  renderJourneyReport(
    journeyMonthNumber(journeyStartMonth.value),
    journeyMonthNumber(journeyEndMonth.value)
  );
});

function formatPercent(value) {
  return value == null
    ? "—"
    : new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 }).format(value * 100);
}

function formatMoney(value) {
  return value == null ? "—" : `${formatNumber(value)} تومان`;
}

function renderDataTable(container, columns, rows, emptyMessage) {
  container.replaceChildren();
  if (!rows?.length) {
    const empty = document.createElement("p");
    empty.className = "data-message";
    empty.textContent = emptyMessage;
    container.append(empty);
    return;
  }
  const panel = document.createElement("div");
  panel.className = "panel benchmark-table-wrap";
  const table = document.createElement("table");
  table.className = "benchmark-table";
  const head = document.createElement("thead");
  const headerRow = document.createElement("tr");
  for (const [label] of columns) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = label;
    headerRow.append(cell);
  }
  head.append(headerRow);
  const body = document.createElement("tbody");
  for (const row of rows) {
    const tableRow = document.createElement("tr");
    for (const [, value] of columns) {
      const cell = document.createElement("td");
      cell.textContent = value(row);
      tableRow.append(cell);
    }
    body.append(tableRow);
  }
  table.append(head, body);
  panel.append(table);
  container.append(panel);
}

async function loadMarketing() {
  if (!marketingRefreshButton) return;
  marketingRefreshButton.disabled = true;
  adsSourceStatus.textContent = "در حال بررسی فایل‌های تبلیغات و محتوای دیجیتال…";
  journeySourceStatus.textContent = "در حال خواندن خلاصه‌ی تجمیعی سفر بیمار…";
  try {
    const response = await fetch("/api/marketing", {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || "خواندن اطلاعات بازاریابی ناموفق بود.");
    }
    renderMarketing(payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : "خواندن فایل‌های بازاریابی ناموفق بود.";
    adsSourceStatus.textContent = message;
    adsSourceStatus.classList.add("warning");
    digitalContentStatus.textContent = message;
    ampouleSourceStatus.textContent = message;
    ampouleSourceStatus.classList.add("warning");
    journeySourceStatus.textContent = message;
    journeySourceStatus.classList.add("warning");
    journeyMetrics.replaceChildren();
    journeyPeriod.textContent = "داده دریافت نشد";
    journeySourceTable.replaceChildren();
    journeyCampaignTable.replaceChildren();
    journeyMonthTable.replaceChildren();
  } finally {
    marketingRefreshButton.disabled = false;
  }
}

function renderBenchmark(data) {
  benchmarkTabs.replaceChildren();
  const stale = Date.now() - new Date(data.modifiedAt).getTime() > 2 * 24 * 60 * 60 * 1000;
  benchmarkSourceStatus.textContent = `منبع: ${data.file}؛ آخرین به‌روزرسانی: ${formatUpdated(data.modifiedAt)}.${stale ? " هشدار: خروجی بیش از دو روز به‌روز نشده است." : ""}${data.tabsTruncated ? " به‌دلیل حجم خروجی، بعضی تب‌ها نمایش داده نشده‌اند." : ""}`;
  benchmarkSourceStatus.classList.toggle("warning", stale);

  for (const tab of data.tabs) {
    const section = document.createElement("section");
    section.className = "panel benchmark-tab";
    const heading = document.createElement("h3");
    heading.textContent = tab.name;
    section.append(heading);

    const tableWrap = document.createElement("div");
    tableWrap.className = "benchmark-table-wrap";
    const table = document.createElement("table");
    table.className = "benchmark-table";
    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");
    for (const column of tab.columns) {
      const cell = document.createElement("th");
      cell.scope = "col";
      cell.textContent = column;
      headerRow.append(cell);
    }
    thead.append(headerRow);
    const tbody = document.createElement("tbody");
    for (const row of tab.rows) {
      const tableRow = document.createElement("tr");
      for (const value of row) {
        const cell = document.createElement("td");
        cell.textContent = value;
        tableRow.append(cell);
      }
      tbody.append(tableRow);
    }
    table.append(thead, tbody);
    tableWrap.append(table);
    section.append(tableWrap);
    if (tab.truncated) {
      const note = document.createElement("p");
      note.className = "benchmark-truncated";
      note.textContent = "برای حفظ سرعت نمایش، حداکثر ۲۰۰ ردیف و ۳۰ ستون نشان داده شده است؛ متن‌های بسیار بلند نیز کوتاه شده‌اند.";
      section.append(note);
    }
    benchmarkTabs.append(section);
  }
}

function setCrmAccessState(authenticated) {
  if (!crmManagerContent) return;
  crmManagerContent.hidden = !authenticated;
  crmAccessRequired.hidden = authenticated;
  crmAccessStatus.textContent = authenticated ? "نشست مدیر فعال است" : "ورود مدیر لازم است";
}

function renderCrmColumnGroup(prefix, titleText, defaultSheetTerms, fieldDefinitions) {
  const fieldset = document.createElement("fieldset");
  fieldset.className = "entry-group crm-mapping-group";
  const legend = document.createElement("legend");
  legend.textContent = titleText;
  fieldset.append(legend);

  const grid = document.createElement("div");
  grid.className = "entry-grid";
  const sheetLabel = document.createElement("label");
  sheetLabel.className = "entry-field";
  const sheetCaption = document.createElement("span");
  sheetCaption.textContent = "تب منبع";
  const sheetSelect = document.createElement("select");
  sheetSelect.id = `crm-${prefix}-sheet`;
  for (const tab of crmWorkbookTabs) {
    const option = document.createElement("option");
    option.value = tab.name;
    option.textContent = tab.name;
    sheetSelect.append(option);
  }
  const defaultTab = crmWorkbookTabs.find((tab) =>
    defaultSheetTerms.some((term) => tab.name.toLocaleLowerCase().includes(term))
  );
  if (defaultTab) sheetSelect.value = defaultTab.name;
  sheetLabel.append(sheetCaption, sheetSelect);
  grid.append(sheetLabel);
  const columnsContainer = document.createElement("div");
  columnsContainer.className = "entry-grid crm-column-grid";

  function renderColumns() {
    columnsContainer.replaceChildren();
    const selectedTab = crmWorkbookTabs.find((tab) => tab.name === sheetSelect.value);
    for (const definition of fieldDefinitions) {
      const label = document.createElement("label");
      label.className = "entry-field";
      const caption = document.createElement("span");
      caption.textContent = definition.label;
      const select = document.createElement("select");
      select.id = `crm-${prefix}-${definition.key}`;
      if (definition.optional) {
        const emptyOption = document.createElement("option");
        emptyOption.value = "";
        emptyOption.textContent = "انتخاب نشده";
        select.append(emptyOption);
      }
      for (const column of selectedTab?.columns || []) {
        const option = document.createElement("option");
        option.value = String(column.index);
        option.textContent = column.label;
        select.append(option);
      }
      const suggested = selectedTab?.columns.find((column) =>
        definition.terms.some((term) => column.label.toLocaleLowerCase().includes(term))
      );
      if (suggested) select.value = String(suggested.index);
      label.append(caption, select);
      columnsContainer.append(label);
    }
  }

  sheetSelect.addEventListener("change", renderColumns);
  renderColumns();
  fieldset.append(grid, columnsContainer);
  return fieldset;
}

function buildCrmColumnMapping(tabs) {
  crmWorkbookTabs = tabs;
  crmColumnMapping.replaceChildren();
  crmColumnMapping.append(
    renderCrmColumnGroup("admissions", "پذیرش", ["پذیرش", "بیمار"],
      [
        { key: "id", label: "شناسه‌ی یکتا (فقط برای حذف تکراری)", terms: ["شناسه بیمار", "کد بیمار", "patient id", "شناسه", "شماره پرونده"] },
        { key: "service", label: "نوع خدمت", terms: ["نوع خدمت", "خدمت", "نوع پذیرش", "service", "department"] },
        { key: "date", label: "تاریخ پذیرش", terms: ["تاریخ پذیرش", "تاریخ مراجعه", "تاریخ ویزیت", "admission date", "visit date"] },
        { key: "source", label: "منبع ارجاع (اختیاری)", terms: ["منبع ارجاع", "منبع", "ارجاع", "source", "referral"], optional: true },
        { key: "bmi", label: "BMI (اختیاری)", terms: ["bmi", "شاخص توده"], optional: true },
        { key: "province", label: "استان (اختیاری)", terms: ["استان", "province"], optional: true },
      ]),
    renderCrmColumnGroup("operations", "نوبت‌های عمل", ["جراحی", "عمل"],
      [
        { key: "id", label: "شناسه‌ی یکتا (فقط برای اتصال آماری)", terms: ["شناسه بیمار", "کد بیمار", "patient id", "شناسه", "شماره پرونده"] },
        { key: "date", label: "تاریخ نوبت عمل", terms: ["تاریخ نوبت عمل", "نوبت عمل", "تاریخ عمل", "scheduled date", "surgery date"] },
        { key: "type", label: "نوع عمل", terms: ["نوع عمل", "نوع جراحی", "surgery type", "procedure"] },
      ])
  );
  crmColumnMapping.hidden = false;
  crmSaveActions.hidden = false;
}

function crmMappingFor(prefix, definitions) {
  const sheet = document.getElementById(`crm-${prefix}-sheet`).value;
  const mapping = { sheet };
  for (const definition of definitions) {
    const value = document.getElementById(`crm-${prefix}-${definition.key}`).value;
    if (value === "" && definition.optional) {
      mapping[definition.key] = null;
    } else {
      const index = Number(value);
      if (!Number.isInteger(index)) throw new Error(`ستون «${definition.label}» را انتخاب کنید.`);
      mapping[definition.key] = index;
    }
  }
  return mapping;
}

function renderCrmReport(report) {
  const article = document.createElement("article");
  article.className = "panel crm-month-report";
  const heading = document.createElement("h3");
  heading.textContent = `گزارش ${report.month}`;
  article.append(heading);

  if (report.sampleWarning) {
    const warning = document.createElement("p");
    warning.className = "warning crm-report-warning";
    warning.textContent = "نمونه‌ی این ماه کمتر از ۳۰ پذیرش یکتای واجد شرایط است؛ نرخ تبدیل را با احتیاط تفسیر کنید.";
    article.append(warning);
  }

  const metrics = document.createElement("div");
  metrics.className = "live-data-grid";
  const admissions = report.admissions;
  const operations = report.operations;
  for (const [label, value] of [
    ["ردیف‌های پذیرش", admissions.rows],
    ["مراجع یکتای واجد شرایط", admissions.eligibleUniquePatients],
    ["مراجع یکتای خارج از مخرج", admissions.excludedUniquePatients],
    ["عمل‌های برنامه‌ریزی‌شده", operations.scheduledProcedures],
    ["مراجع یکتای دارای نوبت عمل", operations.uniquePatients],
    ["نسبت عمل به پذیرش واجد شرایط", operations.conversionPct == null ? "—" : `${formatNumber(operations.conversionPct)}٪`],
    ["ردیف‌های تکراری حذف‌شده", Math.max(0, admissions.rows - admissions.missingPatientIdRows - admissions.uniquePatients)],
  ]) {
    addMetric(metrics, label, formatNumber(value));
  }
  article.append(metrics);

  const quality = document.createElement("p");
  quality.className = "crm-quality-note";
  const sourceQuality = admissions.sourceFieldSelected
    ? `منبع ارجاع خالی: ${formatNumber(admissions.sourceMissing)} (${admissions.sourceMissingPct == null ? "—" : `${formatNumber(admissions.sourceMissingPct)}٪`})`
    : "ستون منبع ارجاع انتخاب نشده";
  const provinceQuality = admissions.provinceFieldSelected
    ? `استان خالی: ${formatNumber(admissions.provinceMissing)} (${admissions.provinceMissingPct == null ? "—" : `${formatNumber(admissions.provinceMissingPct)}٪`})`
    : "ستون استان انتخاب نشده";
  quality.textContent = `${sourceQuality}؛ ${provinceQuality}؛ شناسه‌ی پذیرش ثبت‌نشده: ${formatNumber(admissions.missingPatientIdRows)}؛ خدمت ثبت‌نشده: ${formatNumber(admissions.missingServiceRows)}؛ تاریخ پذیرش نامعتبر: ${formatNumber(admissions.invalidDateRows)}؛ ردیف‌های پذیرش ماه‌های دیگر: ${formatNumber(admissions.otherMonthRows)}؛ تاریخ نوبت عمل نامعتبر: ${formatNumber(operations.invalidDateRows)}؛ عمل بدون شناسه: ${formatNumber(operations.missingPatientIdRows)}.`;
  article.append(quality);

  const tables = [
    ["تفکیک منبع ارجاع", [["منبع", (row) => row.label], ["مراجع یکتا", (row) => formatNumber(row.count)]], admissions.sources],
    ["تفکیک استان", [["استان", (row) => row.label], ["مراجع یکتا", (row) => formatNumber(row.count)]], admissions.provinces],
    ["بازه‌ی BMI", [["دسته", (row) => row.label], ["مراجع یکتا", (row) => formatNumber(row.count)]], admissions.bmiBands],
    ["عمل‌ها به تفکیک نوع", [["نوع عمل", (row) => row.label], ["تعداد نوبت", (row) => formatNumber(row.procedures)], ["مراجع یکتا", (row) => formatNumber(row.patients)]], operations.types],
  ];
  for (const [titleText, columns, rows] of tables) {
    const headingRow = document.createElement("h4");
    headingRow.textContent = titleText;
    article.append(headingRow);
    const tableContainer = document.createElement("div");
    renderDataTable(tableContainer, columns, rows, "برای این بخش داده‌ای در فایل انتخابی ثبت نشده است.");
    article.append(tableContainer);
  }
  return article;
}

function renderCrmReports(reports) {
  crmReportList.replaceChildren();
  if (!reports.length) {
    crmHistoryStatus.textContent = "هنوز خلاصه‌ی ماهانه‌ای ذخیره نشده است. در پوشه‌ی محلی هم گزارش تاریخی CRM پیدا نشد؛ برای ماه‌های قبل، فایل همان ماه را بارگذاری کنید.";
    return;
  }
  crmHistoryStatus.textContent = `${formatNumber(reports.length)} خلاصه‌ی ماهانه‌ی ناشناس در این مک ذخیره شده است. فایل‌های ورودی خام ذخیره نشده‌اند.`;
  const trend = [...reports].sort((a, b) => a.month.localeCompare(b.month));
  renderDataTable(crmReportList, [
    ["ماه", (row) => row.month],
    ["پذیرش یکتای واجد شرایط", (row) => formatNumber(row.admissions.eligibleUniquePatients)],
    ["مراجع یکتای دارای نوبت عمل", (row) => formatNumber(row.operations.uniquePatients)],
    ["نسبت عمل به پذیرش", (row) => row.operations.conversionPct == null ? "—" : `${formatNumber(row.operations.conversionPct)}٪`],
  ], trend, "");
  for (const report of [...reports].sort((a, b) => b.month.localeCompare(a.month))) {
    crmReportList.append(renderCrmReport(report));
  }
}

async function loadCrmReports() {
  if (!managerAuthenticated) {
    setCrmAccessState(false);
    return;
  }
  crmHistoryStatus.classList.remove("warning");
  crmHistoryStatus.textContent = "در حال خواندن خلاصه‌های ماهانه…";
  try {
    const response = await fetch("/api/crm/reports", {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    const payload = await response.json();
    if (response.status === 401) {
      setManagerAccess(false);
      throw new Error(payload.error || "نشست مدیر منقضی شده است؛ دوباره وارد شوید.");
    }
    if (!response.ok) throw new Error(payload.error || "خواندن گزارش‌های CRM ناموفق بود.");
    renderCrmReports(payload.reports);
  } catch (error) {
    crmHistoryStatus.textContent = error instanceof Error ? error.message : "خواندن گزارش‌های CRM ناموفق بود.";
    crmHistoryStatus.classList.add("warning");
  }
}

async function workbookPayload(file) {
  if (!file || !file.name.toLocaleLowerCase().endsWith(".xlsx")) {
    throw new Error("فقط فایل xlsx را انتخاب کنید.");
  }
  if (file.size > 12 * 1024 * 1024) throw new Error("حجم فایل باید حداکثر ۱۲ مگابایت باشد.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  crmWorkbookBase64 = btoa(binary);
  return { fileName: file.name, workbookBase64: crmWorkbookBase64 };
}

crmWorkbookInput.addEventListener("change", () => {
  crmWorkbookBase64 = "";
  crmWorkbookTabs = [];
  crmColumnMapping.replaceChildren();
  crmColumnMapping.hidden = true;
  crmSaveActions.hidden = true;
  crmImportStatus.classList.remove("warning");
});

crmInspectButton.addEventListener("click", async () => {
  crmInspectButton.disabled = true;
  crmImportStatus.classList.remove("warning");
  crmImportStatus.textContent = "فایل در همین سرویس محلی بررسی می‌شود؛ ردیف‌های آن نمایش یا ذخیره نمی‌شوند…";
  try {
    const file = crmWorkbookInput.files[0];
    const upload = await workbookPayload(file);
    const response = await fetch("/api/crm/inspect", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(upload),
      cache: "no-store",
    });
    const payload = await response.json();
    if (response.status === 401) {
      setManagerAccess(false);
      throw new Error(payload.error || "نشست مدیر منقضی شده است؛ دوباره وارد شوید.");
    }
    if (!response.ok) throw new Error(payload.error || "بررسی سرستون‌های فایل انجام نشد.");
    buildCrmColumnMapping(payload.tabs);
    crmImportStatus.textContent = "تب‌ها و سرستون‌ها آماده‌اند؛ ستون‌های مناسب را بازبینی و سپس محاسبه کنید.";
  } catch (error) {
    crmImportStatus.textContent = error instanceof Error ? error.message : "بررسی فایل CRM ناموفق بود.";
    crmImportStatus.classList.add("warning");
  } finally {
    crmInspectButton.disabled = false;
  }
});

crmImportForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  crmImportSubmit.disabled = true;
  crmImportStatus.classList.remove("warning");
  crmImportStatus.textContent = "در حال محاسبه‌ی آمار تجمیعی…";
  try {
    const file = crmWorkbookInput.files[0];
    const upload = crmWorkbookBase64
      ? { fileName: file.name, workbookBase64: crmWorkbookBase64 }
      : await workbookPayload(file);
    const admissionsFields = [
      { key: "id", label: "شناسه‌ی پذیرش" },
      { key: "service", label: "نوع خدمت" },
      { key: "date", label: "تاریخ پذیرش" },
      { key: "source", label: "منبع ارجاع", optional: true },
      { key: "bmi", label: "BMI", optional: true },
      { key: "province", label: "استان", optional: true },
    ];
    const operationFields = [
      { key: "id", label: "شناسه‌ی عمل" },
      { key: "date", label: "تاریخ نوبت عمل" },
      { key: "type", label: "نوع عمل" },
    ];
    const response = await fetch("/api/crm/import", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        ...upload,
        config: {
          month: crmMonthInput.value,
          admissions: crmMappingFor("admissions", admissionsFields),
          operations: crmMappingFor("operations", operationFields),
        },
        replace: crmReplaceExisting.checked,
      }),
      cache: "no-store",
    });
    const payload = await response.json();
    if (response.status === 401) {
      setManagerAccess(false);
      throw new Error(payload.error || "نشست مدیر منقضی شده است؛ دوباره وارد شوید.");
    }
    if (!response.ok) throw new Error(payload.error || "محاسبه‌ی گزارش CRM انجام نشد.");
    crmWorkbookBase64 = "";
    crmImportStatus.textContent = `گزارش ${payload.report.month} محاسبه و خلاصه‌ی ناشناس ذخیره شد. هیچ ردیف خام یا شناسه‌ای ذخیره نشده است.`;
    await loadCrmReports();
  } catch (error) {
    crmImportStatus.textContent = error instanceof Error ? error.message : "محاسبه‌ی گزارش CRM ناموفق بود.";
    crmImportStatus.classList.add("warning");
  } finally {
    crmImportSubmit.disabled = false;
  }
});

crmRefreshButton.addEventListener("click", loadCrmReports);

async function loadBenchmark() {
  if (!benchmarkRefreshButton) return;
  benchmarkRefreshButton.disabled = true;
  benchmarkSourceStatus.textContent = "در حال خواندن خروجی محلی شیت بنچمارک…";
  benchmarkSourceStatus.classList.remove("warning");
  try {
    const response = await fetch("/api/benchmark", {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      if (response.status === 404) {
        throw new Error("سرور پرتال قدیمی است و مسیر بنچمارک را ندارد؛ آن را متوقف و دوباره اجرا کنید.");
      }
      throw new Error("پاسخ سرور برای بنچمارک معتبر نیست؛ سرور پرتال را دوباره راه‌اندازی کنید.");
    }
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "خواندن شیت بنچمارک ناموفق بود.");
    renderBenchmark(payload);
  } catch (error) {
    benchmarkTabs.replaceChildren();
    benchmarkSourceStatus.textContent = error instanceof Error
      ? `${error.message} پس از اجرای exportAll و همگام‌شدن Google Drive دوباره تلاش کنید.`
      : "خواندن خروجی شیت بنچمارک ناموفق بود؛ پس از همگام‌سازی دوباره تلاش کنید.";
    benchmarkSourceStatus.classList.add("warning");
  } finally {
    benchmarkRefreshButton.disabled = false;
  }
}

marketingRefreshButton.addEventListener("click", loadMarketing);
benchmarkRefreshButton.addEventListener("click", loadBenchmark);
if (["adsentry", "digitalentry", "journeyentry", "ampouledata"].includes(requestedView)) {
  loadMarketing();
}
if (requestedView === "benchmark") loadBenchmark();
