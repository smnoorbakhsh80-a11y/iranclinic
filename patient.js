"use strict";
// پنل بیمار: فقط دادهٔ خود بیمار و فقط از /api/patient/*؛ هیچ کد یا دادهٔ کارکنان این‌جا بارگذاری نمی‌شود.
(() => {
  const $ = id => document.getElementById(id);
  const fa = v => String(v).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);
  const en = v => String(v || "").replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
  const dayFmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
  const stampFmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const dayLabel = iso => dayFmt.format(new Date(`${iso}T12:00:00Z`));
  const statusNames = { new: "در انتظار پذیرش", done: "انجام شد", rejected: "انجام نشد" };
  const li = (text, sub, cls) => { const x = document.createElement("li"); if (cls) x.className = cls; const s = document.createElement("span"); s.textContent = text; x.append(s); if (sub) { const m = document.createElement("small"); m.textContent = sub; x.append(m); } return x; };
  const empty = (ul, text) => { if (!ul.children.length) ul.append(li(text, "", "pp-empty")); };
  const say = (id, text, bad) => { const m = $(id); m.textContent = text; m.classList.toggle("pp-bad", !!bad); };
  let idle;

  async function api(path, body) {
    const r = await fetch(path, body === undefined ? { credentials: "same-origin", cache: "no-store" } : { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && !["/api/patient/login", "/api/patient/verify"].includes(path)) { show(null); throw Error("زمان ورود تمام شده؛ دوباره وارد شوید."); }
    if (!r.ok) throw Error(j.error || "ارتباط برقرار نشد؛ دوباره امتحان کنید.");
    return j;
  }

  function show(me) {
    $("pp-login").hidden = !!me; $("pp-app").hidden = !me; $("pp-logout").hidden = !me;
    if (!me) { $("pp-nid").value = ""; otpMode(false); return; }
    $("pp-hello").textContent = me.name ? `${me.name} عزیز، خوش آمدید` : "خوش آمدید";
    const appts = $("pp-appts"); appts.replaceChildren();
    for (const a of me.appointments || []) {
      const date = [dayLabel(a.date), a.time && `ساعت ${fa(a.time)}`].filter(Boolean).join(" · ");
      const title = [a.service, a.department].filter((value, index, items) => value && items.indexOf(value) === index).join(" · ");
      appts.append(li(title || "نوبت کلینیک", date, "pp-appointment"));
    }
    empty(appts, "نوبت ثبت‌شده‌ای ندارید.");
    for (const v of me.visits || []) appts.append(li(v.label, `زمان پیشنهادی: ${v.window} · برای نوبت با پشتیبان هماهنگ کنید`, "pp-appointment pp-visit"));
    const svc = $("pp-service"); if (!svc.options.length) for (const [k, v] of Object.entries(me.services || {})) svc.append(new Option(v, k));
    const dt = $("pp-doctype"); if (!dt.options.length) for (const [k, v] of Object.entries(me.docTypes || {})) dt.append(new Option(v, k));
    const docs = $("pp-docs"); docs.replaceChildren();
    for (const d of me.docs || []) docs.append(li(`${d.type} · ${d.status}`, d.note ? `علت: ${d.note}` : ""));
    const club = $("pp-club"); club.replaceChildren();
    if (me.club) {
      const g = document.createElement("dl"); g.className = "pp-club";
      for (const [k, v] of [["امتیاز", Number(me.club.points || 0).toLocaleString("fa-IR")], ["سطح", me.club.tier || "هنوز سطحی ندارید"], ["کد معرف", me.club.code]]) { const w = document.createElement("div"), dt2 = document.createElement("dt"), dd = document.createElement("dd"); dt2.textContent = k; dd.textContent = v; w.append(dt2, dd); g.append(w); }
      club.append(g);
      const p = document.createElement("p"); p.className = "pp-muted pp-small"; p.textContent = "با معرفی دوستانتان با همین کد، امتیاز می‌گیرید."; club.append(p);
    } else { const p = document.createElement("p"); p.className = "pp-muted"; p.textContent = "هنوز عضو باشگاه نیستید؛ پس از اولین خدمت عضو می‌شوید."; club.append(p); }
    const reqs = $("pp-reqs"); reqs.replaceChildren();
    for (const r of me.requests || []) {
      const what = r.kind === "booking" ? `نوبت ${me.services?.[r.service] || ""}${r.time && r.day ? ` · ${dayLabel(r.day)} ساعت ${fa(r.time)}` : ""}` : `مدرک ${me.docTypes?.[r.docType] || ""}`;
      reqs.append(li(`${what} · ${r.kind === "booking" && r.time && r.status === "new" ? "در حال ثبت" : statusNames[r.status] || ""}`, [stampFmt.format(new Date(r.created * 1000)), r.reply].filter(Boolean).join(" · ")));
    }
    empty(reqs, "درخواستی ثبت نکرده‌اید.");
    slotsUi(me);
    tab();
    clearTimeout(idle); idle = setTimeout(logout, 25 * 60 * 1000); // پیش از پایان نشست سرور، خودکار خارج می‌شود
  }

  // منوی پنل بیمار: خانه، گرفتن نوبت، مدارک، باشگاه (نشانی # همان بخش)
  const TABS = ["home", "book", "docs", "club"];
  function tab() {
    const t = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "home";
    for (const p of document.querySelectorAll(".pp-page")) p.hidden = p.dataset.page !== t;
    for (const a of document.querySelectorAll(".pp-nav a")) { if (a.dataset.tab === t) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
  }
  addEventListener("hashchange", () => { tab(); scrollTo({ top: 0 }); });

  // گرفتن نوبت از ساعت‌های خالی‌ای که کلینیک تعریف کرده
  const pick = { service: "", day: "", time: "" };
  const chip = (text, sub, on, go) => { const b = document.createElement("button"); b.type = "button"; b.className = "pp-chip"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(on)); const t = document.createElement("span"); t.textContent = text; b.append(t); if (sub) { const m = document.createElement("small"); m.textContent = sub; b.append(m); } b.addEventListener("click", go); return b; };
  let lastMe = null;
  function slotsUi(me) {
    lastMe = me || lastMe; if (!lastMe) return;
    const slots = lastMe.slots || [], services = lastMe.services || {}, has = k => slots.some(x => x.service === k);
    const sc = $("pp-svc-chips"); sc.replaceChildren();
    for (const [k, v] of Object.entries(services)) { if (k === "postop") continue; sc.append(chip(v, has(k) ? "زمان خالی دارد" : "با درخواست", pick.service === k, () => { pick.service = k; pick.day = ""; pick.time = ""; say("pp-slot-msg", ""); slotsUi(); })); }
    const mine = slots.filter(x => x.service === pick.service), days = [...new Set(mine.map(x => x.day))].sort();
    $("pp-book").hidden = !pick.service || days.length > 0; if (!$("pp-book").hidden) $("pp-service").value = pick.service;
    $("pp-day-step").hidden = !days.length;
    const dc = $("pp-day-chips"); dc.replaceChildren();
    for (const d of days.slice(0, 21)) { const n = mine.filter(x => x.day === d).length; dc.append(chip(dayLabel(d), `${fa(n)} ساعت خالی`, pick.day === d, () => { pick.day = d; pick.time = ""; slotsUi(); })); }
    const times = mine.filter(x => x.day === pick.day).sort((a, b) => a.time.localeCompare(b.time));
    $("pp-time-step").hidden = !pick.day || !times.length;
    const tc = $("pp-time-chips"); tc.replaceChildren();
    for (const x of times) tc.append(chip(fa(x.time), "", pick.time === x.time, () => { pick.time = x.time; slotsUi(); }));
    const ready = pick.service && pick.day && pick.time && times.some(x => x.time === pick.time);
    $("pp-confirm-step").hidden = !ready;
    if (ready) $("pp-pick-sum").textContent = `${services[pick.service]} · ${dayLabel(pick.day)} · ساعت ${fa(pick.time)}${times.find(x => x.time === pick.time)?.place ? ` · بخش ${times.find(x => x.time === pick.time).place}` : ""}`;
  }
  $("pp-slot-go").addEventListener("click", async e => {
    const btn = e.currentTarget; btn.disabled = true; say("pp-slot-msg", "");
    try { await api("/api/patient/request", { service: pick.service, day: pick.day, time: pick.time, note: $("pp-slot-note").value }); $("pp-slot-note").value = ""; pick.day = ""; pick.time = ""; say("pp-slot-msg", "نوبت شما رزرو شد؛ تا چند دقیقهٔ دیگر در «نوبت‌های پیش رو» دیده می‌شود."); await refresh(); }
    catch (err) { say("pp-slot-msg", err.message, true); await refresh(); }
    finally { btn.disabled = false; }
  });

  const refresh = () => api("/api/patient/me").then(show).catch(() => show(null));
  async function logout() { clearTimeout(idle); try { await api("/api/patient/logout", {}); } catch { /* نشست از قبل بسته است */ } show(null); }

  // روزهای پیشنهادی: ۲۱ روز آینده به‌جز جمعه، به تقویم شمسی.
  const tehranToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(new Date());
  const days = $("pp-day"); days.append(new Option("نزدیک‌ترین روز خالی", ""));
  for (let i = 1, t = new Date(`${tehranToday}T12:00:00Z`); i <= 21; i++) { t.setUTCDate(t.getUTCDate() + 1); if (t.getUTCDay() === 5) continue; const iso = t.toISOString().slice(0, 10); days.append(new Option(dayLabel(iso), iso)); }

  $("pp-login-form").addEventListener("submit", async e => {
    e.preventDefault();
    const phone = en($("pp-phone").value).replace(/\D/g, ""), nid = en($("pp-nid").value).replace(/\D/g, "");
    if (!/^(0?9\d{9}|989\d{9})$/.test(phone)) return say("pp-login-msg", "شماره موبایل را کامل بنویسید.", true);
    if (nid.length !== 10) return say("pp-login-msg", "کد ملی ۱۰ رقم است.", true);
    const btn = e.submitter; btn.disabled = true; say("pp-login-msg", "");
    try { const r = await api("/api/patient/login", { phone, nid }); if (r.otp) { challenge = r.challenge; otpMode(true); } else await refresh(); }
    catch (err) { say("pp-login-msg", err.message, true); }
    finally { btn.disabled = false; }
  });

  // دستگاه تازه: کد پیامکی؛ بعد از تأیید، این مرورگر ۳۰ روز مورد اعتماد است.
  let challenge = "";
  function otpMode(on) { $("pp-login-form").hidden = on; $("pp-otp-form").hidden = !on; $("pp-otp").value = ""; say("pp-otp-msg", ""); if (on) $("pp-otp").focus(); else challenge = ""; }
  $("pp-otp-back").addEventListener("click", () => otpMode(false));
  $("pp-otp-form").addEventListener("submit", async e => {
    e.preventDefault();
    const code = en($("pp-otp").value).replace(/\D/g, "");
    if (code.length !== 6) return say("pp-otp-msg", "کد ۶ رقم است.", true);
    const btn = e.submitter; btn.disabled = true; say("pp-otp-msg", "");
    try { await api("/api/patient/verify", { challenge, code }); await refresh(); }
    catch (err) { say("pp-otp-msg", err.message, true); if (/منقضی|دوباره وارد/.test(err.message)) setTimeout(() => otpMode(false), 1800); }
    finally { btn.disabled = false; }
  });

  $("pp-book").addEventListener("submit", async e => {
    e.preventDefault(); const btn = e.submitter; btn.disabled = true;
    try { await api("/api/patient/request", { service: $("pp-service").value, day: $("pp-day").value, part: $("pp-part").value, note: $("pp-note").value }); $("pp-note").value = ""; say("pp-book-msg", "درخواست ثبت شد. پذیرش با شما تماس می‌گیرد."); await refresh(); }
    catch (err) { say("pp-book-msg", err.message, true); }
    finally { btn.disabled = false; }
  });

  $("pp-upload").addEventListener("submit", async e => {
    e.preventDefault(); const file = $("pp-file").files[0], btn = e.submitter;
    if (!file) return say("pp-upload-msg", "فایل را انتخاب کنید.", true);
    btn.disabled = true; say("pp-upload-msg", "در حال آماده‌سازی و ارسال…");
    try {
      const ready = await ppCompress(file);
      if (ready.size > 10 * 1024 * 1024) throw Error("حجم فایل بیشتر از ۱۰ مگابایت است.");
      await api("/api/patient/upload", { docType: $("pp-doctype").value, mime: ready.type, fileName: ready.name, contentBase64: ready.b64 });
      $("pp-file").value = ""; say("pp-upload-msg", "مدرک رسید و در صف بررسی است."); await refresh();
    } catch (err) { say("pp-upload-msg", err.message, true); }
    finally { btn.disabled = false; }
  });

  $("pp-logout").addEventListener("click", logout);
  refresh();
})();

