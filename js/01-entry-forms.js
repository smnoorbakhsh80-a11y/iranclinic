"use strict";
// فهرست ستون‌ها و گزینه‌های شیت‌ها و فرم‌های ورود مطابق شیت (کال‌سنتر، پشتیبانی، جراحی، تبلیغات، زیبایی، آمپول، محتوا).

const callCenterFields = [
  "تاریخ دریافت لید",
  "تاریخ ارتباط با لید",
  "منبع لید",
  "نحوه آشنایی",
  "نام و نام خانوادگی",
  "شماره تماس",
  "قد",
  "وزن",
  "bmi",
  "خدمت مورد نظر",
  "شهر",
  "بیمه پایه",
  "بیمه تکمیلی",
  "شرح مکالمه",
  "نتیجه اولیه",
  "تاریخ نوبت",
  "حضور در مطب",
  "تاریخ پیگیری اولیه",
  "نتیجه پیگیری اولیه",
  "تاریخ پیگیری نهایی",
  "نتیجه پیگیری نهایی",
  "عمل شده",
  "دسته BMI",
  "نوبت؟",
  "بی‌پاسخ؟",
  "نتیجه ثبت‌شده؟",
  "پیگیری‌نیاز؟",
  "تاریخ (عددی)",
  "تاریخ پیگیری اولیه (عددی)",
  "تاریخ پیگیری نهایی (عددی)",
  "تاریخ عمل شده",
  "تاریخ عمل شده عددی",
  "تاریخ نوبت (عددی)",
  "سریال ارتباط",
  "سریال نوبت",
  "سریال عمل",
  "تاریخ ثبت در دایرکت (از لید ستایش)",
];
const generatedFields = new Set([
  "bmi",
  "دسته BMI",
  "نوبت؟",
  "بی‌پاسخ؟",
  "نتیجه ثبت‌شده؟",
  "پیگیری‌نیاز؟",
  "تاریخ (عددی)",
  "تاریخ پیگیری اولیه (عددی)",
  "تاریخ پیگیری نهایی (عددی)",
  "تاریخ عمل شده عددی",
  "تاریخ نوبت (عددی)",
  "سریال ارتباط",
  "سریال نوبت",
  "سریال عمل",
]);
const supportFields = [
  "تاریخ",
  "نوع تماس",
  "نام بیمار",
  "دسته‌بندی موضوع",
  "تعداد تماس (در روز)",
  "توضیح (علت تماس)",
  "یادداشت/نیاز به پیگیری",
  "مدت زمان بعد از جراحی",
  "ارجاع (فقط هپی‌کال)",
  "نتیجه ارجاع",
  "تماس تکراری",
  "تاریخ عددی (کمکی)",
  "نتیجه ارجاع (خودکار)",
  "سود خدمت زیبایی ارجاعی (خودکار)",
];
const supportGeneratedFields = new Set([
  "تاریخ عددی (کمکی)",
  "نتیجه ارجاع (خودکار)",
  "سود خدمت زیبایی ارجاعی (خودکار)",
]);
const surgeryFields = [
  "نام و نام خانوادگی",
  "تاریخ مراجعه",
  "بی‌ام‌ای",
  "نوع بیمه",
  "نوع عمل",
  "نوبت عمل",
  "بیمارستان",
  "قیمت",
  "توضیحات",
  "وضعیت عمل",
  "ماه مراجعه (خودکار)",
  "پشتیبان",
  "ارجاع جهت دریافت وام",
  "آمار نرخ نوبت‌دهی",
  "آمار درخواست و ارجاع وام",
  "عرفان نیایش",
];
const surgeryGeneratedFields = new Set([
  "ماه مراجعه (خودکار)",
  "آمار نرخ نوبت‌دهی",
  "آمار درخواست و ارجاع وام",
  "عرفان نیایش",
]);
const instagramLeadFields = [
  "تاریخ",
  "شماره تماس",
  "BMI",
  "درخواست",
  "توضیحات",
  "فوریت",
  "پیج",
  "دایرکت پاسخ‌داده‌شده",
  "کانال ورود",
];
const instagramSheetColumns = [
  ["A", "تاریخ"], ["B", "ستون B (بدون عنوان)"], ["C", "شماره تماس"], ["D", "BMI"], ["E", "درخواست"], ["F", "توضیحات"], ["G", "فوریت"],
  ["H", "تاریخ (شمسی، بازسازی‌شده)"], ["I", "تاریخ (عددی)"], ["J", "ستون J (بدون عنوان)"], ["K", "ماه (سال-ماه)"], ["L", "پیج"], ["M", "دایرکت پاسخ‌داده‌شده"],
  ["N", "آدم یونیک"], ["O", "شماره دریافتی"], ["P", "نرخ تبدیل یونیک به شماره"], ["Q", "نرخ تبدیل دایرکت به شماره"], ["R", "شماره ثبت‌شده در این تب"], ["S", "ستون S (بدون عنوان)"],
  ["T", "ضریب تبدیل دایرکت به آدم یونیک"], ["U", "پارامتر شیت (3.0)"], ["V", "ستون V (بدون عنوان)"], ["W", "ستون W (بدون عنوان)"], ["X", "ستون X (بدون عنوان)"], ["Y", "ستون Y (بدون عنوان)"], ["Z", "ستون Z (بدون عنوان)"], ["AA", "ستون AA (بدون عنوان)"],
  ["AB", "آیدی اینستاگرام (خودکار)"], ["AC", "تاریخ مؤثر (خودکار)"], ["AD", "کانال ورود"],
];
const beautyBaseFields = [
  "ردیف",
  "نام و نام خانوادگی",
  "شماره تماس (اجباری)",
  "منبع ورودی لید",
  "تاریخ تماس",
  "تاریخ دقیق عمل",
  "بازه پس از عمل (فقط وقتی تاریخ عمل نامعلوم است)",
  "مرحله اسکریپت (خودکار)",
  "نیاز بیمار",
  "خدمت پیشنهادی",
  "نوع تماس",
  "پیگیری تماس",
  "تعداد تلاش",
  "نتیجه پیگیری",
  "تاریخ پیگیری بعدی",
  "خدمت رزرو شده",
  "تاریخ رزرو خدمات",
  "پیگیری انجام خدمات",
  "توضیحات",
];
const beautyDorsaFields = [
  ...beautyBaseFields,
  "بیمار عمل‌شده (خودکار از قوتی، ۷+ روز از عمل)",
  "تاریخ عمل",
  "روز از عمل",
  "نوع عمل",
  "پشتیبان",
  "وضعیت پیگیری درسا",
];
const beautyGeneratedFields = new Set([
  "ردیف",
  "مرحله اسکریپت (خودکار)",
  "بیمار عمل‌شده (خودکار از قوتی، ۷+ روز از عمل)",
  "تاریخ عمل",
  "روز از عمل",
  "نوع عمل",
  "پشتیبان",
  "وضعیت پیگیری درسا",
]);
const adsFields = [
  "ردیف",
  "تاریخ شروع (شمسی)",
  "تاریخ پایان (شمسی)",
  "روش تبلیغ",
  "منبع لید متناظر در کال سنتر",
  "کمپین یا موضوع",
  "هدف",
  "هزینه (تومان)",
  "مسئول",
  "توضیحات",
];
const ampouleFields = [
  "تاریخ ورود (شمسی)",
  "نوع لید",
  "منبع لید",
  "نتیجه فعلی",
  "تاریخ نوبت یا پیگیری بعدی (شمسی)",
  "تعداد تزریق انجام‌شده",
  "تاریخ آخرین تزریق (شمسی)",
  "توضیحات",
];
const ampouleMasterFields = [
  ...ampouleFields,
  "حضور یا عدم حضور در نوبت",
  "ساعت نوبت یا ویزیت",
];
const referralResults = ["ارجاع به قوتی", "ارجاع ویزیت آنلاین دکتر"];
const ampouleOptions = {
  "نوع لید": ["جدید", "قدیمی"],
  "منبع لید": [
    "اینستاگرام", "تلگرام", "کال سنتر", "معرفی بیمار", "مراجعه حضوری",
    "سایت", "تماس ورودی ویپ", "تماس ورودی خط 935", "سایر", "فرم غربالگری",
    "تماس مستقیم ۰۹۲۱ (سایت)", "تماس مستقیم ۰۹۲۰", "ورودی مطب (ووایپ)",
    "دایرکت اینستا", "باکس اینستا", "فرم سایت", "ارجاع",
  ],
  "نتیجه فعلی": ["نوبت مطب", ...referralResults, "مشاوره مالی", "ویزیت آنلاین", "نیاز به پیگیری", "کنسل", "پایان درمان"],
  "حضور یا عدم حضور در نوبت": [
    "حضور یافت", "عدم حضور", "کنسل توسط بیمار", "تغییر زمان نوبت",
  ],
};
const digitalPostFields = [
  "کد پست",
  "روز هفته",
  "پیج",
  "قالب",
  "ستون محتوایی",
  "مرحله قیف",
  "خدمت",
  "موضوع",
  "cta",
  "وضعیت",
  "تاریخ انتشار واقعی",
  "لینک پست",
  "ویو",
  "ریچ",
  "لایک",
  "کامنت",
  "سیو",
  "اشتراک",
  "محرک روانی",
  "سبک روایت",
  "کلمه کلیدی کامنت/دایرکت (ورودی کسری)",
];
const digitalStoryFields = [
  "کد استوری",
  "تاریخ برنامه (شمسی)",
  "سبک روایت",
  "روز هفته",
  "هفته",
  "پیج",
  "زمان انتشار",
  "خدمت",
  "هدف",
  "استیکر",
  "متن یا اسکریپت کوتاه",
  "فراخوان (CTA)",
  "وضعیت",
  "بازدید فریم اول",
  "بازدید فریم آخر",
  "مجموع لایک و ریپلای",
  "اجرا",
  "شناسه استوری (Graph، برای اتصال به دایرکت)",
];
const digitalIdeaFields = [
  "کد ایده",
  "تاریخ ثبت (شمسی)",
  "منبع ایده",
  "خدمت",
  "موضوع یا سوال مخاطب",
  "تعداد تکرار در هفته",
  "اهمیت کسب‌وکار (۱ تا ۵)",
  "سهولت تولید (۱ تا ۵)",
  "قالب پیشنهادی",
  "وضعیت",
  "کد پست یا استوری مرتبط",
  "ثبت‌کننده",
];
const digitalGeneratedFields = {
  post: new Set(["هفته (خودکار)", "تعامل کل", "نرخ تعامل از ریچ"]),
  story: new Set([
    "لینک استوری (خودکار)",
    "زمان دقیق انتشار (خودکار)",
  ]),
  idea: new Set(["امتیاز اولویت", "تنظیمات امتیازدهی"]),
};
const digitalOptions = {
  "پیج": ["چاقی", "زیبایی"],
  "قالب": ["پست ثابت", "کروسل", "ریلز", "ویدیوی بلند", "ترایال"],
  "قالب پیشنهادی": ["پست ثابت", "کروسل", "ریلز", "ویدیوی بلند", "ترایال"],
  "ستون محتوایی": [
    "آموزشی و آگاهی‌بخش", "اعتمادسازی و معرفی پزشک",
    "تجربه و نتیجه بیمار", "پاسخ به سوال و اعتراض پرتکرار",
    "پشت‌صحنه و فرهنگ مجموعه", "پیشنهاد و فراخوان نوبت", "مناسبتی",
  ],
  "مرحله قیف": ["آگاهی و جذب", "ارزیابی و بررسی", "تصمیم گیری و خرید", "وفاداری و نگه داری"],
  "خدمت": [
    "جراحی اسلیو", "بای‌پس", "آمپول لاغری", "رژیم و تغذیه",
    "پودر و مکمل", "زیبایی: دستگاه لاغری", "زیبایی: لیزر",
    "زیبایی: جراحی بدن", "زیبایی: تزریقات", "عمومی",
  ],
  "هدف": ["افزایش دایرکت", "افزایش نوبت", "آگاهی از برند", "تعامل", "اعتمادسازی"],
  "فراخوان (CTA)": [
    "دایرکت با کلمه کلیدی", "لینک سایت", "تماس مستقیم",
    "باکس اینستا", "ذخیره و ارسال", "بدون فراخوان", "کامنت",
  ],
  "cta": [
    "دایرکت با کلمه کلیدی", "لینک سایت", "تماس مستقیم",
    "باکس اینستا", "ذخیره و ارسال", "بدون فراخوان", "کامنت",
  ],
  "وضعیت": ["ایده", "در حال تولید", "در انتظار تأیید", "آماده انتشار", "منتشر شد", "لغو شد"],
  "سبک روایت": [
    "روایت بیمار", "قبل و بعد", "آموزشی پزشک", "آموزشی تغذیه",
    "پرسش‌وپاسخ", "تبلیغ مستقیم", "تعاملی", "پشت صحنه",
  ],
  "محرک روانی": [
    "ترس (هشدار سلامت)", "درد و همدلی", "امید و تحول", "اثبات اجتماعی",
    "کنجکاوی", "نیاز و آموزش", "اعتماد و اعتبار", "پیشنهاد و فوریت", "رفع تردید",
  ],
  "استیکر": ["نظرسنجی", "پرسش", "کوییز", "لینک", "شمارش معکوس", "بدون استیکر"],
  "زمان انتشار": ["صبح", "ظهر", "عصر", "شب"],
  "منبع ایده": [
    "کال سنتر", "پشتیبانی", "دایرکت ستایش", "تبلیغات",
    "رقبا", "مناسبت", "تیم محتوا",
  ],
  "اهمیت کسب‌وکار (۱ تا ۵)": ["1", "2", "3", "4", "5"],
  "سهولت تولید (۱ تا ۵)": ["1", "2", "3", "4", "5"],
};
// نتیجه‌های تعیین علت (درخواست مدیر ۱۴۰۵/۰۹/۲۱)؛ توضیح هر گزینه زیر فهرست نشان داده می‌شود (CALL_RESULT_HINTS).
const CALL_RESULTS_1409 = ["نیاز به پرورش", "اقساط بلندمدت", "مخالفت همسر", "مخالفت خانواده", "بررسی مالی", "کنسلی بخاطر هزینه", "خرید در کمپین", "عدم تمایل", "کنسلی موارد پزشکی", "کنسلی به دلیل رفت و آمد یا شهرستانی", "کیس عمل نیست", "عمل کرده جای دیگر", "ترس از عوارض (مرگ، بیهوشی و …)", "سایر"];
const CALL_RESULT_HINTS = { "اقساط بلندمدت": "نقدینگی حدود ۷۰ میلیون؛ اقساط تا ۱۰ میلیون در ماه", "کنسلی بخاطر هزینه": "تا ۷۰ میلیون نقدینگی دارد و قسط هم نمی‌دهد؛ یا بیمارستان دولتی می‌خواهد", "خرید در کمپین": "نقدینگی حدود ۱۵۰ میلیون بدون توان پرداخت اقساط", "کنسلی به دلیل رفت و آمد یا شهرستانی": "دوری مسیر یا ساکن شهرستان", "سایر": "اگر هیچ‌کدام نیست؛ علت را در توضیح نتیجه بنویسید" };
// این نتیجه‌ها لید را گرم نگه می‌دارند و پیگیری می‌سازند (تاریخ خالی = ۴۸ ساعت بعد).
const CALL_FOLLOW_RESULTS = /نیاز به پرورش|اقساط بلندمدت|بررسی مالی|خرید در کمپین/;
const callCenterOptions = {
  "منبع لید": [
    "دایرکت اینستا", "باکس اینستا", "فرم سایت", "تماس مستقیم ۰۹۲۰",
    "تماس مستقیم ۰۹۲۱ (سایت)", "ورودی مطب (ووایپ)", "واتساپ", "ارجاع",
    "تلگرام", "ایتا", "روبیکا", "بله", "پیامک", "فرم BMI", "نامشخص",
  ],
  "نحوه آشنایی": [
    "ارجاع بیماران عمل شده", "اینستا", "سایت", "تبلیغات",
    "ارجاع پزشک دیگر", "چت جی پی تی",
  ],
  "خدمت مورد نظر": ["جراحی", "تغذیه", "آمپول", "درمانی"],
  "نتیجه اولیه": [
    "نوبت مطب تغذیه", "نوبت مطب امپول", "نوبت مطب جراحی",
    "مشاوره انلاین جراحی", "نیازمند پیگیری مجدد", "مشاوره مالی",
    "بی پاسخ", "تماس مجدد", "تکمیل مدارک",
    "ارجاع به مطب", "ارجاع به پشتیبانی", "مشاوره انلاین تغذیه",
    "نوبت مطب درمانی", "نوبت مطب زیبایی", "ارجاع زیبایی", ...referralResults,
    ...CALL_RESULTS_1409,
  ],
  "نتیجه پیگیری اولیه": [
    "نوبت مطب تغذیه", "نوبت مطب امپول", "نوبت مطب جراحی",
    "مشاوره انلاین جراحی", "نیازمند پیگیری مجدد", "مشاوره مالی",
    "بی پاسخ", "تماس مجدد", "تکمیل مدارک",
    "ارجاع به مطب", "ارجاع به پشتیبانی", "مشاوره انلاین تغذیه",
    "نوبت مطب درمانی", "نوبت مطب زیبایی", "ارجاع زیبایی", ...referralResults,
    ...CALL_RESULTS_1409,
  ],
  "نتیجه پیگیری": [
    "نوبت مطب تغذیه", "نوبت مطب امپول", "نوبت مطب جراحی",
    "مشاوره انلاین جراحی", "نیازمند پیگیری مجدد", "مشاوره مالی",
    "بی پاسخ", "تماس مجدد", "تکمیل مدارک",
    "ارجاع به مطب", "ارجاع به پشتیبانی", "مشاوره انلاین تغذیه",
    "نوبت مطب درمانی", "نوبت مطب زیبایی", "ارجاع زیبایی", ...referralResults,
    ...CALL_RESULTS_1409,
  ],
  "نتیجه پیگیری نهایی": [
    "نوبت مطب تغذیه", "نوبت مطب امپول", "نوبت مطب جراحی",
    "مشاوره انلاین جراحی", "نیازمند پیگیری مجدد", "مشاوره مالی",
    "بی پاسخ", "تماس مجدد", "تکمیل مدارک",
    "ارجاع به مطب", "ارجاع به پشتیبانی", "مشاوره انلاین تغذیه",
    "نوبت مطب درمانی", "نوبت مطب زیبایی", "ارجاع زیبایی", ...referralResults,
    ...CALL_RESULTS_1409,
  ],
  "حضور در مطب": ["آمد", "نیامد"],
  "عمل شده": ["شد", "نشد"],
};
const supportOptions = {
  "نوع تماس": ["ورودی", "خروجی", "هپی کال"],
  "دسته‌بندی موضوع": [
    "سوال تغذیه/رژیم", "هماهنگی نوبت/جلسه", "عارضه بعد از جراحی",
    "سوال دارو/مکمل", "ثبت آزمایش/پیگیری", "مشکل زخم/بخیه",
    "تماس ۷۲ ساعت/تماس معرفی", "ارجاع به واحد دیگر",
    "روند وزن‌کاهی (استپ/اشتها)", "نارضایتی/اعتراض",
    "ارجاع اورژانسی", "سوال مالی/بیمه", "سایر", "ثبت سفارش پودر",
  ],
  "مدت زمان بعد از جراحی": [
    "۳ روز", "تا ۲ هفته", "تا ۱.۵ ماه", "تا ۳ ماه",
    "تا ۶ ماه", "تا ۹ ماه", "تا ۱ سال", "۱ سال به بالا",
  ],
  "ارجاع (فقط هپی‌کال)": ["ارجاع داد", "ارجاع نداد"],
  "نتیجه ارجاع": [
    "در انتظار پیگیری", "تماس گرفته شد/پاسخ نداد",
    "نوبت/مشاوره ثبت شد", "ویزیت شد", "عمل شد", "منصرف شد",
  ],
};
const surgeryOptions = {
  "نوع بیمه": ["پایه", "تکمیلی", "پایه و تکمیلی", "آزاد"],
  "نوع عمل": ["اسلیو", "مینی بایپس", "اسلیوپلاس", "فتق", "کیسه صفرا", "اسلیو/کیسه صفرا"],
  "نوبت عمل": Array.from({ length: 12 }, (_, index) => String(index + 1)),
  "پشتیبان": ["خوش سرور", "غفاری", "ایما"],
  "ارجاع جهت دریافت وام": ["متقاضی وام", "ارجاع شد", "نیاز ندارد"],
  "وضعیت عمل": ["عمل شده", "کنسل شده", "نیاز به پیگیری", "جابجایی نوبت عمل"],
};
const adsOptions = {
  "روش تبلیغ": [
    "اینستاگرام (پولی)", "اینستاگرام (محتوای ارگانیک)", "گوگل ادز",
    "سئو و وب‌سایت", "پیامک", "واتساپ و تلگرام", "اینفلوئنسر",
    "تبلیغ محلی و بنر", "ارجاع بیماران و پزشکان", "رویداد و همایش",
    "سایر", "دایرکتوری",
  ],
  "منبع لید متناظر در کال سنتر": [
    "دایرکت اینستا", "باکس اینستا", "فرم سایت", "تماس مستقیم ۰۹۲۰",
    "پیامک", "واتساپ", "تلگرام", "روبیکا", "ارجاع",
    "ورودی مطب (ووایپ)", "تماس مستقیم ۰۹۲۱ (سایت)", "ایتا", "بله",
  ],
  "هدف": [
    "افزایش لید", "افزایش نوبت", "آگاهی از برند",
    "فروش آمپول", "کلینیک زیبایی", "جراحی",
  ],
};
const beautyOptions = {
  "منبع ورودی لید": [
    "عمل شده", "بیمار آمپول یا رژیم", "باشگاه مشتریان", "معرفی بیماران",
    "تخفیفان", "اینستاگرام", "سایت", "گوگل ادز", "پیامک", "تراکت",
    "مراجعه حضوری", "سایر", "معرفی مدیر کلینیک", "معرفی پزشک",
    "پرسنل کلینیک",
  ],
  "بازه پس از عمل (فقط وقتی تاریخ عمل نامعلوم است)": [
    "ماه ۱", "ماه ۲", "ماه ۳", "ماه ۶", "ماه ۹", "ماه ۱۲ به بعد",
    "تا ۳ ماه", "۳ ماه تا ۶ ماه", "۶ ماه تا ۹ ماه", "دو هفته",
  ],
  "نیاز بیمار": [
    "ریزش یا کم‌شدن حجم مو", "لاغر شدن و افت حجم صورت",
    "شلی پوست صورت و گردن", "چروک و خطوط",
    "کیفیت، شفافیت و تیرگی پوست", "شلی پوست بدن (شکم و پهلو)",
    "شلی پوست بازو و ران", "افتادگی سینه", "چربی موضعی باقی‌مانده",
    "موهای زائد", "ترک پوستی", "زیبایی لب و فرم صورت",
    "بدون نیاز فعلی",
  ],
  "خدمت پیشنهادی": [
    "ارزیابی/مشاوره حضوری", "پکیج مو ۳ ماهه (PRP و مزو)", "PRP / PRF",
    "مزو مو", "جوانساز و مزو پوست", "نخ مایع اینشیپ", "فیلر",
    "بوتاکس", "امبدینگ/مزو چربی‌سوز", "پکیج لاغری دستگاهی",
    "لیزر موهای زائد", "جراحی زیبایی بدن", "جراحی سینه", "سایر",
  ],
  "خدمت رزرو شده": [
    "ارزیابی/مشاوره حضوری", "پکیج مو ۳ ماهه (PRP و مزو)", "PRP / PRF",
    "مزو مو", "جوانساز و مزو پوست", "نخ مایع اینشیپ", "فیلر",
    "بوتاکس", "امبدینگ/مزو چربی‌سوز", "پکیج لاغری دستگاهی",
    "لیزر موهای زائد", "جراحی زیبایی بدن", "جراحی سینه", "سایر",
  ],
  "نوع تماس": ["تلفنی", "حضوری در ویزیت گروهی", "حضوری در ویزیت فردی", "پیام یا واتساپ", "آنلاین با عکس"],
  "پیگیری تماس": ["پاسخ داد", "پاسخ نداد", "خاموش/در دسترس نیست", "تماس مجدد", "عدم تمایل", "شماره اشتباه", "نیاز به تماس مجدد", "هزینه بالا", "شهرستان/خارج از تهران", "در حال درمان جای دیگر", "عدم نیاز/عدم تمایل", "بی‌پاسخ/در دسترس نیست", "سایر"],
  "نتیجه پیگیری": ["نوبت رزرو شد", "مشاوره حضوری انجام شد", "عدم مراجعه به نوبت", "وعده مراجعه (بدون نوبت)", "در حال تصمیم‌گیری", "خودش تماس می‌گیرد", "شماره اشتباه", "سایر"],
  "پیگیری انجام خدمات": ["رزرو شد", "انجام شد", "عدم مراجعه", "لغو شد", "در انتظار"],
};
const fieldWarnings = {
  "بیمارستان": "فهرست کشویی این ستون در شیت به محدوده‌ی نامعتبر وصل است؛ تا اصلاح منبع، ورود آزاد است.",
  "نوبت عمل": "شیت یک فهرست روز جداگانه هم در ستون بی‌عنوان دارد؛ آن فیلد تا اصلاح سرستون وارد فرم نشده است.",
};
const callCenterOperator = document.getElementById("callcenter-operator");
const callCenterFieldsContainer = document.getElementById("callcenter-fields");
const callCenterForm = document.getElementById("callcenter-form");
const callCenterFormStatus = document.getElementById("callcenter-form-status");
const supportOperator = document.getElementById("support-operator");
const supportFieldsContainer = document.getElementById("support-entry-fields");
const supportEntryForm = document.getElementById("support-entry-form");
const supportEntryStatus = document.getElementById("support-entry-status");
const surgerySource = document.getElementById("surgery-source");
const surgeryFieldsContainer = document.getElementById("surgery-entry-fields");
const surgeryEntryForm = document.getElementById("surgery-entry-form");
const surgeryEntryStatus = document.getElementById("surgery-entry-status");
const instagramLeadFieldsContainer = document.getElementById("instagram-leads-fields");
const instagramLeadForm = document.getElementById("instagram-leads-form");
const instagramLeadStatus = document.getElementById("instagram-leads-status");
const adsFieldsContainer = document.getElementById("ads-entry-fields");
const adsEntryForm = document.getElementById("ads-entry-form");
const adsEntryStatus = document.getElementById("ads-entry-status");
const beautyOperator = document.getElementById("beauty-operator");
const beautyFieldsContainer = document.getElementById("beauty-entry-fields");
const beautyEntryForm = document.getElementById("beauty-entry-form");
const beautyEntryStatus = document.getElementById("beauty-entry-status");
const ampouleEntryTarget = document.getElementById("ampoule-entry-target");
const ampouleFieldsContainer = document.getElementById("ampoule-entry-fields");
const ampouleEntryForm = document.getElementById("ampoule-entry-form");
const ampouleEntryStatus = document.getElementById("ampoule-entry-status");
const digitalEntryType = document.getElementById("digital-entry-type");
const digitalFieldsContainer = document.getElementById("digital-entry-fields");
const digitalEntryForm = document.getElementById("digital-entry-form");
const digitalEntryStatus = document.getElementById("digital-entry-status");

