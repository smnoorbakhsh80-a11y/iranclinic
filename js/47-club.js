"use strict";
// باشگاه مشتریان + پنل پیامک (از «باشگاه مشتریان، نسخهٔ نهایی عملیاتی، ۲۲ مهر ۱۴۰۵»).
// هر امتیاز = ۱٬۰۰۰ تومان = ۱۰٬۰۰۰ ریال اعتبار کیف پول؛ اعتبار ۱۸۰ روز؛ خرج فقط در زیبایی با سقف کلاس.
// سطح از امتیاز کسب‌شده در ۱۲ ماه (نه موجودی)؛ بازبینی ماهانه و نزول حداکثر یک سطح.
// پیامک: سقف ۲ تبلیغاتی در هفته، ساعت ۹ تا ۲۱ تهران، بدون تبلیغ جمعه، انصراف با یک کلمه؛ یادآور بالینی مستثناست.
// هستهٔ بدون DOM بین BEGIN/END؛ آزمون: club.test.cjs. ارسال واقعی فقط از سرور با کلید محیطی؛ در دمو شبیه‌سازی.

// BEGIN CLUB MODEL
function createClub(d, fin, today, opts = {}) {
  const st = d.state;
  if (st.club) return st.club.api;
  const C = st.club = { seq: 0, members: {}, ledger: [], referrals: [], sms: [], tasks: [], nps: [], gifts: [], synced: {},
    settings: { partCost: 2_500, credit: 50_000_000, promoPerWeek: 2, startHour: 9, endHour: 21, gateway: "demo" } };
  const fail = m => { throw new Error(m); };
  const nid = p => `${p}-${globalThis.clinicId ? globalThis.clinicId(() => ++C.seq) : ++C.seq}`;
  const POINT = 10_000, EXPIRY = 180;
  const addDays = (iso, n) => { const t = new Date(`${iso}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const diffDays = (a, b) => Math.round((new Date(`${b}T12:00:00Z`) - new Date(`${a}T12:00:00Z`)) / 864e5);
  const tiers = [{ id: "bronze", name: "برنز", min: 100 }, { id: "silver", name: "نقره‌ای", min: 1500 }, { id: "gold", name: "طلایی", min: 2500 }];
  const tierIndex = t => tiers.findIndex(x => x.id === t);
  const caps = { A: 100, B: 50, C: 30, H: 100 };
  const capNames = { A: "کلاس A (لیزر و RF) تا ۱۰۰٪", B: "کلاس B (کرایو و لاغری) تا ۵۰٪", C: "کلاس C (تزریقی و جوانساز) تا ۳۰٪", H: "پکیج مو ویژهٔ اسلیو تا ۱۰۰٪" };
  const followupPoints = { 14: 200, 45: 200, 90: 400, 180: 400, 270: 400, 365: 500 };
  const streak = { 4: 500, 8: 500, 12: 1000 };
  const visitPoints = [[/ویزیت \+ بادی/, 150], [/بادی/, 100], [/آنلاین/, 100], [/ویزیت/, 100]];
  const dosePoints = dose => { const n = Number(dose); return n > 0 ? Math.max(150, Math.round(150 + (n - 2.5) / 1.25 * 50)) : 0; };
  const needTags = ["مو", "صورت", "شلی", "چروک", "کیفیت پوست", "بدون نیاز"];
  const callResults = ["موفق", "بی‌پاسخ", "تماس مجدد", "علاقه‌مند", "بعداً", "عدم تمایل"];
  const isObesity = t => /اسلیو|بای‌?پس|بایپس/.test(t || "");

  // ── عضو و دفتر امتیاز ─────────────────────────────────────────
  function member(pid, date = today()) {
    if (!d.people.some(p => p.id === pid)) fail("بیمار معتبر نیست.");
    return C.members[pid] ||= { personId: pid, code: `IC${1000 + Object.keys(C.members).length + 1}`, joinedAt: date, tier: "", tierFloor: "", title: "", optOutPromo: false, needs: [] };
  }
  const lots = pid => C.ledger.filter(l => l.personId === pid && l.points > 0);
  const remaining = l => l.points - l.used;
  function balance(pid, at = today()) { return lots(pid).filter(l => l.expires >= at).reduce((s, l) => s + remaining(l), 0); }
  const earned12 = (pid, at = today()) => lots(pid).filter(l => l.kind !== "gift" && diffDays(l.date, at) < 365 && l.date <= at).reduce((s, l) => s + l.points, 0);
  const computedTier = (pid, at = today()) => { const e = earned12(pid, at); let t = ""; for (const x of tiers) if (e >= x.min) t = x.id; return t; };
  function lift(m) { const c = computedTier(m.personId), best = [c, m.tier, m.tierFloor].reduce((a, b) => tierIndex(b) > tierIndex(a) ? b : a, ""); if (best !== m.tier) { m.tier = best; m.tierAt = today(); } }
  function earn(pid, points, date, kind, note, key, days = EXPIRY) {
    if (key && C.ledger.some(l => l.key === key)) return null;
    if (!Number.isInteger(points) || points <= 0) fail("امتیاز باید عدد صحیح مثبت باشد.");
    const m = member(pid, date), l = { id: nid("pt"), personId: pid, kind, points, used: 0, date, expires: addDays(date, days), note, key: key || "" };
    C.ledger.push(l); lift(m); return l;
  }
  function spend(pid, points, date, note, key) {
    if (key && C.ledger.some(l => l.key === key)) return null;
    if (balance(pid, date) < points) fail(`موجودی امتیاز کافی نیست (موجود ${balance(pid, date)}).`);
    let rest = points; for (const l of lots(pid).filter(l => l.expires >= date && remaining(l) > 0).sort((a, b) => a.expires.localeCompare(b.expires))) { const t = Math.min(rest, remaining(l)); l.used += t; rest -= t; if (!rest) break; }
    const s = { id: nid("pt"), personId: pid, kind: "spend", points: -points, used: 0, date, expires: date, note, key: key || "" }; C.ledger.push(s); return s;
  }
  function reviewTiers(at = today()) { for (const m of Object.values(C.members)) { const c = computedTier(m.personId, at), floor = m.tierFloor; if (tierIndex(c) >= tierIndex(m.tier)) m.tier = [c, floor].reduce((a, b) => tierIndex(b) > tierIndex(a) ? b : a, ""); else m.tier = [tiers[Math.max(-1, tierIndex(m.tier) - 1)]?.id || "", floor].reduce((a, b) => tierIndex(b) > tierIndex(a) ? b : a, ""); m.tierAt = at; } }

  // ── کیف پول در صندوق: فقط زیبایی، سقف کلاس، مضرب ۱۰٬۰۰۰ ریال ──
  function walletCap(rows = []) { return rows.reduce((s, r) => s + Math.floor((r.net ?? r.price) * (caps[r.service?.clubClass] || 0) / 100), 0); }
  function walletCheck(pid, amount, ctx = {}) {
    if (amount % POINT) fail("مبلغ کیف پول باید مضرب ۱۰٬۰۰۰ ریال (یک امتیاز) باشد.");
    const cap = walletCap(ctx.billRows); if (!cap) fail("امتیاز فقط در خدمات زیبایی خرج می‌شود؛ جراحی، آمپول، ویزیت و پودر با امتیاز پرداخت نمی‌شوند.");
    if (amount > cap) fail(`سقف پرداخت با امتیاز در این صورتحساب ${cap} ریال است.`);
    if (balance(pid) * POINT < amount) fail(`موجودی کیف پول ${balance(pid) * POINT} ریال است.`);
  }
  fin?.setWalletHook?.({ check: walletCheck });

  // ── پیامک: قالب، خط، قواعد زمان و سقف ─────────────────────────
  const lines = [{ id: "line-service", name: "خط خدماتی (یادآور و اطلاع‌رسانی)", kinds: ["clinical", "service"] }, { id: "line-promo", name: "خط تبلیغاتی", kinds: ["promo"] }];
  const kindNames = { clinical: "بالینی", service: "خدماتی", promo: "تبلیغاتی" };
  const templates = [
    ["welcome", "خوش‌آمد باشگاه (روز ۱ بعد عمل)", "service", "{نام} عزیز، به خانوادهٔ کلینیک دکتر ایرانمنش خوش آمدید. {امتیاز} امتیاز برای خدمات زیبایی به کیف پول شما واریز شد و عضو {سطح} شدید. کد معرفی شما: {کد}"],
    ["visit", "یادآور ویزیت پیگیری", "clinical", "{نام} عزیز، {تاریخ} نوبت ویزیت پیگیری شماست. حضور در این ویزیت امتیاز دارد. موجودی فعلی: {امتیاز} امتیاز."],
    ["expiry", "یادآور انقضای امتیاز", "service", "{نام} عزیز، {امتیاز} امتیاز شما تا {تاریخ} اعتبار دارد و در خدمات زیبایی قابل استفاده است."],
    ["hair", "آموزش ریزش موی ماه ۳", "clinical", "{نام} عزیز، ریزش موی موقت حدود ماه سوم بعد از عمل شایع است؛ پروتئین کافی و مکمل‌ها را طبق برنامه مصرف کنید."],
    ["nps", "نظرسنجی ۹ ماهه", "service", "{نام} عزیز، از ۰ تا ۱۰ چقدر کلینیک را به دوستانتان پیشنهاد می‌کنید؟ لطفاً فقط عدد را پاسخ دهید."],
    ["referral", "دعوت به معرفی", "promo", "{نام} عزیز، اگر عزیزی در مسیر لاغری دارید، با کد {کد} معرفی‌اش کنید؛ بعد از عمل او برای هر دو امتیاز هدیه دارد. لغو۱۱"],
    ["ampoule-back", "بازگشت بیمار آمپول", "promo", "{نام} عزیز، ادامهٔ درمان نتیجه را ماندگار می‌کند. برای نوبت تزریق بعدی با ما تماس بگیرید. موجودی امتیاز: {امتیاز}. لغو۱۱"],
    ["campaign", "جشنوارهٔ سطح", "promo", "{نام} عزیز، جشنوارهٔ ویژهٔ اعضای {سطح} باشگاه شروع شد. لغو۱۱"],
    ["reupload", "درخواست ارسال دوبارهٔ مدرک", "clinical", "{نام} عزیز، مدرک «{مدرک}» شما تأیید نشد: {علت}. لطفاً از همان لینک دوباره بارگذاری کنید."],
    // اتوماسیون مسیر لید و بیمار (از اولین تماس تا باشگاه و زیبایی)
    ["j-welcome", "خوش‌آمد لید تازه", "service", "{نام} عزیز، درخواست شما در کلینیک دکتر ایرانمنش ثبت شد؛ کارشناس ما به‌زودی با شما تماس می‌گیرد."],
    ["j-missed", "تماس بی‌پاسخ با لید", "service", "{نام} عزیز، برای مشاوره با شما تماس گرفتیم و موفق نشدیم. هر زمان مناسب بود همین پیامک را پاسخ دهید تا تماس بگیریم."],
    ["j-nurture1", "آموزش: مسیر درمان چاقی", "promo", "{نام} عزیز، مسیر درمان چاقی با BMI شما تعیین می‌شود (رژیم، آمپول یا جراحی). برای ارزیابی رایگان BMI و نوبت ویزیت پاسخ دهید. لغو۱۱"],
    ["j-nurture2", "دعوت به ویزیت", "promo", "{نام} عزیز، هنوز برای ویزیت دکتر ایرانمنش نوبت نگرفته‌اید. نوبت‌های این هفته محدود است؛ برای رزرو پاسخ دهید. لغو۱۱"],
    ["j-nurture3", "آخرین یادآور لید", "promo", "{نام} عزیز، اگر سؤالی دربارهٔ هزینه، اقساط یا روند درمان دارید، کارشناس ما آمادهٔ پاسخ است. لغو۱۱"],
    ["j-reactivate", "بازگشت لید قدیمی", "promo", "{نام} عزیز، برنامهٔ این ماه کلینیک دکتر ایرانمنش برای شروع درمان چاقی آماده است. برای مشاوره پاسخ دهید. لغو۱۱"],
    ["j-booked", "تأیید نوبت", "clinical", "{نام} عزیز، نوبت شما برای {تاریخ} ساعت {ساعت} ثبت شد. لطفاً ۱۵ دقیقه زودتر تشریف بیاورید."],
    ["j-reminder", "یادآور نوبت فردا", "clinical", "{نام} عزیز، فردا {تاریخ} ساعت {ساعت} نوبت ویزیت دارید. در صورت تغییر برنامه پاسخ دهید."],
    ["j-noshow", "عدم حضور در نوبت", "service", "{نام} عزیز، دیروز در نوبت‌تان موفق به دیدارتان نشدیم. برای تعیین نوبت جدید همین پیامک را پاسخ دهید."],
    ["j-decide1", "پس از ویزیت: تصمیم", "service", "{نام} عزیز، ممنون از مراجعه. اگر برای تصمیم دربارهٔ عمل سؤالی دارید یا مشاورهٔ مالی و اقساط می‌خواهید، پاسخ دهید."],
    ["j-decide2", "پس از ویزیت: تجربهٔ بیماران", "promo", "{نام} عزیز، تجربهٔ بیماران عمل‌شدهٔ کلینیک را در صفحهٔ اینستاگرام ما ببینید؛ برای هماهنگی عمل در خدمتیم. لغو۱۱"],
    ["j-preop", "آمادگی قبل عمل", "clinical", "{نام} عزیز، عمل شما {تاریخ} است. آزمایش‌ها و مدارک را از لینکی که فرستاده شده بارگذاری کنید و برنامهٔ تغذیهٔ قبل عمل را رعایت کنید."],
    ["j-preop1", "یادآور روز قبل عمل", "clinical", "{نام} عزیز، فردا روز عمل شماست. از ساعت ۱۲ شب ناشتا باشید و طبق هماهنگی در بیمارستان حاضر شوید."],
    ["j-cancel", "پس از لغو عمل", "service", "{نام} عزیز، برنامهٔ عمل شما لغو شد. هر زمان آماده بودید، برای زمان جدید پاسخ دهید."],
    ["j-fu-missed", "ویزیت پیگیری جاافتاده", "clinical", "{نام} عزیز، ویزیت پیگیری بعد از عمل شما انجام نشده است. برای سلامت شما مهم است؛ برای نوبت جدید پاسخ دهید."],
    ["j-ampoule", "یادآور تزریق بعدی", "clinical", "{نام} عزیز، زمان تزریق بعدی شما نزدیک است. برای هماهنگی نوبت پاسخ دهید."],
    ["j-beauty-next", "جلسهٔ بعدی زیبایی", "service", "{نام} عزیز، زمان جلسهٔ بعدی خدمت زیبایی شما رسیده است. موجودی امتیاز باشگاه: {امتیاز}."],
    ["j-beauty-consult", "پس از مشاورهٔ زیبایی", "promo", "{نام} عزیز، پیشنهاد مشاورهٔ زیبایی شما آماده است؛ امتیاز باشگاه هم در خرید قابل استفاده است. لغو۱۱"],
    ["upload-link", "لینک بارگذاری مدارک", "clinical", "{نام} عزیز، مدارک قبل از عمل را از این لینک بارگذاری کنید: {لینک}"],
  ].map(([id, name, kind, text]) => ({ id, name, kind, text }));
  const tehranFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" });
  const tehran = iso => { const p = Object.fromEntries(tehranFmt.formatToParts(new Date(iso)).map(x => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), weekday: p.weekday }; };
  const atTehran = (dateIso, h = 10, m = 0) => new Date(Date.UTC(...dateIso.split("-").map((v, i) => i === 1 ? v - 1 : +v), h, m) - 3.5 * 3600e3).toISOString();
  function allowedTime(iso, kind) {
    for (let i = 0; i < 10; i++) { const p = tehran(iso); if (p.hour < C.settings.startHour) iso = atTehran(p.date, C.settings.startHour); else if (p.hour >= C.settings.endHour) iso = atTehran(addDays(p.date, 1), C.settings.startHour); else if (kind === "promo" && p.weekday === "Fri") iso = atTehran(addDays(p.date, 1), C.settings.startHour); else return iso; }
    return iso;
  }
  const fill = (text, vars) => text.replace(/\{([^}]+)\}/g, (_, k) => vars[k] ?? "");
  const parts = t => Math.max(1, Math.ceil([...t].length / 70));
  function varsFor(pid, extra = {}) { const m = C.members[pid], tier = tiers.find(t => t.id === m?.tier); return { "نام": d.people.find(p => p.id === pid)?.name || "", "امتیاز": String(balance(pid)), "کد": m?.code || "", "سطح": tier?.name || "", ...extra }; }
  function queueSms(pid, templateId, { extra = {}, at, key, campaignId = "", text: custom } = {}) {
    if (key && C.sms.some(s => s.key === key)) return null;
    const t = templates.find(x => x.id === templateId) || fail("قالب پیامک را انتخاب کنید.");
    const pPerson = d.people.find(p => p.id === pid) || fail("گیرنده معتبر نیست.");
    const text = fill(custom || t.text, varsFor(pid, extra)), when = allowedTime(at || d.now(), t.kind);
    // پیامک کلیددار (اتوماسیون مسیر بیمار و یادآورها) شناسهٔ ثابتِ همان کلید را می‌گیرد تا در چند مرورگر یکی شود.
    const s = { id: key && globalThis.clinicAuto ? globalThis.clinicAuto(`sms:${key}`)(() => nid("sms")) : nid("sms"), personId: pid, phoneKnown: !!pPerson.phone, templateId, kind: t.kind, line: lines.find(l => l.kinds.includes(t.kind)).id, text, parts: parts(text), scheduledAt: when, status: "queued", reason: "", campaignId, key: key || "", at: d.now() };
    if (t.kind === "promo") {
      if (C.members[pid]?.optOutPromo) Object.assign(s, { status: "blocked", reason: "انصراف از پیامک تبلیغاتی" });
      else { const wk = tehran(when).date, n = C.sms.filter(x => x.personId === pid && x.kind === "promo" && ["queued", "sent", "delivered"].includes(x.status) && Math.abs(diffDays(tehran(x.scheduledAt).date, wk)) < 7).length; if (n >= C.settings.promoPerWeek) Object.assign(s, { status: "blocked", reason: `سقف ${C.settings.promoPerWeek} پیامک تبلیغاتی در هفته` }); }
    }
    C.sms.push(s); return s;
  }
  // ارسال: در دمو شبیه‌سازی (تحویل‌شده)؛ با درگاه واقعی، opts.gateway(sms) وضعیت را برمی‌گرداند.
  function dispatch(nowIso = d.now()) {
    if (C.settings.gateway === "off") return 0; // درگاه وصل نیست: پیامک در صف می‌ماند و چیزی شبیه‌سازی نمی‌شود
    let n = 0;
    for (const s of C.sms.filter(x => x.status === "queued" && x.scheduledAt <= nowIso)) {
      const cost = s.parts * C.settings.partCost; if (C.settings.credit < cost) { s.status = "failed"; s.reason = "اعتبار پنل کافی نیست"; continue; }
      const r = opts.gateway ? opts.gateway(s) : { status: "delivered" };
      s.status = r.status || "sent"; s.reason = r.reason || ""; s.sentAt = nowIso; if (s.status !== "failed") C.settings.credit -= cost; n++;
    }
    return n;
  }
  const segments = { all: "همهٔ اعضا", preop: "قبل از جراحی (ویزیت‌شده، عمل‌نکرده)", postop: "بعد از جراحی", ampoule: "آمپول", ampouleActive: "آمپول فعال (≤۱۴ روز)", ampouleRisk: "آمپول در خطر (۱۵ تا ۳۰ روز)", ampouleLost: "آمپول ریزش‌کرده (۳۱ تا ۱۵۰ روز)", beauty: "زیبایی" };
  function lastDose(pid) { const ds = st.cases.filter(c => c.personId === pid).flatMap(c => c.doses || []).map(x => x.date).sort(); return ds.at(-1) || ""; }
  function segmentOf(pid) {
    const out = new Set(["all"]), cs = st.cases.filter(c => c.personId === pid);
    const done = st.surgeries.some(s => s.status === "completed" && cs.some(c => c.id === s.caseId));
    if (done) out.add("postop"); else if (cs.some(c => c.service === "surgery")) out.add("preop");
    const ld = lastDose(pid); if (ld) { out.add("ampoule"); const g = diffDays(ld, today()); if (g <= 14) out.add("ampouleActive"); else if (g <= 30) out.add("ampouleRisk"); else if (g <= 150) out.add("ampouleLost"); }
    if (cs.some(c => c.service === "beauty") || fin?.data.bills.some(b => b.patientId === pid && b.rows.some(r => r.service.sectionId === "s-beauty"))) out.add("beauty");
    return out;
  }
  function campaign({ name, templateId, segment = "all", tier = "", at }) {
    if (!String(name || "").trim()) fail("نام کمپین را بنویسید.");
    if (!segments[segment]) fail("بخش مخاطب معتبر نیست.");
    const id = nid("camp"), res = { id, name, queued: 0, blocked: 0 };
    for (const m of Object.values(C.members)) { if (tier && m.tier !== tier) continue; if (!segmentOf(m.personId).has(segment)) continue; const s = queueSms(m.personId, templateId, { at, campaignId: id, extra: { "تاریخ": "" } }); if (s.status === "blocked") res.blocked++; else res.queued++; }
    return res;
  }
  function inbound(pid, text) {
    const t = String(text || "").trim().replace(/[۰-۹]/g, x => "۰۱۲۳۴۵۶۷۸۹".indexOf(x));
    const m = member(pid);
    if (/^(لغو|لغو11|11|stop)$/i.test(t)) { m.optOutPromo = true; return "انصراف از پیامک تبلیغاتی ثبت شد؛ یادآورهای بالینی ادامه دارد."; }
    if (/^(10|[0-9])$/.test(t)) { recordNps(pid, Number(t)); return `نظر ${t} از ۱۰ ثبت شد.`; }
    return "پیام دریافت شد.";
  }
  function recordNps(pid, score) {
    if (!Number.isInteger(score) || score < 0 || score > 10) fail("امتیاز نظرسنجی ۰ تا ۱۰ است.");
    member(pid); C.nps.push({ personId: pid, score, date: today() });
    if (score <= 6) task(pid, today(), "پیگیری نارضایتی (NPS ≤ ۶)", "support", `nps-low:${pid}:${C.nps.length}`);
    if (score >= 9) queueSms(pid, "referral", { key: `nps-ref:${pid}:${C.nps.length}` });
  }

  // ── وظیفه‌های مشاور پوست و مو و پشتیبانی ───────────────────────
  function task(pid, due, title, owner, key) { if (C.tasks.some(t => t.key === key)) return null; const t = { id: nid("ct"), personId: pid, due, title, owner, key, status: "open" }; C.tasks.push(t); return t; }
  function closeTask(tid, { result, needs = [], note = "" }) {
    const t = C.tasks.find(x => x.id === tid) || fail("وظیفه پیدا نشد."); if (t.status !== "open") fail("این وظیفه بسته است.");
    if (!callResults.includes(result)) fail("نتیجهٔ تماس را انتخاب کنید."); if (needs.some(n => !needTags.includes(n))) fail("برچسب نیاز معتبر نیست.");
    if (["تماس مجدد", "بعداً"].includes(result)) task(t.personId, addDays(today(), 3), `${t.title} (تماس مجدد)`, t.owner, `${t.key}:again:${C.seq}`);
    Object.assign(t, { status: "done", result, needs, note, doneAt: today() }); const m = member(t.personId); m.needs = [...new Set([...m.needs, ...needs])];
    if (needs.includes("مو")) queueSms(t.personId, "hair", { key: `hair:${t.personId}` });
    return t;
  }

  // ── ارجاع دوطرفه ─────────────────────────────────────────────
  const hasInvoice = pid => fin?.data.bills.some(b => b.patientId === pid) || st.surgeries.some(s => s.status === "completed" && st.cases.some(c => c.id === s.caseId && c.personId === pid)) || st.cases.some(c => c.personId === pid && c.doses?.length);
  function registerReferral(code, referredPid) {
    const ref = Object.values(C.members).find(m => m.code === String(code || "").trim().toUpperCase()) || fail("کد معرف پیدا نشد.");
    if (ref.personId === referredPid) fail("معرف و معرفی‌شده نمی‌توانند یک نفر باشند.");
    if (C.referrals.some(r => r.referredPid === referredPid && r.status !== "void")) fail("این فرد قبلاً معرف دارد؛ هر نفر فقط یک معرف دارد.");
    if (hasInvoice(referredPid)) fail("کد معرف فقط پیش از اولین فاکتور ثبت می‌شود.");
    member(referredPid); const r = { id: nid("ref"), referrerPid: ref.personId, referredPid, status: "pending", kind: "", date: today() }; C.referrals.push(r); return r;
  }
  const options = { A: "۵٬۰۰۰ امتیاز", B: "پکیج مو ویژهٔ اسلیو رایگان", C: "پکیج ۵ جلسه‌ای لاغری رایگان" };
  function chooseReward(rid, option) {
    const r = C.referrals.find(x => x.id === rid) || fail("ارجاع پیدا نشد."); if (r.status !== "choose") fail("این ارجاع منتظر انتخاب پاداش نیست."); if (!options[option]) fail("یکی از سه گزینهٔ پاداش را انتخاب کنید.");
    if (option === "A") earn(r.referrerPid, 5000, today(), "referral", "پاداش ارجاع اول جراحی", `ref:${r.id}:A`);
    else C.gifts.push({ id: nid("gift"), personId: r.referrerPid, name: options[option], date: today(), source: r.id, used: false });
    r.status = "released"; r.option = option; return r;
  }
  function referralSync() {
    for (const r of C.referrals.filter(x => x.status === "pending")) {
      const cs = st.cases.filter(c => c.personId === r.referredPid), sur = st.surgeries.filter(s => cs.some(c => c.id === s.caseId));
      const done = sur.find(s => s.status === "completed"), settled = fin ? fin.balance("010303", `party:${r.referredPid}`) <= 0 : true;
      if (!done && sur.length && sur.every(s => s.status === "cancelled")) { r.status = "void"; continue; }
      if (done && settled) {
        r.kind = isObesity(done.type) ? "obesity" : "surgery";
        const n = C.referrals.filter(x => x.referrerPid === r.referrerPid && ["released", "choose"].includes(x.status) && x.id !== r.id && ["obesity", "surgery"].includes(x.kind)).length;
        earn(r.referredPid, 1000, today(), "referral", "خوش‌آمد معرفی‌شده", `ref:${r.id}:welcome`);
        if (n === 0) { r.status = "choose"; continue; }
        earn(r.referrerPid, 5000, today(), "referral", `ارجاع ${n + 1}`, `ref:${r.id}:ladder`);
        const m = member(r.referrerPid); if (n === 1) { m.tierFloor = "gold"; lift(m); } else m.title = "سفیر"; r.status = "released"; continue;
      }
      const doses = cs.flatMap(c => c.doses || []); if (!done && doses.length >= 2) { r.kind = "ampoule"; earn(r.referrerPid, 500, today(), "referral", "ارجاع آمپول حضوری", `ref:${r.id}:amp`); earn(r.referredPid, 300, today(), "referral", "معرفی‌شدهٔ آمپول", `ref:${r.id}:amp2`); r.status = "released"; }
    }
  }

  // ── همگام‌سازی خودکار از مسیر بیمار و مالی (یک‌بار برای هر رویداد) ──
  function sync() {
    const t = today(), once = (k, fn) => { if (C.synced[k]) return; C.synced[k] = true; (globalThis.clinicAuto || (x => f => f()))(k)(fn); };
    for (const s of st.surgeries.filter(s => s.status === "completed" && !s.importedHistorical)) {
      const c = st.cases.find(x => x.id === s.caseId); if (!c) continue; const pid = c.personId, day0 = s.actualDate || s.date;
      once(`surgery:${s.id}`, () => {
        member(pid, day0);
        if (isObesity(s.type)) { earn(pid, 1500, day0, "earn", `روز عمل · ${s.type}`, `surgery:${s.id}`); queueSms(pid, "welcome", { at: atTehran(addDays(day0, 1), 10), key: `welcome:${s.id}` }); }
        if (isObesity(s.type)) for (const [n, title] of [[28, "تماس اول مشاور پوست و مو (فقط مراقبت)"], [58, "تماس دوم مشاور: کشف نیاز و آموزش"], [85, "تماس مشاور ۵ روز قبل ویزیت ۳ ماهه"], [175, "تماس مشاور ۵ روز قبل ویزیت ۶ ماهه"], [265, "تماس مشاور ۵ روز قبل ویزیت ۹ ماهه"]]) task(pid, addDays(day0, n), title, "beauty", `adv:${s.id}:${n}`);
      });
      for (const f of st.followups.filter(f => f.surgeryId === s.id)) {
        if (f.status === "done") once(`fu:${f.id}`, () => { const pts = followupPoints[f.days]; if (pts && isObesity(s.type)) earn(pid, pts, t, "earn", `حضور در ${f.label}`, `fu:${f.id}`); if (f.days === 270) queueSms(pid, "nps", { key: `nps:${s.id}` }); });
        else if (f.dueDate >= t) for (const before of [2, 1]) { const at = addDays(f.dueDate, -before); if (at >= t) queueSms(pid, "visit", { at: atTehran(at, 10), key: `visit:${f.id}:${before}`, extra: { "تاریخ": f.dueDate } }); }
      }
    }
    for (const c of st.cases) {
      const doses = (c.doses || []).slice().sort((a, b) => a.date.localeCompare(b.date));
      doses.forEach((x, i) => once(`dose:${x.id}`, () => { member(c.personId, x.date); earn(c.personId, dosePoints(x.dose), x.date, "earn", `تزریق ${i + 1} · ${x.medicine} ${x.dose}`, `dose:${x.id}`); if (streak[i + 1]) earn(c.personId, streak[i + 1], x.date, "earn", `پاداش تداوم: تزریق ${i + 1}`, `streak:${c.id}:${i + 1}`); }));
      const ld = doses.at(-1)?.date; if (ld) { const g = diffDays(ld, t); if (g >= 15 && g <= 30) task(c.personId, t, "بیمار آمپول در خطر (۱۵ تا ۳۰ روز بدون تزریق)", "support", `risk:${c.id}:${ld}`); if (g >= 31 && g <= 150) queueSms(c.personId, "ampoule-back", { key: `lost:${c.id}:${ld}` }); }
    }
    for (const p of st.productPurchases || []) once(`buy:${p.id}`, () => { const c = st.cases.find(x => x.id === p.caseId); if (c && /پودر|پروتئین|وی/.test(p.product)) earn(c.personId, 300 * (p.quantity || 1), p.date, "earn", `خرید ${p.product}`, `buy:${p.id}`); });
    for (const b of (fin?.data.bills || []).filter(b => !b.importedHistorical)) once(`bill:${b.id}`, () => {
      member(b.patientId, b.date); let pts = 0;
      for (const r of b.rows) { const net = r.net ?? r.price; if (r.service.sectionId === "s-beauty") pts += Math.floor(net * 0.05 / POINT); else if (r.service.sectionId === "s-products") pts += 300 * (r.qty || 1); else if (r.service.sectionId !== "s-ampoule") pts += visitPoints.find(([re]) => re.test(r.service.name))?.[1] || 0; }
      if (pts) earn(b.patientId, pts, b.date, "earn", "صورتحساب پذیرش", `bill:${b.id}`);
      const w = b.payments.filter(p => p.method === "wallet").reduce((s, p) => s + Number(p.amount), 0); if (w) spend(b.patientId, w / POINT, b.date, "پرداخت با کیف پول در صندوق", `wallet:${b.id}`);
    });
    for (const l of C.ledger.filter(l => l.points > 0 && remaining(l) > 0)) {
      for (const n of [30, 7]) if (diffDays(t, l.expires) <= n && diffDays(t, l.expires) >= 0) queueSms(l.personId, "expiry", { key: `exp${n}:${l.id}`, extra: { "تاریخ": l.expires } });
      if (l.expires < t && !C.ledger.some(x => x.key === `expire:${l.id}`)) { const r = remaining(l); l.used = l.points; C.ledger.push({ id: nid("pt"), personId: l.personId, kind: "expire", points: -r, used: 0, date: l.expires, expires: l.expires, note: "انقضای ۱۸۰ روزه", key: `expire:${l.id}` }); }
    }
    referralSync();
    journeySync();
    once(`review:${t.slice(0, 7)}`, () => reviewTiers(t));
    dispatch();
  }

  function gift(pid, points, note, days = 60) { if (!String(note || "").trim()) fail("علت امتیاز هدیه را بنویسید."); return earn(pid, Number(points), today(), "gift", note, "", Number(days)); }
  // ── اتوماسیون هوشمند پیامکی مسیر بیمار: هر قاعده رفتار را در لحظهٔ اجرا می‌سنجد؛ اگر بیمار جلو رفته باشد پیام مرحلهٔ قبل نمی‌رود. ──
  const journeyRules = [
    ["j-welcome", "لید تازه ثبت شد (همان روز)"], ["j-missed", "پیگیری فروش انجام شد ولی هنوز نوبتی نیست (۱ روز بعد)"], ["j-nurture1", "لید ۳ روز بدون نوبت"], ["j-nurture2", "لید ۷ روز بدون نوبت"], ["j-nurture3", "لید ۱۴ روز بدون نوبت"], ["j-reactivate", "لید ۳۰ روز و بعد هر ۳۰ روز بدون نوبت (حداکثر ۳ بار)"],
    ["j-booked", "نوبت ثبت شد"], ["j-reminder", "یک روز قبل از نوبت"], ["j-noshow", "عدم حضور (صبح روز بعد ساعت ۱۰، یک بار برای هر نوبت)"], ["j-decide1", "۳ روز بعد از ویزیت بدون رزرو عمل"], ["j-decide2", "۱۴ روز بعد از ویزیت بدون رزرو عمل"],
    ["j-preop", "عمل رزرو شد (آمادگی)"], ["j-preop1", "یک روز قبل از عمل"], ["j-cancel", "لغو عمل (۷ روز بعد دعوت دوباره)"], ["j-fu-missed", "ویزیت پیگیری بعد عمل ۳ روز عقب افتاد"],
    ["j-ampoule", "۶ روز بعد از آخرین تزریق"], ["j-beauty-next", "۴۰ روز بعد از خدمت دستگاهی زیبایی"], ["j-beauty-consult", "۷ روز بعد از مشاورهٔ زیبایی بدون خرید"],
  ].map(([id, when]) => ({ id, when, name: templates.find(t => t.id === id)?.name || id }));
  C.settings.journey ||= Object.fromEntries(journeyRules.map(r => [r.id, true]));
  function journeySync() {
    const t = today(), on = id => C.settings.journey[id] !== false, ok = pid => d.people.some(p => p.id === pid && p.phone);
    const q = (pid, tid, key, extra = {}, at) => { if (on(tid) && ok(pid)) queueSms(pid, tid, { key: `journey:${key}`, extra, ...(at ? { at } : {}) }); };
    const apps = pid => st.appointments.filter(a => a.personId === pid);
    const surg = pid => st.surgeries.filter(s => st.cases.some(c => c.id === s.caseId && c.personId === pid));
    for (const l of st.leads) {
      if (l.importedHistorical) continue;
      const pid = l.personId, born = (l.receivedDate || l.history?.[0]?.at || t).slice(0, 10), age = diffDays(born, t);
      if (age < 0 || age > 120) continue;
      const booked = apps(pid).length > 0;
      if (age <= 1) q(pid, "j-welcome", `welcome:${l.id}`);
      if (booked) continue;
      const tried = st.salesFollowups.filter(f => f.leadId === l.id && f.status !== "open");
      if (tried.length && diffDays(tried.at(-1).doneAt?.slice(0, 10) || born, t) >= 1) q(pid, "j-missed", `missed:${l.id}`);
      if (age >= 3 && age < 7) q(pid, "j-nurture1", `n1:${l.id}`); if (age >= 7 && age < 14) q(pid, "j-nurture2", `n2:${l.id}`); if (age >= 14 && age < 30) q(pid, "j-nurture3", `n3:${l.id}`);
      if (age >= 30) { const k = Math.min(3, Math.floor(age / 30)); q(pid, "j-reactivate", `re:${l.id}:${k}`); }
    }
    for (const a of st.appointments) {
      if (a.importedHistorical) continue;
      const pid = a.personId, extra = { "تاریخ": a.date, "ساعت": a.time || "" };
      if (a.status === "booked" && a.date >= t) { q(pid, "j-booked", `booked:${a.id}`, extra); if (diffDays(t, a.date) === 1) q(pid, "j-reminder", `rem:${a.id}`, extra); }
      if (a.status === "no_show" && diffDays(a.date, t) >= 0 && diffDays(a.date, t) <= 2 && !apps(pid).some(b => b.date > a.date)) q(pid, "j-noshow", `noshow:${a.id}`, {}, atTehran(addDays(a.date, 1), 10)); // صبح روز بعد؛ کلید یکتا = یک بار
      if (a.status === "arrived" && a.service === "surgery" && !surg(pid).some(s => s.status !== "cancelled")) { const g = diffDays(a.date, t); if (g >= 3 && g < 14) q(pid, "j-decide1", `dec1:${a.id}`); if (g >= 14 && g < 60) q(pid, "j-decide2", `dec2:${a.id}`); }
    }
    for (const s of st.surgeries) {
      if (s.importedHistorical) continue;
      const c = st.cases.find(x => x.id === s.caseId); if (!c) continue; const pid = c.personId, extra = { "تاریخ": s.date };
      if (s.status === "planned" && s.date >= t) { q(pid, "j-preop", `preop:${s.id}`, extra); if (diffDays(t, s.date) === 1) q(pid, "j-preop1", `preop1:${s.id}`, extra); }
      if (s.status === "cancelled" && !surg(pid).some(x => x.status === "planned")) { const g = diffDays((s.cancelledAt || s.date).slice(0, 10), t); if (g >= 7 && g < 60) q(pid, "j-cancel", `cancel:${s.id}`); }
    }
    for (const f of st.followups) if (f.status !== "done" && f.periodUnit !== "hours" && diffDays(f.dueDate, t) >= 3 && diffDays(f.dueDate, t) < 30) { const c = st.cases.find(x => x.id === f.caseId); if (c) q(c.personId, "j-fu-missed", `fu:${f.id}`); }
    for (const c of st.cases) { const ld = (c.doses || []).map(x => x.date).sort().at(-1); if (ld && diffDays(ld, t) >= 6 && diffDays(ld, t) <= 10) q(c.personId, "j-ampoule", `amp:${c.id}:${ld}`); }
    const B = st.beauty; if (B) {
      for (const s of B.sales) if (s.lines.some(l => /لیزر|RF|کرایو|لاغری/.test(`${l.name} ${l.category}`))) { const g = diffDays(s.date, t); if (g >= 40 && g < 70 && !B.sales.some(o => o.personId === s.personId && o.date > s.date)) q(s.personId, "j-beauty-next", `bnext:${s.id}`); }
      for (const x of B.consults) { const g = diffDays(x.date, t); if (g >= 7 && g < 30 && !B.sales.some(o => o.personId === x.personId && o.date >= x.date)) q(x.personId, "j-beauty-consult", `bcons:${x.id}`); }
    }
  }
  const journeyStats = () => journeyRules.map(r => { const xs = C.sms.filter(m => m.templateId === r.id); return { ...r, on: C.settings.journey[r.id] !== false, queued: xs.filter(m => m.status === "queued").length, sent: xs.filter(m => ["sent", "delivered"].includes(m.status)).length, blocked: xs.filter(m => m.status === "blocked").length }; });
  const api = { setGateway: fn => { opts.gateway = fn; }, journeyRules, journeySync, journeyStats, POINT, EXPIRY, tiers, caps, capNames, followupPoints, streak, dosePoints, needTags, callResults, lines, templates, kindNames, segments, options, data: C, settings: C.settings,
    member, balance, earned12, computedTier, earn, spend, gift, reviewTiers, walletCap, walletCheck, queueSms, dispatch, campaign, inbound, recordNps, segmentOf, lastDose, task, closeTask, registerReferral, chooseReward, sync, allowedTime, tehran, atTehran };
  C.api = api; return api;
}
// END CLUB MODEL

// ── صفحه‌ها: «باشگاه مشتریان» و «پنل پیامک» (فضای ارتباط با بیمار) ──────────
const club = createClub(demo, typeof fin === "object" ? fin : null, () => todayISO);
const clubState = { tab: "members", tier: "", segment: "all", open: "", smsTab: "send", smsStatus: "all" };
const pts = n => `${Number(n || 0).toLocaleString("fa-IR")} امتیاز`;
const smsStatusNames = { queued: "در صف", sent: "ارسال‌شده", delivered: "تحویل‌شده", blocked: "متوقف (قاعده)", failed: "ناموفق" };
function renderClub() {
  const root = byId("club-root"); if (!root) return; root.replaceChildren(); club.sync();
  if (clubState.open) return renderMember(root, clubState.open);
  clubTabs(root, { members: "اعضا", tasks: "وظایف مشاور و پشتیبان", referrals: "ارجاع‌ها", rules: "قواعد امتیاز" }, clubState.tab, k => { clubState.tab = k; renderClub(); });
  if (clubState.tab === "members") {
    const bar = el("div", undefined, "panel list-filters"); bar.append(selectFilter("سطح", [["", "همه"], ...club.tiers.map(t => [t.id, t.name])], clubState.tier, v => { clubState.tier = v; renderClub(); }), selectFilter("بخش", Object.entries(club.segments), clubState.segment, v => { clubState.segment = v; renderClub(); }), action("عضویت بیمار", () => { const pid = byId("club-join")?.value; guarded("club-status", () => { club.member(pid); renderClub(); message("club-status", "عضو شد."); }); }));
    const sel = el("select"); sel.id = "club-join"; sel.setAttribute("aria-label", "بیمار برای عضویت"); options(sel, demo.people.map(p => ({ id: p.id, name: p.name }))); bar.append(sel); root.append(bar);
    const ms = Object.values(club.data.members).filter(m => (!clubState.tier || m.tier === clubState.tier) && club.segmentOf(m.personId).has(clubState.segment));
    const cards = el("div", undefined, "demo-metrics"); for (const t of club.tiers) { const x = el("article", undefined, "panel demo-metric"); x.append(el("span", t.name), el("strong", faDigits(Object.values(club.data.members).filter(m => m.tier === t.id).length)), el("small", `از ${faDigits(t.min)} امتیاز در ۱۲ ماه`, "muted")); cards.append(x); } root.append(cards);
    const body = finTable(root, ["عضو", "سطح", "موجودی", "ارزش کیف پول", "کد معرف", "بخش"], [], ""); body.replaceChildren();
    for (const m of ms) rowWith(body, person(m.personId), () => { clubState.open = m.personId; renderClub(); }, [club.tiers.find(t => t.id === m.tier)?.name || "بدون سطح", pts(club.balance(m.personId)), rial(club.balance(m.personId) * club.POINT), m.code, [...club.segmentOf(m.personId)].filter(s => s !== "all").map(s => club.segments[s]).join("، ") || "—"]);
    if (!ms.length) emptyRow(body, "عضوی با این فیلتر نیست. بیمار با اولین خدمت پولی یا عمل خودکار عضو می‌شود.", 6);
  }
  if (clubState.tab === "tasks") {
    const open = club.data.tasks.filter(t => t.status === "open").sort((a, b) => a.due.localeCompare(b.due));
    const body = finTable(root, ["بیمار", "موعد", "کار", "مسئول", "نتیجه", "نیاز", ""], [], ""); body.replaceChildren();
    for (const t of open) { const tr = el("tr"), res = finSel(club.callResults.map(x => [x, x]), "", "نتیجهٔ تماس"), need = finSel(club.needTags.map(x => [x, x]), "", "برچسب نیاز"); for (const c of [person(t.personId), `${jalaliText(t.due)}${t.due < todayISO ? " · گذشته" : ""}`, t.title, t.owner === "beauty" ? "مشاور پوست و مو" : "پشتیبانی"]) tr.append(el("td", c)); for (const n of [res, need]) { const td = el("td"); td.append(n); tr.append(td); } const td = el("td"); td.append(action("ثبت", () => guarded("club-status", () => { club.closeTask(t.id, { result: res.value, needs: need.value ? [need.value] : [] }); renderClub(); message("club-status", "نتیجهٔ تماس ثبت شد."); }), "text-button")); tr.append(td); body.append(tr); }
    if (!open.length) emptyRow(body, "وظیفهٔ بازی نیست. روزهای ۲۸ و ۵۸ بعد عمل و ۵ روز قبل ویزیت‌های ۳، ۶ و ۹ ماهه خودکار ساخته می‌شود.", 7);
  }
  if (clubState.tab === "referrals") {
    finTable(root, ["معرف", "معرفی‌شده", "تاریخ", "نوع", "وضعیت", "اقدام"], club.data.referrals.map(r => [person(r.referrerPid), person(r.referredPid), jalaliText(r.date), { obesity: "جراحی چاقی", surgery: "جراحی", ampoule: "آمپول حضوری" }[r.kind] || "—", { pending: "منتظر انجام خدمت و تسویه", choose: "منتظر انتخاب پاداش", released: `آزاد شد${r.option ? ` · ${club.options[r.option]}` : ""}`, void: "باطل (کنسلی)" }[r.status], r.status === "choose" ? (() => { const s = finSel(Object.entries(club.options), "A"), w = el("span"); w.append(s, action("ثبت انتخاب", () => guarded("club-status", () => { club.chooseReward(r.id, s.value); renderClub(); }), "text-button")); return w; })() : "—"]), "ارجاعی ثبت نشده است. کد معرف در پروندهٔ عضو، پیش از اولین فاکتور ثبت می‌شود.");
  }
  if (clubState.tab === "rules") {
    root.append(el("p", `هر امتیاز = ${rial(club.POINT)}؛ اعتبار ${faDigits(club.EXPIRY)} روز؛ خرج فقط در زیبایی. پاداش ارجاع همیشه امتیاز یا خدمت است، نه پول نقد.`, "data-message"));
    finTable(root, ["نقطهٔ تماس جراحی", "امتیاز"], [["روز عمل (چاقی)", pts(1500)], ...Object.entries(club.followupPoints).map(([k, v]) => [`ویزیت روز ${faDigits(k)}`, pts(v)])], "");
    finTable(root, ["آمپول و سایر", "امتیاز"], [["هر تزریق (۲.۵ تا ۱۰)", "۱۵۰ تا ۴۵۰ بر اساس دوز"], ...Object.entries(club.streak).map(([k, v]) => [`پاداش تداوم تزریق ${faDigits(k)}`, pts(v)]), ["هر پودر پروتئین", pts(300)], ["ویزیت پولی", "۱۰۰ تا ۱۵۰"], ["خرید زیبایی", "۵٪ مبلغ"]], "");
    finTable(root, ["سقف خرج در صندوق", ""], Object.values(club.capNames).map(x => [x, ""]), "");
  }
}
function renderMember(root, pid) {
  const m = club.member(pid), tier = club.tiers.find(t => t.id === m.tier);
  root.append(action("بازگشت به اعضا", () => { clubState.open = ""; renderClub(); }, "text-button cc-back"), recordHead(person(pid), `کد معرف ${m.code}${m.title ? ` · ${m.title}` : ""}`, el("span", tier?.name || "بدون سطح", "tag success")));
  const cards = el("div", undefined, "demo-metrics"); for (const [l, v, f] of [["موجودی", pts(club.balance(pid)), rial(club.balance(pid) * club.POINT)], ["کسب‌شده در ۱۲ ماه", pts(club.earned12(pid)), "مبنای سطح"], ["نیازها", m.needs.join("، ") || "—", "از تماس مشاور"], ["پیامک تبلیغاتی", m.optOutPromo ? "انصراف داده" : "فعال", ""]]) { const x = el("article", undefined, "panel demo-metric"); x.append(el("span", l), el("strong", v), el("small", f, "muted")); cards.append(x); } root.append(cards);
  finTable(root, ["تاریخ", "نوع", "امتیاز", "انقضا", "شرح"], club.data.ledger.filter(l => l.personId === pid).slice().reverse().map(l => [jalaliText(l.date), { earn: "کسب", gift: "هدیه", referral: "ارجاع", spend: "خرج", expire: "انقضا" }[l.kind], faDigits(l.points), l.points > 0 ? jalaliText(l.expires) : "—", l.note]), "هنوز امتیازی ندارد.");
  const f = el("form", undefined, "panel bt-form"), g = section(f, "اقدام‌ها", "کد معرف فقط پیش از اولین فاکتور؛ امتیاز هدیه فقط مدیر.");
  const code = field(g, "کد معرف این بیمار", textInput("", 12)), gp = field(g, "امتیاز هدیه", textInput("", 6)), note = field(g, "علت هدیه", textInput("", 100)), nps = field(g, "نظرسنجی (۰ تا ۱۰)", textInput("", 2)), tpl = field(g, "ارسال پیامک", finSel(club.templates.map(t => [t.id, `${t.name} (${club.kindNames[t.kind]})`]), "", "بدون پیامک"));
  actionsBar(f, submitButton("ثبت"));
  f.addEventListener("submit", e => { e.preventDefault(); guarded("club-status", () => {
    const done = [];
    if (code.value.trim()) { club.registerReferral(code.value, pid); done.push("معرف ثبت شد"); }
    if (gp.value.trim()) { if (internal.me !== "manager") throw new Error("امتیاز هدیه فقط با مدیر است؛ «کاربر» بالای صفحه را عوض کنید."); club.gift(pid, Number(normalizeDigits(gp.value)), note.value); done.push("امتیاز هدیه واریز شد"); }
    if (nps.value.trim()) { club.recordNps(pid, Number(normalizeDigits(nps.value))); done.push("نظرسنجی ثبت شد"); }
    if (tpl.value) { const s = club.queueSms(pid, tpl.value); done.push(s.status === "blocked" ? `پیامک متوقف شد: ${s.reason}` : "پیامک در صف ارسال"); }
    if (!done.length) throw new Error("یکی از اقدام‌ها را پر کنید."); club.sync(); renderClub(); message("club-status", done.join("؛ ") + ".");
  }); });
  root.append(f);
}
function renderSms() {
  const root = byId("sms-root"); if (!root) return; root.replaceChildren(); club.sync();
  root.append(el("p", "برای شروع، نوع ارسال و مخاطب را انتخاب کنید، قالب را در پیش‌نمایش ببینید و تاریخ را مشخص کنید. وضعیت هر پیام را در «صف و گزارش ارسال» ببینید؛ درگاه قطع باشد پیام ارسال نمی‌شود.", "panel data-message"));
  const S = club.settings, cards = el("div", undefined, "demo-metrics");
  for (const [l, v, f] of [["اعتبار پنل", rial(S.credit), `هر بخش ${rial(S.partCost)}`], ["در صف", faDigits(club.data.sms.filter(s => s.status === "queued").length), "ساعت ۹ تا ۲۱ تهران"], ["تحویل‌شده", faDigits(club.data.sms.filter(s => s.status === "delivered").length), ""], ["متوقف با قاعده", faDigits(club.data.sms.filter(s => s.status === "blocked").length), "سقف هفتگی یا انصراف"], ["درگاه", S.gateway === "demo" ? "شبیه‌سازی دمو" : S.gateway === "off" ? "وصل نشده؛ ارسالی نیست" : "متصل از سرور", ""]]) { const x = el("article", undefined, "panel demo-metric"); x.append(el("span", l), el("strong", v), el("small", f, "muted")); cards.append(x); } root.append(cards);
  clubTabs(root, { send: "ارسال", journey: "اتوماسیون مسیر بیمار", log: "صف و گزارش ارسال", templates: "قالب‌ها", lines: "خطوط و قواعد", inbound: "دریافتی و انصراف" }, clubState.smsTab, k => { clubState.smsTab = k; renderSms(); });
  const t = clubState.smsTab;
  if (t === "send") {
    const f = el("form", undefined, "panel bt-form"), g = section(f, "ارسال تکی یا کمپین", "تبلیغاتی‌ها خودکار به ساعت مجاز می‌روند و سقف هفتگی و انصراف رعایت می‌شود.");
    const mode = field(g, "نوع", finSel([["one", "یک بیمار"], ["camp", "کمپین به بخش/سطح"]], "one")), who = field(g, "بیمار", finSel(demo.people.map(p => [p.id, p.name]), "")), seg = field(g, "بخش مخاطب", finSel(Object.entries(club.segments), "all")), tier = field(g, "سطح", finSel(club.tiers.map(x => [x.id, x.name]), "", "همهٔ سطح‌ها")), name = field(g, "نام کمپین", textInput("", 80)), tpl = field(g, "قالب", finSel(club.templates.map(x => [x.id, `${x.name} (${club.kindNames[x.kind]})`]), "campaign")), when = field(g, "تاریخ ارسال", dateInput(todayISO));
    const toggle = () => { const camp = mode.value === "camp"; who.parentElement.hidden = camp; for (const n of [seg, tier, name]) n.parentElement.hidden = !camp; }; mode.addEventListener("change", toggle); toggle();
    const prev = el("p", undefined, "muted"); f.append(prev); const show = () => { const x = club.templates.find(y => y.id === tpl.value); prev.textContent = `پیش‌نمایش: ${x.text}`; }; tpl.addEventListener("change", show); show();
    actionsBar(f, submitButton("در صف ارسال"));
    f.addEventListener("submit", e => { e.preventDefault(); guarded("sms-status", () => { const at = club.atTehran(readDate(when) || todayISO, 10); if (mode.value === "one") { const s = club.queueSms(who.value, tpl.value, { at }); club.dispatch(); renderSms(); message("sms-status", s.status === "blocked" ? `متوقف شد: ${s.reason}` : "در صف ارسال قرار گرفت."); } else { const r = club.campaign({ name: name.value, templateId: tpl.value, segment: seg.value, tier: tier.value, at }); club.dispatch(); renderSms(); message("sms-status", `کمپین «${r.name}»: ${faDigits(r.queued)} در صف، ${faDigits(r.blocked)} متوقف با قاعده.`); } }); });
    root.append(f);
  }
  if (t === "journey") {
    root.append(el("p", "هر قاعده در لحظهٔ اجرا رفتار بیمار را می‌سنجد؛ اگر بیمار جلو رفته باشد (نوبت گرفته، آمده، عمل کرده یا خرید کرده) پیام مرحلهٔ قبل نمی‌رود. سقف ۲ پیامک تبلیغاتی در هفته، ساعت ۹ تا ۲۱ و انصراف رعایت می‌شود؛ پیام‌های بالینی و خدماتی از سقف مستثنا هستند.", "data-message"));
    const body = finTable(root, ["مرحله و زمان", "پیام", "نوع", "در صف", "ارسال‌شده", "متوقف", "فعال"], [], ""); body.replaceChildren();
    for (const r of club.journeyStats()) { const tr = el("tr"), box = el("input"), tpl = club.templates.find(x => x.id === r.id); box.type = "checkbox"; box.checked = r.on; box.setAttribute("aria-label", `فعال بودن ${r.name}`); box.addEventListener("change", () => { club.settings.journey[r.id] = box.checked; }); for (const c of [r.when, r.name, club.kindNames[tpl.kind], faDigits(r.queued), faDigits(r.sent), faDigits(r.blocked)]) tr.append(el("td", c)); const td = el("td"); td.append(box); tr.append(td); body.append(tr); }
  }
  if (t === "log") {
    const bar = el("div", undefined, "panel list-filters"); bar.append(selectFilter("وضعیت", [["all", "همه"], ...Object.entries(smsStatusNames)], clubState.smsStatus, v => { clubState.smsStatus = v; renderSms(); })); root.append(bar);
    finTable(root, ["زمان ارسال", "گیرنده", "قالب", "نوع", "بخش", "وضعیت"], club.data.sms.filter(s => clubState.smsStatus === "all" || s.status === clubState.smsStatus).slice().reverse().slice(0, 200).map(s => { const p = club.tehran(s.scheduledAt); return [`${jalaliText(p.date)} ${faDigits(p.hour)}:۰۰`, person(s.personId), club.templates.find(x => x.id === s.templateId)?.name, club.kindNames[s.kind], faDigits(s.parts), `${smsStatusNames[s.status]}${s.reason ? ` · ${s.reason}` : ""}`]; }), "پیامکی نیست.");
  }
  if (t === "templates") for (const x of club.templates) { const f = el("form", undefined, "panel bt-form"), g = section(f, `${x.name} · ${club.kindNames[x.kind]}`, "متغیرها: {نام} {امتیاز} {کد} {سطح} {تاریخ}"), area = el("textarea"); area.value = x.text; area.maxLength = 500; field(g, "متن", area, true); actionsBar(f, submitButton("ذخیرهٔ قالب")); f.addEventListener("submit", e => { e.preventDefault(); guarded("sms-status", () => { if (area.value.trim().length < 10) throw new Error("متن قالب کوتاه است."); if (x.kind === "promo" && !/لغو/.test(area.value)) throw new Error("پیامک تبلیغاتی باید راه انصراف (لغو۱۱) داشته باشد."); x.text = area.value.trim(); message("sms-status", "قالب ذخیره شد."); }); }); root.append(f); }
  if (t === "lines") {
    finTable(root, ["خط", "نوع پیام"], club.lines.map(l => [l.name, l.kinds.map(k => club.kindNames[k]).join("، ")]), "");
    const f = el("form", undefined, "panel bt-form"), g = section(f, "قواعد ارسال", "کلید درگاه پیامک فقط روی سرور (متغیر محیطی) است؛ در پنل ثبت نمی‌شود.");
    const cap = field(g, "سقف تبلیغاتی در هفته", textInput(String(S.promoPerWeek), 2)), sh = field(g, "شروع ساعت ارسال", textInput(String(S.startHour), 2)), eh = field(g, "پایان ساعت ارسال", textInput(String(S.endHour), 2)), pc = field(g, "هزینهٔ هر بخش (ریال)", finMoney(S.partCost));
    actionsBar(f, submitButton("ذخیره")); f.addEventListener("submit", e => { e.preventDefault(); guarded("sms-status", () => { const c = Number(normalizeDigits(cap.value)), a = Number(normalizeDigits(sh.value)), b = Number(normalizeDigits(eh.value)); if (!(c >= 0 && c <= 7) || !(a >= 0 && b <= 24 && a < b)) throw new Error("سقف ۰ تا ۷ و ساعت شروع کمتر از پایان باشد."); Object.assign(S, { promoPerWeek: c, startHour: a, endHour: b, partCost: finRead(pc) }); message("sms-status", "قواعد ذخیره شد."); }); });
    root.append(f);
  }
  if (t === "inbound") {
    const f = el("form", undefined, "panel bt-form"), g = section(f, "ثبت پیام دریافتی", "«لغو» یا «۱۱» = انصراف از تبلیغاتی؛ عدد ۰ تا ۱۰ = پاسخ نظرسنجی."), who = field(g, "فرستنده", finSel(demo.people.map(p => [p.id, p.name]), "")), txt = field(g, "متن", textInput("", 160));
    actionsBar(f, submitButton("ثبت")); f.addEventListener("submit", e => { e.preventDefault(); guarded("sms-status", () => { const r = club.inbound(who.value, txt.value); renderSms(); message("sms-status", r); }); }); root.append(f);
    finTable(root, ["انصراف از تبلیغاتی"], Object.values(club.data.members).filter(m => m.optOutPromo).map(m => [person(m.personId)]), "کسی انصراف نداده است.");
  }
}
document.addEventListener("clinic:view", e => { if (e.detail === "club") renderClub(); if (e.detail === "sms") renderSms(); });
if (location.hash === "#club") renderClub(); if (location.hash === "#sms") renderSms();