// عکس پیش از ارسال در همین مرورگر به JPEG (ضلع بلند حداکثر ۲۴۰۰ پیکسل، کیفیت ۰٫۸۵) تبدیل می‌شود تا هر مرورگری نمایشش دهد و حجم کم شود؛ PDF دست نمی‌خورد.
const PP_MAX_SIDE = 2400, PP_QUALITY = 0.85;
function ppReadDataURL(blob) { return new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(Error("فایل خوانده نشد.")); r.readAsDataURL(blob); }); }
async function ppCompress(file) {
  const plain = async () => ({ type: file.type, name: file.name, size: file.size, b64: (await ppReadDataURL(file)).split(",")[1] || "" });
  if (!/^image\//.test(file.type) || file.type === "image/gif") return plain();
  try {
    let src;
    if (typeof createImageBitmap === "function") src = await createImageBitmap(file);
    else { src = new Image(); src.src = await ppReadDataURL(file); await src.decode(); }
    const w = src.width, h = src.height, k = Math.min(1, PP_MAX_SIDE / Math.max(w, h));
    const canvas = document.createElement("canvas"); canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
    canvas.getContext("2d").drawImage(src, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", PP_QUALITY), b64 = url.split(",")[1] || "";
    return { type: "image/jpeg", name: file.name.replace(/\.[^.]+$/, "") + ".jpg", size: Math.floor(b64.length * 3 / 4), b64 };
  } catch { return plain(); } // مرورگر عکس را باز نکرد (مثلاً HEIC در کروم): همان فایل می‌رود و سرور تبدیلش می‌کند.
}