function createEntryControl(fieldName, controlId, generatedFieldsForForm, options) {
  const wrapper = document.createElement("div");
  wrapper.className = "entry-field";
  const label = document.createElement("label");
  label.textContent = fieldName;
  const generated = generatedFieldsForForm.has(fieldName);
  let control;
  if (options[fieldName]) {
    control = document.createElement("select");
    const emptyOption = document.createElement("option");
    emptyOption.value = "";
    emptyOption.textContent = "انتخاب کنید";
    control.append(emptyOption);
    for (const value of options[fieldName]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = fieldName === "نوبت عمل"
        ? new Intl.NumberFormat("fa-IR").format(Number(value))
        : value;
      control.append(option);
    }
  } else if ([
    "شرح مکالمه", "توضیح (علت تماس)", "یادداشت/نیاز به پیگیری", "توضیحات",
    "موضوع", "موضوع یا سوال مخاطب", "متن یا اسکریپت کوتاه",
  ].includes(fieldName)) {
    control = document.createElement("textarea");
    control.rows = 3;
  } else {
    control = document.createElement("input");
    control.type = fieldName.includes("شماره تماس") ? "tel" :
      fieldName.includes("لینک") ? "url" :
        fieldName.includes("ساعت نوبت") ? "time" :
          [
            "قد", "وزن", "bmi", "BMI", "بی‌ام‌ای", "قیمت", "هزینه (تومان)",
            "ردیف", "تعداد تماس (در روز)", "تعداد تلاش", "روز از عمل",
            "تعداد تزریق انجام‌شده", "تعداد تکرار در هفته", "هفته",
            "ویو", "ریچ", "لایک", "کامنت", "سیو", "اشتراک",
            "بازدید فریم اول", "بازدید فریم آخر", "مجموع لایک و ریپلای",
          ].includes(fieldName)
            ? "number" : "text";
    if (control.type === "number") control.step = "any";
    if ([
      "هزینه (تومان)", "تعداد تماس (در روز)", "تعداد تزریق انجام‌شده",
      "تعداد تکرار در هفته", "ویو", "ریچ", "لایک", "کامنت", "سیو",
      "اشتراک", "بازدید فریم اول", "بازدید فریم آخر", "مجموع لایک و ریپلای",
    ].includes(fieldName)) control.min = "0";
    if (["تعداد تزریق انجام‌شده", "تعداد تکرار در هفته"].includes(fieldName)) {
      control.step = "1";
    }
    if (fieldName === "هفته") {
      control.min = "1";
      control.max = "53";
      control.step = "1";
    }
    if (fieldName === "ردیف") control.min = "1";
    if (fieldName.startsWith("تاریخ") && !generated) {
      control.placeholder = "نمونه: ۱۴۰۵/۰۸/۱۸";
      control.inputMode = "numeric";
    }
    if (fieldName.includes("شماره تماس") || ["نام بیمار", "نام و نام خانوادگی"].includes(fieldName)) {
      control.autocomplete = "off";
    }
    if (fieldName.includes("شماره تماس")) control.inputMode = "tel";
  }
  control.name = fieldName;
  control.autocomplete = "off";
  control.readOnly = generated;
  if (control instanceof HTMLSelectElement && generated) control.disabled = true;
  control.setAttribute("aria-label", fieldName);
  label.htmlFor = controlId;
  control.id = label.htmlFor;
  wrapper.append(label, control);
  if (generated) {
    wrapper.classList.add("generated-field");
    const hint = document.createElement("small");
    hint.textContent = "کمکی یا محاسباتی؛ در این فرم دستی وارد نمی‌شود.";
    wrapper.append(hint);
  }
  if (fieldWarnings[fieldName]) {
    const warning = document.createElement("small");
    warning.className = "field-warning";
    warning.textContent = fieldWarnings[fieldName];
    wrapper.append(warning);
  }
  return wrapper;
}

