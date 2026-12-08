"use strict";
// زیبایی: «فایل زیبایی» (تماس قاسمی و درسا + مشاورهٔ حضوری) و «درآمد زیبایی» (فروش ماهانه + لیست قیمت) در ارتباط با هم
// و با بقیهٔ پنل. کلید اتصال = بیمار پنل (در شیت شماره تماس بود).
// خودکار: مرحلهٔ اسکریپت از تاریخ عمل؛ تعداد تلاش؛ لید درسا ۷ روز بعد از عمل؛ ارجاع پشتیبانی به زیبایی ← لید قاسمی؛
// منبع فروش از فایل تماس؛ فروش ← صورتحساب صندوق (سند، امتیاز باشگاه، کیف پول، مصرف انبار زیبایی)؛
// فروش، رزرو تماس را «انجام شد» و مشاوره را «تبدیل‌شده» می‌کند؛ تماس مشاور، وظیفهٔ باشگاه را می‌بندد.
// قیمت‌ها از «لیست قیمت» شیت درآمد (تومان × ۱۰ = ریال). هستهٔ بدون DOM بین BEGIN/END؛ آزمون: beauty.test.cjs.

// BEGIN BEAUTY MODEL
function createBeauty(d, fin, club, today) {
  const st = d.state;
  if (st.beauty) return st.beauty.api;
  const B = st.beauty = { seq: 0, calls: [], consults: [], sales: [], synced: {} };
  const fail = m => { throw new Error(m); };
  const nid = p => `${p}-${globalThis.clinicId ? globalThis.clinicId(() => ++B.seq) : ++B.seq}`;
  const diffDays = (a, b) => Math.round((new Date(`${b}T12:00:00Z`) - new Date(`${a}T12:00:00Z`)) / 864e5);
  const addDays = (iso, n) => { const t = new Date(`${iso}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const day = (v, l) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v || ""))) fail(`«${l}» معتبر نیست.`); return v; };
  const pick = (v, list, l) => { if (!list.includes(v)) fail(`«${l}» را از فهرست انتخاب کنید.`); return v; };
  // فهرست‌های شیت (تب «لیست‌ها» در هر دو فایل)
  const L = {
    sellers: ["قاسمی", "درسا"],
    saleSellers: ["قاسمی", "درسا", "پذیرش", "پزشک", "اپراتور آقا", "اپراتور خانم", "سایر"],
    consultants: ["قاسمی", "درسا", "پزشک", "خانم احمدی"],
    sources: ["عمل شده", "بیمار آمپول یا رژیم", "باشگاه مشتریان", "معرفی بیماران", "تخفیفان", "اینستاگرام", "سایت", "گوگل ادز", "پیامک", "تراکت", "مراجعه حضوری", "سایر", "معرفی مدیر کلینیک", "معرفی پزشک", "پرسنل کلینیک"],
    ranges: ["دو هفته", "ماه ۱", "ماه ۲", "ماه ۳", "ماه ۶", "ماه ۹", "ماه ۱۲ به بعد", "تا ۳ ماه", "۳ ماه تا ۶ ماه", "۶ ماه تا ۹ ماه"],
    needs: ["ریزش یا کم‌شدن حجم مو", "لاغر شدن و افت حجم صورت", "شلی پوست صورت و گردن", "چروک و خطوط", "کیفیت، شفافیت و تیرگی پوست", "شلی پوست بدن (شکم و پهلو)", "شلی پوست بازو و ران", "افتادگی سینه", "چربی موضعی باقی‌مانده", "موهای زائد", "ترک پوستی", "زیبایی لب و فرم صورت", "بدون نیاز فعلی", "سایر"],
    services: ["ارزیابی/مشاوره حضوری", "پکیج مو ۳ ماهه (PRP و مزو)", "PRP / PRF", "مزو مو", "جوانساز و مزو پوست", "نخ مایع اینشیپ", "فیلر", "بوتاکس", "امبدینگ/مزو چربی‌سوز", "پکیج لاغری دستگاهی", "لیزر موهای زائد", "جراحی زیبایی بدن", "جراحی سینه", "سایر"],
    callTypes: ["تلفنی", "حضوری در ویزیت گروهی", "حضوری در ویزیت فردی", "پیام یا واتساپ", "آنلاین با عکس"],
    callStatus: ["پاسخ داد", "پاسخ نداد", "خاموش/در دسترس نیست", "تماس مجدد", "عدم تمایل", "شماره اشتباه"],
    results: ["نوبت رزرو شد", "مشاوره حضوری انجام شد", "عدم مراجعه به نوبت", "وعده مراجعه (بدون نوبت)", "در حال تصمیم‌گیری", "خودش تماس می‌گیرد", "نیاز به تماس مجدد", "هزینه بالا", "شهرستان/خارج از تهران", "در حال درمان جای دیگر", "عدم نیاز/عدم تمایل", "بی‌پاسخ/در دسترس نیست", "شماره اشتباه", "سایر"],
    serviceStatus: ["رزرو شد", "انجام شد", "عدم مراجعه", "لغو شد", "در انتظار"],
    arrivals: ["رزرو از تماس تلفنی", "ویزیت گروهی", "ویزیت فردی پزشک", "مراجعه مستقیم", "معرفی", "تبلیغات", "سایر"],
    consultResults: ["خرید همان روز", "رزرو انجام خدمت", "در حال تصمیم‌گیری", "هزینه بالا", "نیاز به نظر پزشک", "عدم نیاز/عدم تمایل", "شهرستان/خارج از تهران", "سایر"],
    categories: ["ارزیابی/مشاوره حضوری", "پکیج مو ۳ ماهه (PRP و مزو)", "PRP / PRF", "مزو مو", "جوانساز و مزو پوست", "نخ مایع اینشیپ", "فیلر", "بوتاکس", "امبدینگ/مزو چربی‌سوز", "پکیج لاغری دستگاهی", "لیزر موهای زائد", "جراحی زیبایی بدن و سینه", "اندولیفت", "سایر", "مزونیدلینگ", "کرایو", "خالبرداری"],
    payStatus: ["پرداخت شده", "بدهکار", "رایگان/داخلی", "کسر از حقوق"],
  };
  // لیست قیمت شیت درآمد (تومان): [گروه، خدمت، قیمت]
  const priceList = [
    ...[["فول بادی", 1350000], ["توتال بادی", 1150000], ["کاربردی", 950000], ["دست کامل", 400000], ["ساعد", 200000], ["بازو", 250000], ["پا کامل", 550000], ["ساق", 300000], ["ران", 350000], ["صورت", 250000], ["گردن", 150000], ["نیم‌تنه جلو", 400000], ["نیم‌تنه پشت", 400000], ["بیکینی", 250000], ["زیر بغل", 200000], ["گودی کمر", 200000], ["باسن", 250000], ["ناف", 100000], ["شکم", 200000], ["چانه", 100000], ["لب", 100000]].map(([n, p]) => ["لیزر موهای زائد بانوان", n, p]),
    ...[["فول بادی", 1850000], ["گونه (خط ریش)", 200000], ["جلوی گردن", 200000], ["پشت گردن", 200000], ["زیر بغل", 250000], ["مایو", 300000], ["پا کامل", 800000], ["دست کامل", 600000], ["نیم‌تنه پشت", 500000], ["نیم‌تنه جلو", 500000]].map(([n, p]) => ["لیزر موهای زائد آقایان", n, p]),
    ["لاغری دستگاهی", "کرایولیپولیز هر پروب", 1500000], ["لاغری دستگاهی", "کرایو شکم و پهلو (۴ پروب)", 4000000], ["لاغری دستگاهی", "کرایو ران (۲ پروب)", 2500000], ["لاغری دستگاهی", "کرایو زیر بازو (۲ پروب)", 2500000], ["لاغری دستگاهی", "RF و کویتیشن هر جلسه", 800000], ["لاغری دستگاهی", "پکیج ۵ جلسه‌ای لاغری", 6500000], ["لاغری دستگاهی", "پکیج طلایی (تضمینی کاهش سایز)", 18000000], ["لاغری دستگاهی", "امبدینگ هر ناحیه", 5500000], ["لاغری دستگاهی", "مزو چربی‌سوز هر ناحیه (۵ سی‌سی)", 5500000],
    ["مو و پوست", "PRP هر ناحیه", 5500000], ["مو و پوست", "PRF هر ناحیه", 6500000], ["مو و پوست", "مزو مو درماهیل", 2500000], ["مو و پوست", "پکیج مو ۳ ماهه بعد از اسلیو: PRP", 5000000], ["مو و پوست", "پکیج مو ۳ ماهه بعد از اسلیو: کوکتل و مزو تخصصی", 5000000], ["مو و پوست", "پکیج مو ۳ ماهه بعد از اسلیو: PRP و مزو با هم", 7000000],
    ["فیلر", "فیلر لب الکاریسا", 6200000], ["فیلر", "فیلر لب، شقیقه و خط خنده نورافیل", 6800000], ["فیلر", "فیلر لب، شقیقه و خط خنده اینوسنس", 7200000], ["فیلر", "فیلر کانتورینگ (چانه، گونه، زاویه)", 3800000], ["فیلر", "فیلر زیر چشم نورافیل", 6800000],
    ["بوتاکس", "بوتاکس خط اخم و پیشانی کامل", 2100000], ["بوتاکس", "بوتاکس زیر بغل", 2900000], ["بوتاکس", "بوتاکس میگرن", 3500000],
    ...[["PDRN ریوایت", 14500000], ["سوپر هیدرو ریوایت", 18500000], ["نخ مایع اینشیپ", 18500000], ["ترکیب لوکسیوا و هیارون صورت", 7000000], ["پرلوکس", 13500000], ["پرلوکس نووا", 18500000], ["جوانساز لب پرلوکس", 4500000], ["پروفایلو", 28000000], ["پروفایلو استراکچرا", 35000000], ["سوپر هایدرو", 22000000], ["زیتریتال", 13500000], ["دیمونو هر سی‌سی", 8500000]].map(([n, p]) => ["جوانساز", n, p]),
  ];
  const meta = (g, n) => {
    if (g.startsWith("لیزر")) return { category: "لیزر موهای زائد", club: "A", performer: "اپراتور" };
    if (/کرایو/.test(n)) return { category: "کرایو", club: "B", performer: "اپراتور" };
    if (/RF/.test(n)) return { category: "پکیج لاغری دستگاهی", club: "A", performer: "اپراتور" };
    if (/پکیج .*لاغری|پکیج طلایی/.test(n)) return { category: "پکیج لاغری دستگاهی", club: "B", performer: "اپراتور" };
    if (/امبدینگ|چربی‌سوز/.test(n)) return { category: "امبدینگ/مزو چربی‌سوز", club: "C", performer: "پزشک" };
    if (/پکیج مو/.test(n)) return { category: "پکیج مو ۳ ماهه (PRP و مزو)", club: "H", performer: "پزشک" };
    if (/PRP|PRF/.test(n)) return { category: "PRP / PRF", club: "C", performer: "پزشک" };
    if (/مزو مو/.test(n)) return { category: "مزو مو", club: "C", performer: "پزشک" };
    if (g === "فیلر") return { category: "فیلر", club: "C", performer: "پزشک" };
    if (g === "بوتاکس") return { category: "بوتاکس", club: "C", performer: "پزشک" };
    if (/نخ مایع/.test(n)) return { category: "نخ مایع اینشیپ", club: "C", performer: "پزشک" };
    return { category: "جوانساز و مزو پوست", club: "C", performer: "پزشک" };
  };
  // خدمات زیبایی در تعرفهٔ صندوق (بخش زیبایی) با کلاس باشگاه؛ یک بار.
  const catalog = priceList.map(([g, n, toman], i) => ({ id: `bt-${i + 1}`, group: g, name: n, price: toman * 10, ...meta(g, n) }));
  if (fin && !fin.services.some(s => s.id === "bt-1")) for (const c of catalog) fin.services.push({ id: c.id, sectionId: "s-beauty", name: `${c.group} · ${c.name}`, priceFree: c.price, priceInsurance: c.price, doctorId: c.performer === "پزشک" ? "doc-2" : "", packageId: c.category === "PRP / PRF" ? "pk-prp" : c.category === "بوتاکس" ? "pk-botox" : "", productId: "", warehouseId: "wh-beauty", active: true, clubClass: c.club, beauty: c });

  // ── مرحلهٔ اسکریپت از تاریخ عمل (شیت: ماه ۱، ۲، ۳، ۶، ۹، ۱۲ به بعد) ──
  function surgeryOf(pid) { const cs = st.cases.filter(c => c.personId === pid).map(c => c.id); return st.surgeries.filter(s => cs.includes(s.caseId) && s.status === "completed").sort((a, b) => (b.actualDate || b.date).localeCompare(a.actualDate || a.date))[0] || null; }
  function stageFor(pid, onDate, range = "") {
    const s = surgeryOf(pid); if (!s) return range || "";
    const n = diffDays(s.actualDate || s.date, onDate); if (n < 0) return "";
    return n < 45 ? "ماه ۱" : n < 75 ? "ماه ۲" : n < 135 ? "ماه ۳" : n < 225 ? "ماه ۶" : n < 315 ? "ماه ۹" : "ماه ۱۲ به بعد";
  }
  const hasDoses = pid => st.cases.some(c => c.personId === pid && c.doses?.length);
  const defaultSource = pid => surgeryOf(pid) ? "عمل شده" : hasDoses(pid) ? "بیمار آمپول یا رژیم" : "";
  const person = pid => d.people.find(p => p.id === pid) || fail("بیمار معتبر نیست.");
  const clubNeed = { "ریزش یا کم‌شدن حجم مو": "مو", "لاغر شدن و افت حجم صورت": "صورت", "شلی پوست صورت و گردن": "شلی", "شلی پوست بدن (شکم و پهلو)": "شلی", "شلی پوست بازو و ران": "شلی", "چروک و خطوط": "چروک", "کیفیت، شفافیت و تیرگی پوست": "کیفیت پوست", "بدون نیاز فعلی": "بدون نیاز" };
  const clubResult = { "پاسخ داد": "موفق", "پاسخ نداد": "بی‌پاسخ", "خاموش/در دسترس نیست": "بی‌پاسخ", "تماس مجدد": "تماس مجدد", "عدم تمایل": "عدم تمایل", "شماره اشتباه": "بی‌پاسخ" };

  // ── تماس و پیگیری (تب‌های قاسمی و درسا) ──
  const noFollowup = ["نوبت رزرو شد", "عدم نیاز/عدم تمایل", "شماره اشتباه", "در حال درمان جای دیگر", "شهرستان/خارج از تهران"];
  function saveCall(data) {
    person(data.personId); pick(data.seller, L.sellers, "فروشنده");
    const date = day(data.callDate || today(), "تاریخ تماس"), source = data.source || defaultSource(data.personId);
    pick(source, L.sources, "منبع ورودی لید");
    const s = surgeryOf(data.personId);
    if (!s && data.range) pick(data.range, L.ranges, "بازه پس از عمل");
    if (s && data.range) fail("تاریخ عمل در پنل هست؛ بازهٔ پس از عمل را دستی انتخاب نکنید.");
    const stage = stageFor(data.personId, date, data.range || "");
    pick(data.callType || "تلفنی", L.callTypes, "نوع تماس"); pick(data.callStatus, L.callStatus, "پیگیری تماس");
    if (data.need) pick(data.need, L.needs, "نیاز بیمار"); if (data.offered) pick(data.offered, L.services, "خدمت پیشنهادی");
    const offeredServices = [...new Set([...(data.offeredServices || []), ...(data.offered ? [data.offered] : [])])];
    for (const service of offeredServices) pick(service, L.services, "خدمت پیشنهادی");
    if (data.result) pick(data.result, L.results, "نتیجهٔ اولیه");
    if (data.callStatus === "پاسخ داد" && !data.result) fail("وقتی بیمار پاسخ داد، «نتیجهٔ اولیه» را انتخاب کنید.");
    const closed = noFollowup.includes(data.result) || ["عدم تمایل", "شماره اشتباه"].includes(data.callStatus);
    if (!closed && !data.nextDate) fail("تاریخ پیگیری بعدی لازم است (جز «نوبت رزرو شد» و «عدم نیاز»).");
    if (data.nextDate && day(data.nextDate, "تاریخ پیگیری بعدی") < date) fail("تاریخ پیگیری بعدی نباید قبل از تماس باشد.");
    if (data.result === "نوبت رزرو شد") { pick(data.bookedService, L.services, "خدمت رزرو شده"); day(data.bookedDate, "تاریخ رزرو خدمات"); }
    const attempts = B.calls.filter(c => c.personId === data.personId && c.stage === stage).length + 1;
    const c = { id: nid("bc"), personId: data.personId, seller: data.seller, source, callDate: date, surgeryDate: s ? (s.actualDate || s.date) : "", surgeryType: s?.type || "", range: s ? "" : (data.range || ""), stage, need: data.need || "", offered: offeredServices[0] || "", offeredServices, callType: data.callType || "تلفنی", callStatus: data.callStatus, attempts, result: data.result || "", nextDate: closed ? "" : data.nextDate, bookedService: data.bookedService || "", bookedDate: data.bookedDate || "", serviceStatus: data.result === "نوبت رزرو شد" ? "رزرو شد" : "", note: String(data.note || "").slice(0, 300), auto: !!data.auto, at: d.now() };
    // لید باز قبلی همین بیمار بسته می‌شود (پیگیری بعدی فقط روی آخرین تماس)
    for (const o of B.calls.filter(o => o.personId === c.personId && o.nextDate && o.id !== c.id)) o.nextDate = "";
    B.calls.push(c);
    // باشگاه: تماس مشاور وظیفهٔ سررسیدشدهٔ «مشاور پوست و مو» را می‌بندد و برچسب نیاز را ثبت می‌کند.
    if (club && !c.auto) for (const t of club.data.tasks.filter(t => t.personId === c.personId && t.owner === "beauty" && t.status === "open" && t.due <= addDays(date, 5))) { try { club.closeTask(t.id, { result: clubResult[c.callStatus] || "موفق", needs: clubNeed[c.need] ? [clubNeed[c.need]] : [], note: "از تماس زیبایی" }); } catch { } }
    return c;
  }
  function setServiceStatus(callId, status) {
    const c = B.calls.find(x => x.id === callId) || fail("تماس پیدا نشد."); if (!c.bookedService) fail("این تماس رزرو ندارد.");
    pick(status, L.serviceStatus, "پیگیری انجام خدمات"); c.serviceStatus = status; c.statusAt = today(); return c;
  }

  // ── مشاورهٔ حضوری ──
  function saveConsult(data) {
    person(data.personId); const date = day(data.date || today(), "تاریخ مشاوره");
    pick(data.consultant, L.consultants, "مشاور"); pick(data.arrival, L.arrivals, "نحوه مراجعه"); pick(data.result, L.consultResults, "نتیجه مشاوره");
    const source = data.source || lastSource(data.personId) || defaultSource(data.personId) || "مراجعه حضوری"; pick(source, L.sources, "منبع ورودی لید");
    if (data.need) pick(data.need, L.needs, "نیاز بیمار"); if (data.offered) pick(data.offered, L.services, "خدمت پیشنهادی");
    if (["در حال تصمیم‌گیری", "نیاز به نظر پزشک", "هزینه بالا"].includes(data.result) && !data.nextDate) fail("برای این نتیجه تاریخ پیگیری بعدی لازم است.");
    const x = { id: nid("bk"), personId: data.personId, date, consultant: data.consultant, arrival: data.arrival, source, need: data.need || "", offered: data.offered || "", offerAmount: Number(data.offerAmount || 0), result: data.result, nextDate: data.nextDate || "", note: String(data.note || "").slice(0, 300), at: d.now() };
    B.consults.push(x); return x;
  }
  // ستون‌های خودکار شیت: تماس‌گیرندهٔ قبلی، خرید انجام شد؟، تاریخ اولین خرید، خدمات، مبلغ، روز تا خرید، فروشنده، وضعیت تبدیل
  function consultAuto(x) {
    const prev = B.calls.filter(c => c.personId === x.personId && c.callDate <= x.date).at(-1);
    const after = B.sales.filter(s => s.personId === x.personId && s.date >= x.date && !s.void).sort((a, b) => a.date.localeCompare(b.date));
    const first = after[0];
    return { previousCaller: prev?.seller || "", bought: !!first, firstDate: first?.date || "", services: [...new Set(after.flatMap(s => s.lines.map(l => l.name)))].join("، "), amount: after.reduce((s, y) => s + y.total, 0), daysToBuy: first ? diffDays(x.date, first.date) : null, seller: first?.seller || "", status: first ? "تبدیل‌شده" : x.nextDate && x.nextDate < today() ? "پیگیری عقب‌افتاده" : "در انتظار" };
  }

  // ── فروش و درآمد (تب‌های ماهانهٔ شیت درآمد) ← صورتحساب صندوق ──
  function lastSource(pid) { return B.calls.filter(c => c.personId === pid).at(-1)?.source || ""; }
  function saveSale(data) {
    person(data.personId); const date = day(data.date || today(), "تاریخ خدمت"); pick(data.seller, L.saleSellers, "مشاور/فروشنده"); pick(data.payStatus, L.payStatus, "وضعیت پرداخت");
    if (!data.lines?.length) fail("دست‌کم یک خدمت انتخاب کنید.");
    const items = data.lines.map(l => { const c = catalog.find(x => x.id === l.serviceId) || fail("خدمت زیبایی معتبر نیست."); return { ...c, qty: Math.max(1, Number(l.qty) || 1) }; });
    const source = data.source || lastSource(data.personId) || "در فایل تماس نیست";
    const gross = items.reduce((s, i) => s + i.price * i.qty, 0);
    const free = data.payStatus === "رایگان/داخلی";
    const payments = free ? [] : (data.payments || []);
    if (data.payStatus === "کسر از حقوق" && payments.length) fail("برای «کسر از حقوق» دریافتی ثبت نکنید؛ مانده به حساب پرسنل می‌رود.");
    // صورتحساب صندوق: درآمد بخش زیبایی، تخفیف، پرداخت چندروشی/کیف پول، سهم پزشک، خروج پکیج از انبار زیبایی.
    const bill = fin.saveBill({ date, patientId: data.personId, lines: items.map(i => ({ serviceId: i.id, qty: i.qty })), discounts: { center: free ? gross : Number(data.discount || 0), doctor: 0 }, payments, acceptDebt: true, warehouseId: "wh-beauty", approvedBy: free ? "خدمت رایگان/داخلی (قاعدهٔ زیبایی)" : String(data.discountApprovedBy || "") });
    const status = free ? "رایگان/داخلی" : data.payStatus === "کسر از حقوق" ? "کسر از حقوق" : bill.remaining > 0 ? "بدهکار" : "پرداخت شده";
    const consumed = fin.data.moves.filter(m => m.source?.kind === "bill" && m.source.id === bill.id && m.qty < 0);
    const cost = consumed.reduce((s, m) => s + (m.cost || 0), 0);
    const sale = { id: nid("bs"), personId: data.personId, date, seller: data.seller, source, lines: items.map(i => ({ id: i.id, name: `${i.group} · ${i.name}`, category: i.category, performer: i.performer, qty: i.qty, price: i.price })), total: bill.payable, cost, profit: bill.payable - cost, payStatus: status, debt: bill.remaining, billId: bill.id, note: String(data.note || "").slice(0, 300), at: d.now() };
    B.sales.push(sale);
    // رزرو تماس همین بیمار «انجام شد»
    for (const c of B.calls.filter(c => c.personId === sale.personId && c.serviceStatus === "رزرو شد" && c.bookedDate <= date)) { c.serviceStatus = "انجام شد"; c.statusAt = date; }
    club?.sync();
    return sale;
  }

  // ── همگام‌سازی خودکار ──
  function sync() {
    const t = today(), once = (k, fn) => { if (B.synced[k]) return; B.synced[k] = true; (globalThis.clinicAuto || (x => f => f()))(k)(fn); };
    // ۷+ روز بعد از عمل ← لید خودکار درسا (تب درسا: «بیمار عمل‌شده، خودکار از قوتی»)
    for (const s of st.surgeries.filter(s => s.status === "completed" && !s.importedHistorical)) {
      const c = st.cases.find(x => x.id === s.caseId); if (!c) continue; const d0 = s.actualDate || s.date;
      if (diffDays(d0, t) >= 7 && /اسلیو|بای‌?پس|بایپس/.test(s.type || "")) once(`postop:${s.id}`, () => { if (!B.calls.some(x => x.personId === c.personId && x.callDate >= d0)) B.calls.push({ id: nid("bc"), personId: c.personId, seller: "درسا", source: "عمل شده", callDate: "", surgeryDate: d0, surgeryType: s.type || "", supportOwner: s.supportOwner || "", range: "", stage: stageFor(c.personId, t), need: "", offered: "", callType: "تلفنی", callStatus: "", attempts: 0, result: "", nextDate: addDays(d0, 7) > t ? addDays(d0, 7) : t, bookedService: "", bookedDate: "", serviceStatus: "", note: "لید خودکار: ۷ روز از عمل گذشته", auto: true, at: d.now() }); });
    }
    // ارجاع پشتیبانی/پذیرش به زیبایی ← لید قاسمی
    for (const r of (st.referrals || []).filter(r => r.to === "beauty")) once(`ref:${r.id}`, () => { if (!B.calls.some(x => x.personId === r.personId && x.nextDate)) B.calls.push({ id: nid("bc"), personId: r.personId, seller: "قاسمی", source: surgeryOf(r.personId) ? "عمل شده" : "معرفی بیماران", callDate: "", surgeryDate: "", surgeryType: "", range: "", stage: stageFor(r.personId, t), need: "", offered: "", callType: "تلفنی", callStatus: "", attempts: 0, result: "", nextDate: t, bookedService: "", bookedDate: "", serviceStatus: "", note: `ارجاع از ${r.from}${r.note ? `: ${r.note}` : ""}`, auto: true, at: d.now() }); });
  }
  // عیب‌یابی همان قواعد راهنمای شیت
  function diagnose() {
    const t = today(), out = [];
    for (const c of B.calls) {
      if (c.nextDate && c.nextDate < t) out.push({ code: "NEXT-OVERDUE", personId: c.personId, text: `پیگیری عقب‌افتاده (${c.seller})` });
      if (c.serviceStatus === "رزرو شد" && c.bookedDate && diffDays(c.bookedDate, t) > 1) out.push({ code: "BOOKED-NO-OUTCOME", personId: c.personId, text: "«رزرو شد» بیش از ۲۴ ساعت بعد از نوبت تعیین تکلیف نشده" });
    }
    for (const x of B.consults) if (x.nextDate && x.nextDate < t && !consultAuto(x).bought) out.push({ code: "CONSULT-OVERDUE", personId: x.personId, text: "پیگیری مشاورهٔ حضوری عقب‌افتاده" });
    for (const s of B.sales) if (s.payStatus === "بدهکار" && diffDays(s.date, t) > 30) out.push({ code: "DEBT-30", personId: s.personId, text: "بدهی زیبایی بیش از ۳۰ روز" });
    return out;
  }
  // خلاصهٔ ماه‌ها (تب «خلاصه سالانه»): تعداد خدمت، مراجعه‌کنندهٔ یکتا، فروش، قیمت خرید، سود، حاشیه، مانده، سود پزشک/دستگاهی
  function monthly(monthKeyOf) {
    const by = {};
    for (const s of B.sales) { const k = monthKeyOf(s.date), m = by[k] ||= { month: k, services: 0, people: new Set(), sales: 0, cost: 0, profit: 0, debt: 0, doctor: 0, device: 0 }; m.services += s.lines.reduce((a, l) => a + l.qty, 0); m.people.add(s.personId); m.sales += s.total; m.cost += s.cost; m.profit += s.profit; m.debt += s.debt; const share = s.total ? s.profit / s.total : 0; for (const l of s.lines) (l.performer === "پزشک" ? (m.doctor += Math.round(l.price * l.qty * share)) : (m.device += Math.round(l.price * l.qty * share))); }
    return Object.values(by).map(m => ({ ...m, people: m.people.size, margin: m.sales ? Math.round(m.profit * 100 / m.sales) : 0 }));
  }
  // قیف هر فروشنده (داشبورد زیبایی)
  function funnel(seller = "") {
    const calls = B.calls.filter(c => c.callDate && (!seller || c.seller === seller)), people = new Set(calls.map(c => c.personId));
    const answered = new Set(calls.filter(c => c.callStatus === "پاسخ داد").map(c => c.personId)), booked = new Set(calls.filter(c => c.bookedService).map(c => c.personId)), done = new Set(calls.filter(c => c.serviceStatus === "انجام شد").map(c => c.personId));
    const bought = new Set(B.sales.filter(s => people.has(s.personId)).map(s => s.personId));
    return { contacted: people.size, answered: answered.size, booked: booked.size, done: done.size, bought: bought.size };
  }
  const api = { lists: L, catalog, data: B, surgeryOf, stageFor, defaultSource, saveCall, setServiceStatus, saveConsult, consultAuto, saveSale, sync, diagnose, monthly, funnel };
  B.api = api; return api;
}
// END BEAUTY MODEL

// ── صفحه‌ها ─────────────────────────────────────────────────────
const beauty = createBeauty(demo, fin, typeof club === "object" ? club : null, () => todayISO);
const beautyState = { seller: "", view: "due", open: "", saleOpen: false, consultOpen: false, callOpen: "" };
const monthOf = iso => jalaliText(iso).slice(0, 7);
function beautyPersonPicker(g, value = "") { return field(g, "بیمار", finSel(demo.people.map(p => [p.id, p.name]), value, "انتخاب کنید")); }
function beautyHistory(root, pid) {
  const b = beauty.data, sur = beauty.surgeryOf(pid);
  root.append(recordHead(person(pid), sur ? `عمل ${sur.type || ""} · ${jalaliText(sur.actualDate || sur.date)} · مرحله ${beauty.stageFor(pid, todayISO) || "—"}` : "بدون عمل در پنل", typeof club === "object" ? el("span", `${club.tiers.find(t => t.id === club.member(pid).tier)?.name || "بدون سطح"} · ${pts(club.balance(pid))}`, "tag success") : null));
  const links = el("div", undefined, "list-filters");
  if (canView("beautyfile")) links.append(action("باز کردن پروندهٔ زیبایی",()=>{bfState.open=pid;navigateToView("beautyfile");},"text-button"));
  if (canView("reception")) links.append(action("ارجاع به پذیرش امروز",()=>guarded("beautycalls-status",()=>{
    const call=b.calls.filter(x=>x.personId===pid).at(-1); prepareWalkIn(pid,"beauty",call?.offeredServices || (call?.offered ? [call.offered] : [])); navigateToView("reception");
  }),"text-button"));
  if (canView("beautysales")) links.append(action("ثبت خدمات همین بیمار",()=>{beautyState.salePid=pid;beautyState.saleOpen=true;navigateToView("beautysales");renderBeautySales();},"text-button"));
  root.append(links);
  finTable(root, ["تاریخ", "فروشنده", "مرحله", "نیاز", "پیشنهاد", "پیگیری تماس", "نتیجه", "رزرو", "انجام خدمت"], b.calls.filter(c => c.personId === pid && c.callDate).map(c => [jalaliText(c.callDate), c.seller, c.stage || "—", c.need || "—", c.offered || "—", `${c.callStatus} (${faDigits(c.attempts)})`, c.result || "—", c.bookedService ? `${c.bookedService} · ${jalaliText(c.bookedDate)}` : "—", c.serviceStatus ? (c.serviceStatus === "رزرو شد" ? (() => { const s = finSel(beauty.lists.serviceStatus.map(x => [x, x]), "رزرو شد"); s.setAttribute("aria-label", "پیگیری انجام خدمات"); s.addEventListener("change", () => guarded("beautycalls-status", () => { beauty.setServiceStatus(c.id, s.value); renderBeautyCalls(); })); return s; })() : c.serviceStatus) : "—"]), "تماسی ثبت نشده است.");
  finTable(root, ["تاریخ خدمت", "خدمات", "فروشنده", "مبلغ", "سود", "وضعیت پرداخت"], b.sales.filter(s => s.personId === pid).map(s => [jalaliText(s.date), s.lines.map(l => l.name).join("، "), s.seller, rial(s.total), rial(s.profit), s.payStatus]), "خریدی ندارد.");
}
function callForm(pid) {
  const f = el("form", undefined, "panel bt-form"), g = section(f, "ثبت تماس", "مرحلهٔ اسکریپت و تعداد تلاش خودکار است؛ بازهٔ پس از عمل فقط وقتی تاریخ عمل در پنل نیست.");
  const L = beauty.lists, who = beautyPersonPicker(g, pid), seller = field(g, "فروشنده", finSel(L.sellers.map(x => [x, x]), internal.me === "beauty" ? "قاسمی" : "قاسمی")), date = field(g, "تاریخ تماس", dateInput(todayISO)), src = field(g, "منبع ورودی لید", finSel(L.sources.map(x => [x, x]), "", "خودکار")), range = field(g, "بازه پس از عمل", finSel(L.ranges.map(x => [x, x]), "", "از تاریخ عمل"));
  const need = field(g, "نیاز بیمار", finSel(L.needs.map(x => [x, x]), "", "—")), offered = field(g, "خدمت پیشنهادی", finSel(L.services.map(x => [x, x]), "", "—")), type = field(g, "نوع تماس", finSel(L.callTypes.map(x => [x, x]), "تلفنی")), cs = field(g, "پیگیری تماس", finSel(L.callStatus.map(x => [x, x]), "پاسخ داد")), res = field(g, "نتیجهٔ اولیه", finSel(L.results.map(x => [x, x]), "", "—")), next = field(g, "تاریخ پیگیری بعدی", dateInput("")), bs = field(g, "خدمت رزرو شده", finSel(L.services.map(x => [x, x]), "", "—")), bd = field(g, "تاریخ رزرو خدمات", dateInput("")), note = field(g, "توضیحات", textInput("", 300), true);
  const newPerson = section(f, "مراجع جدید"), newName = field(newPerson, "نام و نام خانوادگی", textInput("", 100)), newPhone = field(newPerson, "شمارهٔ همراه", textInput("", 18)); newPhone.inputMode = "tel";
  const context = el("p", "", "muted bt-wide"); g.append(context);
  offered.multiple = true; offered.size = 4; offered.querySelector('option[value=""]')?.remove();
  const syncPatient = () => { const p = demo.people.find(x => x.id === who.value), latest = p && demo.state.surgeries.filter(s => s.status === "completed" && demo.state.cases.some(c => c.id === s.caseId && c.personId === p.id)).sort((a,b) => (a.actualDate || a.date).localeCompare(b.actualDate || b.date)).at(-1);
    newPerson.closest("fieldset").hidden = !!p; range.parentElement.hidden = !!latest;
    if (latest) { range.value = ""; src.value = "عمل شده"; }
    else if (src.value === "عمل شده") src.value = "";
    context.textContent = p ? [p.phone, latest && [latest.type, latest.location, jalaliText(latest.actualDate || latest.date)].filter(Boolean).join(" · ")].filter(Boolean).join(" | ") : "";
  };
  who.addEventListener("change", syncPatient); syncPatient();
  const toggle = () => { const book = res.value === "نوبت رزرو شد"; bs.parentElement.hidden = bd.parentElement.hidden = !book; next.parentElement.hidden = book || ["در حال درمان جای دیگر", "شماره اشتباه", "شهرستان/خارج از تهران", "عدم نیاز/عدم تمایل"].includes(res.value); if (next.parentElement.hidden) next.value = ""; }; res.addEventListener("change", toggle); toggle();
  const openFile = action("پروندهٔ زیبایی", () => { if (who.value) { bfState.open=who.value; navigateToView("beautyfile"); } }, "text-button");
  const syncLink = () => { openFile.hidden = !who.value || !canView("beautyfile"); };
  who.addEventListener("change",syncLink); syncLink(); actionsBar(f,submitButton("ثبت تماس"),openFile);
  f.addEventListener("submit", e => { e.preventDefault(); guarded("beautycalls-status", () => { let pid = who.value;
    if (!pid) { const phone = fdPhone(newPhone.value); if (!fdValid(phone) || !newName.value.trim()) throw Error("نام و شمارهٔ همراه معتبر را وارد کنید."); pid = (fdFind(phone) || demo.registerPerson({ name: newName.value.trim(), phone })).id; }
    const c = beauty.saveCall({ personId: pid, seller: seller.value, callDate: readDate(date), source: src.value, range: range.value, need: need.value, offeredServices: [...offered.selectedOptions].map(x => x.value), callType: type.value, callStatus: cs.value, result: res.value, nextDate: readDate(next), bookedService: bs.value, bookedDate: readDate(bd), note: note.value }); beautyState.callOpen = ""; beautyState.open = c.personId; renderBeautyCalls(); message("beautycalls-status", `تماس ثبت شد · مرحله ${c.stage || "—"} · تلاش ${faDigits(c.attempts)}.`); storeSoon(); }); });
  return f;
}
function renderBeautyCalls() {
  const root = byId("beautycalls-root"); if (!root) return; root.replaceChildren(); beauty.sync(); club?.sync();
  if (beautyState.callOpen) { root.append(action("بازگشت", () => { beautyState.callOpen = ""; renderBeautyCalls(); }, "text-button cc-back"), callForm(beautyState.callOpen === "new" ? "" : beautyState.callOpen)); return; }
  if (beautyState.open) { const pid = beautyState.open; root.append(action("بازگشت به فهرست", () => { beautyState.open = ""; renderBeautyCalls(); }, "text-button cc-back"), action("ثبت تماس تازه", () => { beautyState.callOpen = pid; renderBeautyCalls(); })); beautyHistory(root, pid); return; }
  const bar = el("div", undefined, "panel list-filters"); bar.append(selectFilter("فروشنده", [["", "همه"], ...beauty.lists.sellers.map(x => [x, x])], beautyState.seller, v => { beautyState.seller = v; renderBeautyCalls(); }), selectFilter("نمایش", [["due", "پیگیری امروز و عقب‌افتاده"], ["booked", "رزروهای منتظر نتیجه"], ["all", "همهٔ لیدها"]], beautyState.view, v => { beautyState.view = v; renderBeautyCalls(); }), action("ثبت تماس", () => { beautyState.callOpen = "new"; renderBeautyCalls(); })); root.append(bar);
  const f = beauty.funnel(beautyState.seller), cards = el("div", undefined, "demo-metrics");
  for (const [l, v] of [["تماس‌گرفته", f.contacted], ["پاسخ داد", f.answered], ["رزرو", f.booked], ["انجام خدمت", f.done], ["خرید", f.bought]]) { const x = el("article", undefined, "panel demo-metric"); x.append(el("span", l), el("strong", faDigits(v))); cards.append(x); } root.append(cards);
  const latest = new Map(); for (const c of beauty.data.calls) if (!beautyState.seller || c.seller === beautyState.seller) latest.set(c.personId, c);
  let rows = [...latest.values()];
  if (beautyState.view === "due") rows = rows.filter(c => c.nextDate && c.nextDate <= todayISO);
  if (beautyState.view === "booked") rows = beauty.data.calls.filter(c => c.serviceStatus === "رزرو شد" && (!beautyState.seller || c.seller === beautyState.seller));
  const body = finTable(root, ["بیمار", "فروشنده", "منبع", "مرحله", "آخرین نتیجه", "پیگیری بعدی / رزرو"], [], ""); body.replaceChildren();
  for (const c of rows) rowWith(body, person(c.personId), () => { beautyState.open = c.personId; renderBeautyCalls(); }, [c.seller, c.source, c.stage || "—", c.result || c.callStatus || (c.auto ? c.note : "—"), c.serviceStatus === "رزرو شد" ? `${c.bookedService} · ${jalaliText(c.bookedDate)}` : c.nextDate ? `${jalaliText(c.nextDate)}${c.nextDate < todayISO ? " · عقب‌افتاده" : ""}` : "—"]);
  if (!rows.length) emptyRow(body, "موردی نیست. بیمار عمل‌شده ۷ روز بعد از عمل و ارجاع پشتیبانی به زیبایی خودکار اینجا می‌آید.", 6);
  const issues = beauty.diagnose(); if (issues.length) root.append(el("p", `${faDigits(issues.length)} مورد نیاز به رسیدگی: ${[...new Set(issues.map(i => i.text))].join(" · ")}`, "panel data-message warning"));
}
function renderBeautyConsults() {
  const root = byId("beautyconsult-root"); if (!root) return; root.replaceChildren(); beauty.sync();
  if (beautyState.consultOpen) {
    const L = beauty.lists, f = el("form", undefined, "panel bt-form"), g = section(f, "مشاورهٔ حضوری", "تماس‌گیرندهٔ قبلی، خرید و روز تا خرید خودکار از تماس و فروش حساب می‌شود.");
    const who = beautyPersonPicker(g), date = field(g, "تاریخ مشاوره", dateInput(todayISO)), cons = field(g, "مشاور", finSel(L.consultants.map(x => [x, x]), "قاسمی")), arr = field(g, "نحوه مراجعه", finSel(L.arrivals.map(x => [x, x]), "رزرو از تماس تلفنی")), src = field(g, "منبع ورودی لید", finSel(L.sources.map(x => [x, x]), "", "خودکار از تماس")), need = field(g, "نیاز بیمار", finSel(L.needs.map(x => [x, x]), "", "—")), off = field(g, "خدمت پیشنهادی", finSel(L.services.map(x => [x, x]), "", "—")), res = field(g, "نتیجه مشاوره", finSel(L.consultResults.map(x => [x, x]), "در حال تصمیم‌گیری")), next = field(g, "تاریخ پیگیری بعدی", dateInput("")), note = field(g, "توضیحات", textInput("", 300), true);
    actionsBar(f, submitButton("ثبت مشاوره")); f.addEventListener("submit", e => { e.preventDefault(); guarded("beautyconsult-status", () => { if (!who.value) throw new Error("بیمار را انتخاب کنید."); const consult = beauty.saveConsult({ personId: who.value, date: readDate(date), consultant: cons.value, arrival: arr.value, source: src.value, need: need.value, offered: off.value, result: res.value, nextDate: readDate(next), note: note.value }); beautyState.consultOpen = false; renderBeautyConsults(); storeSoon();
      if (consult.result === "خرید همان روز" && consult.date === todayISO && consult.offered && canView("reception")) {
        prepareWalkIn(consult.personId, "beauty", [consult.offered]); navigateToView("reception"); message("demo-reception-status", "مشاورهٔ همان روز ثبت و مراجع به پذیرش اضافه شد.");
      } else message("beautyconsult-status", "مشاوره ثبت شد."); }); });
    root.append(action("بازگشت", () => { beautyState.consultOpen = false; renderBeautyConsults(); }, "text-button cc-back"), f); return;
  }
  const bar = el("div", undefined, "panel list-filters"); bar.append(action("ثبت مشاورهٔ حضوری", () => { beautyState.consultOpen = true; renderBeautyConsults(); })); root.append(bar);
  const rows = beauty.data.consults.slice().reverse(), conv = rows.filter(x => beauty.consultAuto(x).bought).length;
  root.append(el("p", `${faDigits(rows.length)} مشاوره · ${faDigits(conv)} تبدیل به خرید (${faDigits(rows.length ? Math.round(conv * 100 / rows.length) : 0)}٪)`, "muted"));
  finTable(root, ["تاریخ", "بیمار", "مشاور", "نحوه مراجعه", "نتیجه", "تماس‌گیرندهٔ قبلی", "خرید", "روز تا خرید", "وضعیت تبدیل"], rows.map(x => { const a = beauty.consultAuto(x); return [jalaliText(x.date), person(x.personId), x.consultant, x.arrival, x.result, a.previousCaller || "—", a.bought ? `${a.services} · ${rial(a.amount)}` : "خیر", a.daysToBuy === null ? "—" : faDigits(a.daysToBuy), a.status]; }), "مشاوره‌ای ثبت نشده است.");
}
function renderBeautySales() {
  const root = byId("beautysales-root"); if (!root) return; root.replaceChildren(); beauty.sync();
  if (beautyState.saleOpen) {
    const L = beauty.lists, f = el("form", undefined, "panel bt-form"), g = section(f, "ثبت فروش", "منبع لید خودکار از فایل تماس؛ قیمت از لیست قیمت؛ ثبت = صورتحساب صندوق، سند، امتیاز باشگاه و مصرف انبار زیبایی.");
    const who = beautyPersonPicker(g), date = field(g, "تاریخ خدمت", dateInput(todayISO)), seller = field(g, "مشاور/فروشنده", finSel(L.saleSellers.map(x => [x, x]), "قاسمی")), pay = field(g, "وضعیت پرداخت", finSel(L.payStatus.map(x => [x, x]), "پرداخت شده")), disc = field(g, "تخفیف (ریال)", finMoney("0")), note = field(g, "توضیحات", textInput("", 300), true);
    if (beautyState.salePid && [...who.options].some(o => o.value === beautyState.salePid)) who.value = beautyState.salePid;
    const lines = el("div", undefined, "minutes-rows"); field(section(f, "خدمات"), "ردیف‌ها", lines, true);
    const addLine = () => { const r = el("div", undefined, "checklist-add minutes-row"), s = finSel(beauty.catalog.map(c => [c.id, `${c.group} · ${c.name} · ${rial(c.price)}`]), beauty.catalog[0].id), q = textInput("1", 3); q.className = "qty-input"; s.setAttribute("aria-label", "خدمت"); q.setAttribute("aria-label", "تعداد"); r.read = () => ({ serviceId: s.value, qty: Number(normalizeDigits(q.value) || 1) }); r.append(s, q, action("حذف", () => r.remove(), "text-button")); lines.append(r); };
    addLine();
    const warehouseHint = el("small", "", "muted");
    const showWarehouse = () => {
      const usesStock = [...lines.children].some(r => fin.services.find(s => s.id === r.read().serviceId)?.packageId);
      warehouseHint.textContent = usesStock ? "انبار مصرفی: انبار زیبایی" : "برای خدمت‌های انتخابی کالای مصرفی تعریف نشده است.";
    };
    lines.addEventListener("change", showWarehouse);
    lines.addEventListener("click", showWarehouse);
    lines.after(action("+ خدمت", () => { addLine(); showWarehouse(); }, "text-button"), warehouseHint);
    showWarehouse();
    const pays = paymentsEditor({ direction: "in", patientId: () => who.value, methods: ["cash", "pos", "card", "online", "deposit", "wallet", "party"] }); field(section(f, "دریافت", "کیف پول باشگاه تا سقف کلاس خدمت پذیرفته می‌شود."), "ردیف‌ها", pays, true);
    actionsBar(f, submitButton("ثبت فروش"));
    f.addEventListener("submit", e => { e.preventDefault(); guarded("beautysales-status", () => { if (!who.value) throw new Error("بیمار را انتخاب کنید."); finUser(); const s = beauty.saveSale({ personId: who.value, date: readDate(date), seller: seller.value, payStatus: pay.value, discount: finRead(disc), discountApprovedBy: typeof discountApprover === "function" ? discountApprover(who.value, finRead(disc)) : "", lines: Array.from(lines.children).map(r => r.read()), payments: pays.read(), note: note.value }); beautyState.saleOpen = false; beautyState.salePid = ""; renderBeautySales(); message("beautysales-status", `فروش ثبت شد · ${rial(s.total)} · ${s.payStatus} · منبع: ${s.source}.`); }); });
    root.append(action("بازگشت", () => { beautyState.saleOpen = false; beautyState.salePid = ""; renderBeautySales(); }, "text-button cc-back"), f); return;
  }
  const bar = el("div", undefined, "panel list-filters"); bar.append(action("ثبت فروش زیبایی", () => { beautyState.saleOpen = true; renderBeautySales(); })); root.append(bar);
  finTable(root, ["ماه", "تعداد خدمت", "مراجعه‌کنندهٔ یکتا", "فروش", "بهای مصرفی", "سود", "حاشیه", "مانده بدهی", "سود پزشک", "سود دستگاهی"], beauty.monthly(monthOf).map(m => [m.month, faDigits(m.services), faDigits(m.people), rial(m.sales), rial(m.cost), rial(m.profit), `${faDigits(m.margin)}٪`, rial(m.debt), rial(m.doctor), rial(m.device)]), "هنوز فروشی ثبت نشده است.");
  finTable(root, ["تاریخ", "بیمار", "منبع لید", "فروشنده", "خدمات", "انجام‌دهنده", "مبلغ", "سود", "پرداخت", "مانده"], beauty.data.sales.slice().reverse().map(s => [jalaliText(s.date), person(s.personId), s.source, s.seller, s.lines.map(l => `${l.name}${l.qty > 1 ? ` ×${faDigits(l.qty)}` : ""}`).join("، "), [...new Set(s.lines.map(l => l.performer))].join("، "), rial(s.total), rial(s.profit), s.payStatus, rial(s.debt)]), "");
  root.append(el("h3", "لیست قیمت زیبایی"));
  finTable(root, ["گروه", "خدمت", "قیمت", "دسته", "کلاس باشگاه", "انجام‌دهنده"], beauty.catalog.map(c => [c.group, c.name, rial(c.price), c.category, { A: "A تا ۱۰۰٪", B: "B تا ۵۰٪", C: "C تا ۳۰٪", H: "پکیج مو ۱۰۰٪" }[c.club], c.performer]), "");
}
document.addEventListener("clinic:view", e => { if (e.detail === "beautycalls") renderBeautyCalls(); if (e.detail === "beautyconsult") renderBeautyConsults(); if (e.detail === "beautysales") renderBeautySales(); });
if (location.hash === "#beautycalls") renderBeautyCalls(); if (location.hash === "#beautyconsult") renderBeautyConsults(); if (location.hash === "#beautysales") renderBeautySales();
