"use strict";
// ذخیرهٔ دائمی و هم‌زمانی بین کارکنان. دادهٔ پایه (آبان، شیت‌ها، مالی) در هر ورود یکسان ساخته می‌شود؛
// هر تغییر روی آن (رکورد تازه، ویرایش، حذف) به سرور می‌رود (/api/store/push) و تغییر همکاران گرفته می‌شود (/api/store/pull).
// واحد ذخیره «رکورد» است (مجموعه + شناسه). آخرین ثبت هر رکورد معتبر است. مالی را فقط نقش‌های مالی می‌خوانند.

const storeState = { ready: false, version: 0, hashes: new Map(), versions: new Map(), conflicts: 0, busy: false, timer: null, pendingRemote: false, lastSaved: null, error: "" };
// دادهٔ ثابتِ ورود (برای هر کاربر یکسان ساخته می‌شود و ویرایش نمی‌شود) ذخیره نمی‌شود.
const STORE_SKIP = new Set(["demo.state.sourceRecords", "demo.state.surgeryFinance", "demo.state.externalSources", "demo.state.csvReceptionBills", "demo.state.csvClubHistory", "demo.state.importIssues", "demo.state.supportBoardTemplates", "demo.state.supportSourceTasks", "demo.state.sourceOverview", "demo.state.importedWork", "demo.state.csvImportCounts", "demo.state.sheetBeauty", "fin.api", "fin.walletHook", "club.api", "beauty.api", "voip.api", "intake.api", "inbox.api"]);
function storeRoots() {
  const roots = [["demo.state", demo.state], ["fin", fin.data], ["beauty", beauty.data], ["club", club.data], ["voip", voip.data], ["intake", intake.data], ["inbox", inbox.data], ["internal", internal]];
  if (typeof ads === "object") roots.push(["ads", ads.data]);
  const out = [["demo.people", demo.people], ["tasks", typeof tasks !== "undefined" ? tasks : []], ["fin.banks", fin.banks], ["fin.parties", fin.parties], ["fin.products", fin.products], ["fin.services", fin.services], ["fin.exchanges", fin.exchanges]];
  // داده‌ی بخش‌ها (باشگاه، مدارک، پیام‌ها، مالی…) گاهی داخل demo.state هم نگه داشته می‌شود؛ همان شیء دوبار ثبت نشود.
  const moduleData = new Set(roots.slice(1).map(([, o]) => o).filter(Boolean));
  for (const [prefix, obj] of roots) for (const [k, v] of Object.entries(obj || {})) {
    const name = `${prefix}.${k}`; if (STORE_SKIP.has(name) || typeof v === "function" || v === null || typeof v !== "object" || (k === "me" && prefix === "internal") || (prefix === "demo.state" && moduleData.has(v))) continue;
    out.push([name, v]);
  }
  return out.filter(([n]) => !STORE_SKIP.has(n));
}
// هر مجموعه: آرایهٔ رکورددار (با id) ← هر رکورد جدا؛ آرایهٔ بی‌شناسه ← یک رکورد «همه»؛ شیء ← هر کلید یک رکورد.
function storeRecords(coll) {
  if (Array.isArray(coll)) { if (coll.length && coll.every(x => x && typeof x === "object" && (typeof x.id === "string" || typeof x.id === "number"))) return coll.map(x => [String(x.id), x]); return [["__all__", coll]]; }
  if (coll instanceof Set || coll instanceof Map) return [];
  return Object.entries(coll);
}
const storeKey = (c, id) => `${c}\u0001${id}`;
// ثبت‌های فرستاده‌نشده (قطع اتصال یا پایان نشست) در همین مرورگر می‌مانند تا بعد از ورود دوباره فرستاده شوند؛ بعد از ارسال پاک می‌شوند.
const storePendingKey = () => `clinic-pending:${session.user?.username || ""}`;
// فقط در حافظهٔ همین زبانه (با بستن زبانه پاک می‌شود)؛ اطلاعات بیمار روی دستگاه کارکنان نمی‌ماند. قبلاً در حافظهٔ دائمی مرورگر بود که پاک می‌شود.
try { for (const k of Object.keys(localStorage)) if (k.startsWith("clinic-pending:")) localStorage.removeItem(k); } catch {}
function storeKeepPending(changes) { try { sessionStorage.setItem(storePendingKey(), JSON.stringify(changes)); } catch {} }
function storeClearPending() { try { sessionStorage.removeItem(storePendingKey()); } catch {} }
function storeReadPending() { try { return JSON.parse(sessionStorage.getItem(storePendingKey()) || "[]"); } catch { return []; } }
function storeSnapshot() {
  const now = new Map();
  for (const [c, coll] of storeRoots()) for (const [id, rec] of storeRecords(coll)) { let j; try { j = JSON.stringify(rec); } catch { continue; } if (j !== undefined) now.set(storeKey(c, id), j); }
  return now;
}
// فقط هنگام دریافت دسته‌ای: شمارهٔ ردیف هر شناسه یک بار ساخته می‌شود تا با دادهٔ زیاد صفحه قفل نکند.
let storeIndex = null;
function storeFind(coll, id) {
  if (!storeIndex) return coll.findIndex(x => x && String(x.id) === id);
  let map = storeIndex.get(coll);
  if (!map) { map = new Map(); coll.forEach((x, i) => { if (x && !map.has(String(x.id))) map.set(String(x.id), i); }); storeIndex.set(coll, map); }
  return map.get(id) ?? -1;
}
function storeApply(ch, roots) {
  // «برنامهٔ نوبت‌دهی» تا کسی در همین مرورگر آن را نساخته در مدل نیست؛ بدون ساختنش رکورد سرور هیچ‌وقت در مرورگرهای دیگر نمی‌نشست
  // (نوبت‌های خالی پنل بیمار صفر منتشر می‌شد). فقط وقتی سرور رکوردی دارد ساخته می‌شود، پس چیزی خالی به سرور برنمی‌گردد.
  if (ch.c === "demo.state.bookingSchedule" && !demo.state.bookingSchedule) { demo.state.bookingSchedule = { rows: [], closed: [] }; roots?.set(ch.c, demo.state.bookingSchedule); }
  const coll = roots ? roots.get(ch.c) : storeRoots().find(([n]) => n === ch.c)?.[1]; if (!coll) return false;
  if (Array.isArray(coll)) {
    if (ch.id === "__all__") { if (!ch.del && Array.isArray(ch.d)) coll.splice(0, coll.length, ...ch.d); storeIndex?.delete(coll); return true; }
    const i = storeFind(coll, ch.id);
    if (ch.del) { if (i >= 0) { coll.splice(i, 1); storeIndex?.delete(coll); } return true; }
    if (i >= 0 && coll[i] && typeof coll[i] === "object" && ch.d && typeof ch.d === "object") { for (const k of Object.keys(coll[i])) delete coll[i][k]; Object.assign(coll[i], ch.d); } else if (i >= 0) coll[i] = ch.d; else { coll.push(ch.d); storeIndex?.get(coll)?.set(ch.id, coll.length - 1); }
    return true;
  }
  if (ch.del) delete coll[ch.id];
  else if (coll[ch.id] && typeof coll[ch.id] === "object" && ch.d && typeof ch.d === "object" && !Array.isArray(ch.d)) { for (const k of Object.keys(coll[ch.id])) delete coll[ch.id][k]; Object.assign(coll[ch.id], ch.d); }
  else coll[ch.id] = ch.d;
  return true;
}
async function storePull() {
  let applied = 0;
  for (let guard = 0; guard < 200; guard++) {
    const r = await fetch(`/api/store/pull?since=${storeState.version}`, { credentials: "same-origin", cache: "no-store" }); if (r.status === 401) { storeState.expired = true; throw Error("نشست شما تمام شده؛ دوباره وارد شوید."); } if (!r.ok) throw Error("خواندن ثبت‌های ذخیره‌شده ناموفق بود.");
    const body = await r.json();
    const roots = new Map(storeRoots());
    storeIndex = new Map();
    for (const ch of body.changes) { storeState.versions.set(storeKey(ch.c, ch.id), ch.v); if (storeApply(ch, roots)) { applied++; storeState.hashes.set(storeKey(ch.c, ch.id), ch.del ? undefined : JSON.stringify(ch.d)); if (ch.del) storeState.hashes.delete(storeKey(ch.c, ch.id)); } }
    storeIndex = null;
    storeState.version = Math.max(storeState.version, body.version); if (!body.more) break;
  }
  // ثبت‌های قدیمیِ ذخیره‌شده ممکن است مرحلهٔ تکراری (مثل دو «تماس ۷۲ ساعته») برگردانند؛ بعد از هر دریافت ادغام می‌شوند.
  if (applied) try { demo.dedupeImported?.(); } catch {}
  return applied;
}
// ادغام سه‌طرفه: از نسخهٔ تازهٔ سرور شروع می‌کند و فقط فیلدهایی را که همین کاربر عوض کرده روی آن می‌گذارد.
function storeMerge(base, local, server) {
  const plain = x => x && typeof x === "object" && !Array.isArray(x);
  if (!plain(local) || !plain(server)) return JSON.stringify(local) !== JSON.stringify(base) ? local : server;
  const out = { ...server }, b = plain(base) ? base : {};
  for (const k of new Set([...Object.keys(b), ...Object.keys(local)])) { if (JSON.stringify(local[k]) === JSON.stringify(b[k])) continue; if (k in local) out[k] = local[k]; else delete out[k]; }
  return out;
}
async function storePush() {
  const now = storeSnapshot(), changes = [];
  const bv = k => storeState.versions.get(k) || 0;
  for (const [k, j] of now) if (storeState.hashes.get(k) !== j) { const [c, id] = k.split("\u0001"); changes.push({ c, id, d: JSON.parse(j), bv: bv(k) }); }
  for (const k of storeState.hashes.keys()) if (!now.has(k)) { const [c, id] = k.split("\u0001"); changes.push({ c, id, del: true, bv: bv(k) }); }
  const next = new Map(storeState.hashes); let merged = 0;
  for (let i = 0; i < changes.length; i += 1500) {
    const part = changes.slice(i, i + 1500);
    // keepalive فقط برای بستهٔ کوچک (مرورگر بیش از ۶۴ کیلوبایت را با keepalive نمی‌فرستد).
    const body = JSON.stringify({ changes: part });
    let r; try { r = await fetch("/api/store/push", { method: "POST", credentials: "same-origin", keepalive: body.length < 60000, headers: { "Content-Type": "application/json" }, body }); } catch { storeKeepPending(changes); throw Error("اتصال به سرور قطع است؛ ثبت‌ها در همین مرورگر نگه داشته شد و بعداً فرستاده می‌شود."); }
    if (r.status === 401) { storeKeepPending(changes); storeState.expired = true; throw Error("نشست شما تمام شده؛ دوباره وارد شوید. ثبت‌های شما در همین مرورگر نگه داشته شد."); }
    if (!r.ok) { storeKeepPending(changes); throw Error((await r.json().catch(() => ({}))).error || "ذخیره نشد."); }
    const res = await r.json().catch(() => ({}));
    for (const a of res.applied || []) { const k = storeKey(a.c, a.id); storeState.versions.set(k, a.v); if (now.has(k)) next.set(k, now.get(k)); else next.delete(k); }
    // نقش این کاربر اجازهٔ این تغییر را ندارد: دوباره فرستاده نمی‌شود و به کاربر گفته می‌شود.
    for (const d of res.denied || []) { const k = storeKey(d.c, d.id); if (now.has(k)) next.set(k, now.get(k)); else next.delete(k); storeState.denied = (storeState.denied || 0) + 1; if (d.why && typeof v5Toast === "function") v5Toast(`در سرور ثبت نشد: ${d.why}`, "circle-alert", "error"); }
    // تعارض: همکار همین رکورد را هم‌زمان عوض کرده؛ ادغام فیلدبه‌فیلد و ارسال دوباره در نوبت بعد.
    for (const cf of res.conflicts || []) { const k = storeKey(cf.c, cf.id); storeState.versions.set(k, cf.v); merged++;
      if (cf.del) { next.delete(k); continue; }
      const base = storeState.hashes.has(k) ? JSON.parse(storeState.hashes.get(k)) : undefined, local = now.has(k) ? JSON.parse(now.get(k)) : undefined;
      const m = local === undefined ? cf.d : storeMerge(base, local, cf.d); storeApply({ c: cf.c, id: cf.id, d: m }); next.set(k, JSON.stringify(cf.d)); }
  }
  storeState.hashes = next; storeClearPending(); if (merged) { storeState.conflicts += merged; storeSoon(); storeRerender(false); } return changes.length;
}
// A financial correction is saved as one version-checked batch, never through the conflict merger.
async function storeReceptionCorrection(input) {
  if (session.demo) return fin.correctReceptionInvoice(input);
  if (!storeState.ready || storeState.busy) throw Error("ذخیرهٔ قبلی هنوز تمام نشده است؛ دوباره تلاش کنید.");
  storeState.busy = true;
  try {
    await storePush(); await storePull();
    const changes = fin.prepareReceptionCorrection(input).map(ch=>({...ch,bv:storeState.versions.get(storeKey(ch.c,ch.id)) || 0}));
    const response = await fetch("/api/store/push",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({changes,receptionCorrection:true})});
    const result = await response.json();
    if (!response.ok) { if (response.status === 409) await storePull(); throw Error(result.error || "اصلاح ارسال نشد."); }
    if (result.applied.length !== changes.length) throw Error("ثبت کامل اصلاح تأیید نشد؛ صفحه را دوباره باز کنید.");
    for (const [i,ch] of changes.entries()) {
      const k=storeKey(ch.c,ch.id);storeApply(ch);storeState.versions.set(k,result.applied[i].v);storeState.hashes.set(k,JSON.stringify(ch.d));
    }
    storeState.lastSaved=Date.now(); return {voucherId:changes[1].d};
  } finally { storeState.busy=false;storeIndicator(); }
}
function storeIndicator() {
  let b = byId("store-status"); if (!b) { b = el("div", "", "store-status"); b.id = "store-status"; b.setAttribute("role", "status"); document.body.append(b); }
  b.classList.toggle("warning", !!storeState.error);
  b.replaceChildren(el("span", storeState.error ? `ذخیره نشد: ${storeState.error}` : storeState.lastSaved ? `ذخیره شد · ${new Date(storeState.lastSaved).toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" })}` : "ثبت‌ها روی سرور ذخیره می‌شود"));
  if (!storeState.error && !storeState.denied && !storeState.pendingRemote && !storeState.expired) {
    b.title = b.textContent; b.setAttribute("aria-label", b.title);
    b.textContent = storeState.busy ? "…" : storeState.lastSaved ? "✓" : "•";
  } else { b.removeAttribute("aria-label"); b.removeAttribute("title"); }
  if (storeState.denied) b.append(el("span", `${storeState.denied.toLocaleString("fa-IR")} تغییر به‌دلیل سطح دسترسی ثبت نشد`));
  if (storeState.expired) b.append(action("ورود دوباره", () => location.reload(), "text-button"));
  else if (storeState.error && !storeState.ready) b.append(action("بارگذاری دوباره", () => location.reload(), "text-button"));
  if (storeState.pendingRemote) b.append(action("ثبت تازهٔ همکاران رسید؛ نمایش", () => { storeState.pendingRemote = false; storeRerender(true); }, "text-button"));
}
function storeRerender(force) {
  const busyForm = document.activeElement && document.activeElement.closest?.("form, .bt-form") && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (busyForm && !force) { storeState.pendingRemote = true; storeIndicator(); return; }
  const v = location.hash.slice(1); if (v && typeof navigateToView === "function") { const y = scrollY; navigateToView(v); scrollTo(0, y); }
}
async function storeTick() {
  if (!storeState.ready || storeState.busy || storeState.expired) return; storeState.busy = true;
  try { const sent = await storePush(); const got = await storePull(); if (sent) storeState.lastSaved = Date.now(); storeState.error = ""; if (got) storeRerender(false); }
  catch (e) { storeState.error = e.message || "اتصال برقرار نیست"; }
  finally { storeState.busy = false; storeIndicator(); }
}
const storeSoon = () => { clearTimeout(storeState.timer); storeState.timer = setTimeout(storeTick, 700); };
async function storeInit() {
  if (session.demo || !session.user) return null;
  // اگر دادهٔ پایهٔ آبان کامل نیامد، ذخیره روشن نمی‌شود تا هیچ ثبتی روی دادهٔ ناقص یا نمونه ذخیره نشود.
  if (document.body.dataset.abanNative !== "ready") { storeState.error = "دادهٔ پایه کامل بارگذاری نشد؛ صفحه را دوباره باز کنید. تا آن موقع چیزی ثبت نکنید."; storeIndicator(); return null; }
  try {
    await storePull();                         // ثبت‌های ذخیره‌شده روی دادهٔ پایه
    // یک بیمار = یک پرونده: ثبت‌های ذخیره‌شده‌ای که هنوز به پروندهٔ تکراری اشاره دارند، پیش از نقطهٔ مقایسه یکی می‌شوند (چیزی حذف یا ارسال نمی‌شود).
    if (typeof unifyPeople === "function") globalThis.unifyReport = unifyPeople(demo, unifyRoots());
    storeState.hashes = storeSnapshot();      // نقطهٔ شروع مقایسه
    const pending = storeReadPending(); for (const ch of pending) storeApply(ch); // ثبت‌های فرستاده‌نشدهٔ قبلی همین کاربر
    const r = new Uint32Array(1); crypto.getRandomValues(r);
    globalThis.CLINIC_ID_PREFIX = `${r[0].toString(36).slice(0, 5)}.`; // شناسهٔ ثبت‌های تازهٔ این نشست
    storeState.ready = true;
    for (const ev of ["submit", "click", "change"]) document.addEventListener(ev, storeSoon, true);
    setInterval(storeTick, 10000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") storeTick(); });
    addEventListener("pagehide", () => { storeTick(); });
    if (pending.length) await storeTick();
    storeIndicator(); storeRerender(true);
    return { version: storeState.version, records: storeState.hashes.size };
  } catch (e) { storeState.error = e.message; storeIndicator(); return null; }
}