function renderEntryGroups(container, fields, prefix, generated, options, groups) {
  container.replaceChildren();
  for (const group of groups) {
    const fieldset = document.createElement("fieldset");
    fieldset.className = "entry-group";
    const legend = document.createElement("legend");
    legend.textContent = group.title;
    const grid = document.createElement("div");
    grid.className = "entry-grid";
    for (const fieldName of group.fields) {
      grid.append(createEntryControl(
        fieldName,
        `${prefix}-${fields.indexOf(fieldName)}`,
        generated,
        options,
      ));
    }
    fieldset.append(legend, grid);
    container.append(fieldset);
  }
  const generatedFields=Array.from(container.querySelectorAll(".generated-field"));
  if(generatedFields.length){const details=document.createElement("details"),summary=document.createElement("summary"),grid=document.createElement("div");details.className="auto-fields";summary.textContent="اطلاعات خودکار";grid.className="entry-grid";grid.append(...generatedFields);details.append(summary,grid);container.append(details);}
  for(const group of container.querySelectorAll(".entry-group"))if(!group.querySelector(".entry-grid")?.children.length)group.remove();
}

function renderCallCenterForm() {
  const rows = callCenterOperator.value === "سلمانی"
    ? callCenterFields
    : callCenterFields.map((name) => {
      if (name === "تاریخ پیگیری اولیه") return "تاریخ پیگیری";
      if (name === "نتیجه پیگیری اولیه") return "نتیجه پیگیری";
      return name;
    });
  const groups = [
    { title: "اطلاعات لید و تماس", fields: rows.slice(0, 14) },
    { title: "نتیجه و پیگیری", fields: rows.slice(14, 27) },
    { title: "فیلدهای کمکی و تکمیلی شیت", fields: rows.slice(27) },
  ];
  renderSheetEntry(callCenterFieldsContainer, rows.map((name, i) => [i < 26 ? String.fromCharCode(65 + i) : `A${String.fromCharCode(65 + i - 26)}`, name]), "cc-field", generatedFields, callCenterOptions);
  callCenterFormStatus.textContent = `${new Intl.NumberFormat("fa-IR").format(rows.length)} ستون اصلی با ترتیب شیت. ${callCenterOperator.value === "سلمانی" ? "هشدار: سرستون R در خروجی شیت تاریخ است؛ اینجا عنوان مرجع تاریخ پیگیری اولیه حفظ شده است. " : ""}اطلاعات این جدول هنوز ذخیره یا منتقل نمی‌شود.`;
}

function renderSupportForm() {
  const groups = [
    { title: "اطلاعات تماس", fields: supportFields.slice(0, 5) },
    { title: "موضوع، پیگیری و ارجاع", fields: supportFields.slice(5, 11) },
    { title: "فیلدهای کمکی و خودکار شیت", fields: supportFields.slice(11) },
  ];
  renderEntryGroups(supportFieldsContainer, supportFields, "support-field", supportGeneratedFields, supportOptions, groups);
  const validationWarning = supportOperator.value.trim() === "غفاری"
    ? " چند فهرست کشویی در شیت این تب خطای ارجاع دارند؛ گزینه‌ها در فرم از تب مرجع اعتبارسنجی خوانده شده‌اند."
    : "";
  supportEntryStatus.textContent = `${new Intl.NumberFormat("fa-IR").format(supportFields.length)} فیلد مطابق تب «${supportOperator.value.trim()}» نمایش داده شد. هیچ مقداری ذخیره نمی‌شود.${validationWarning}`;
}

function renderSurgeryForm() {
  const groups = [
    { title: "اطلاعات مراجعه و عمل", fields: surgeryFields.slice(0, 10) },
    { title: "فیلدهای خودکار و آماری شیت", fields: surgeryFields.slice(10) },
  ];
  renderEntryGroups(surgeryFieldsContainer, surgeryFields, "surgery-field", surgeryGeneratedFields, surgeryOptions, groups);
  surgeryEntryStatus.textContent = `${new Intl.NumberFormat("fa-IR").format(surgeryFields.length)} فیلد مطابق تب «${surgerySource.value}» نمایش داده شد. هیچ مقداری ذخیره نمی‌شود.`;
}

function renderInstagramLeadForm() {
  const manual = new Set(instagramLeadFields);
  renderSheetEntry(instagramLeadFieldsContainer, instagramSheetColumns, "instagram-lead-field", new Set(instagramSheetColumns.map(c => c[1]).filter(n => !manual.has(n))), {});
}

function renderSheetEntry(container, columns, prefix, generated, options) {
  container.replaceChildren();
  const wrapper = document.createElement("div"); wrapper.className = "sheet-entry-scroll"; wrapper.tabIndex = 0; wrapper.setAttribute("aria-label", "جدول ورود مطابق ترتیب ستون‌های شیت؛ قابل پیمایش افقی");
  const table = document.createElement("table"); table.className = "sheet-entry-table";
  const caption = document.createElement("caption"); caption.textContent = "ثبت اطلاعات لید";
  const head = document.createElement("thead"); const headers = document.createElement("tr"); const body = document.createElement("tbody"); const row = document.createElement("tr");
  columns.forEach(([letter, name], i) => {
    const th = document.createElement("th"); th.scope = "col"; th.textContent = `${letter} · ${name}`; headers.append(th);
    const td = document.createElement("td"); td.append(createEntryControl(name, `${prefix}-${i}`, generated, options)); if(generated.has(name)){th.classList.add("auto-column");td.classList.add("auto-column");} row.append(td);
  });
  head.append(headers); body.append(row); table.append(caption, head, body); wrapper.append(table); container.append(wrapper);
  if(table.querySelector(".auto-column")){const toggle=document.createElement("button");toggle.type="button";toggle.className="text-button";toggle.textContent="نمایش ستون‌های خودکار";toggle.setAttribute("aria-expanded","false");toggle.addEventListener("click",()=>{const shown=table.classList.toggle("show-auto-columns");toggle.setAttribute("aria-expanded",String(shown));toggle.textContent=shown?"بستن ستون‌های خودکار":"نمایش ستون‌های خودکار";});container.append(toggle);}
}

function renderAdsForm() {
  const groups = [
    { title: "بازه و مشخصات کمپین", fields: adsFields.slice(0, 7) },
    { title: "هزینه و مسئولیت", fields: adsFields.slice(7) },
  ];
  renderEntryGroups(adsFieldsContainer, adsFields, "ads-field", new Set(), adsOptions, groups);
}

function renderBeautyForm() {
  const fields = beautyOperator.value === "درسا" ? beautyDorsaFields : beautyBaseFields;
  const groups = [
    { title: "اطلاعات لید و تماس", fields: fields.slice(0, 7) },
    { title: "نیاز، خدمت و پیگیری", fields: fields.slice(7, 19) },
    ...(beautyOperator.value === "درسا"
      ? [{ title: "فیلدهای خودکار تب درسا", fields: fields.slice(19) }]
      : []),
  ];
  renderEntryGroups(
    beautyFieldsContainer,
    fields,
    "beauty-field",
    beautyGeneratedFields,
    beautyOptions,
    groups,
  );
  beautyEntryStatus.textContent = `${new Intl.NumberFormat("fa-IR").format(fields.length)} فیلد مطابق تب «${beautyOperator.value}» نمایش داده شد. هیچ مقداری ذخیره نمی‌شود.`;
}

function renderAmpouleForm() {
  const isMaster = ampouleEntryTarget.value === "لیدها";
  const fields = isMaster ? ampouleMasterFields : ampouleFields;
  const groups = [
    { title: "ورود و وضعیت لید", fields: fields.slice(0, 4) },
    { title: "نوبت و روند درمان", fields: fields.slice(4, isMaster ? 10 : 8) },
  ];
  renderEntryGroups(
    ampouleFieldsContainer,
    fields,
    "ampoule-field",
    new Set(),
    ampouleOptions,
    groups,
  );
  ampouleEntryStatus.textContent = `${new Intl.NumberFormat("fa-IR").format(fields.length)} فیلد مطابق تب «${ampouleEntryTarget.value}» نمایش داده شد؛ اطلاعات ذخیره نمی‌شود.`;
}

function renderDigitalForm() {
  const type = digitalEntryType.value;
  let fields;
  let groups;
  if (type === "story") {
    fields = digitalStoryFields;
    groups = [
      { title: "برنامه‌ریزی استوری", fields: fields.slice(0, 12) },
      { title: "انتشار و نتیجه", fields: fields.slice(12) },
    ];
  } else if (type === "idea") {
    fields = digitalIdeaFields;
    groups = [
      { title: "ثبت ایده", fields: fields.slice(0, 5) },
      { title: "اولویت و پیگیری", fields: fields.slice(5) },
    ];
  } else {
    fields = digitalPostFields;
    groups = [
      { title: "مشخصات و برنامه‌ی انتشار", fields: fields.slice(0, 12) },
      { title: "آمار انتشار", fields: fields.slice(12, 18) },
      { title: "راهبرد محتوا", fields: fields.slice(18) },
    ];
  }
  renderEntryGroups(
    digitalFieldsContainer,
    fields,
    `digital-${type}-field`,
    digitalGeneratedFields[type],
    digitalOptions,
    groups,
  );
  const sheetName = type === "story"
    ? "تقویم استوری (نگین)"
    : type === "idea" ? "بانک ایده" : "تقویم پست (کسری)";
  digitalEntryStatus.textContent = `${new Intl.NumberFormat("fa-IR").format(fields.length)} فیلد مطابق «${sheetName}» نمایش داده شد؛ اطلاعات ذخیره نمی‌شود.`;
}

callCenterOperator.addEventListener("change", renderCallCenterForm);
supportOperator.addEventListener("change", renderSupportForm);
surgerySource.addEventListener("change", renderSurgeryForm);
beautyOperator.addEventListener("change", renderBeautyForm);
ampouleEntryTarget.addEventListener("change", renderAmpouleForm);
digitalEntryType.addEventListener("change", renderDigitalForm);
function normalizeDigits(value) {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

function isValidJalaliDate(value) {
  const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(normalizeDigits(value.trim()));
  if (!match) return false;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const maxDay = month <= 6 ? 31 : 30;
  return year >= 1300 && year <= 1600 && month >= 1 && month <= 12 && day >= 1 && day <= maxDay;
}

function installFormValidation(form, status, extraValidation) {
  form.addEventListener("submit", (event) => {
    const dateInputs = [...form.querySelectorAll("input")].filter((input) =>
      input.name.startsWith("تاریخ") && !input.readOnly && input.value.trim(),
    );
    for (const input of dateInputs) {
      input.setCustomValidity(
        isValidJalaliDate(input.value) ? "" : "تاریخ شمسی را به شکل ۱۴۰۵/۰۸/۱۸ وارد کنید.",
      );
    }
    if (extraValidation) extraValidation(form);
    if (!form.reportValidity()) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    status.textContent = "اعتبارسنجی اولیه موفق بود؛ اطلاعات نه ذخیره شد و نه به جایی ارسال شد.";
  });
}

installFormValidation(callCenterForm, callCenterFormStatus);
installFormValidation(supportEntryForm, supportEntryStatus);
installFormValidation(surgeryEntryForm, surgeryEntryStatus);
installFormValidation(instagramLeadForm, instagramLeadStatus);
installFormValidation(adsEntryForm, adsEntryStatus, (form) => {
  const start = form.querySelector('[name="تاریخ شروع (شمسی)"]');
  const end = form.querySelector('[name="تاریخ پایان (شمسی)"]');
  if (start && end && isValidJalaliDate(start.value) && isValidJalaliDate(end.value)) {
    end.setCustomValidity(
      jalaliOrdinal(start.value.replaceAll("-", "/")) <= jalaliOrdinal(end.value.replaceAll("-", "/"))
        ? ""
        : "تاریخ پایان نباید پیش از تاریخ شروع باشد.",
    );
  }
});
installFormValidation(beautyEntryForm, beautyEntryStatus);
installFormValidation(ampouleEntryForm, ampouleEntryStatus);
installFormValidation(digitalEntryForm, digitalEntryStatus);
renderCallCenterForm();
renderSupportForm();
renderSurgeryForm();
renderInstagramLeadForm();
renderAdsForm();
renderBeautyForm();
renderAmpouleForm();
renderDigitalForm();

try {
  document.getElementById("today-label").textContent = new Intl.DateTimeFormat("fa-IR", {
    dateStyle: "full",
    calendar: "persian",
  }).format(new Date());
} catch {
  document.getElementById("today-label").textContent = "امروز";
}
// توضیح کوتاه هر «نتیجه» زیر همان فهرست (مثلاً «اقساط بلندمدت»: نقدینگی و سقف قسط).
document.addEventListener("change", e => {
  const s = e.target; if (s?.tagName !== "SELECT" || s.multiple) return;
  const hint = CALL_RESULT_HINTS[s.value]; let n = s.parentElement?.querySelector(":scope > .call-hint");
  if (!hint) { n?.remove(); return; }
  if (!n) { n = document.createElement("small"); n.className = "muted call-hint"; s.after(n); }
  n.textContent = hint;
});
