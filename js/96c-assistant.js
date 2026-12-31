"use strict";
// دستیار هوشمند (۱۴۰۵/۱۰/۱۰): پرسش و پاسخ همهٔ کارکنان با مدل زبانی از راه سرور (assistant.py).
// گفت‌وگو فقط در همین صفحه می‌ماند و با بستن پنل پاک می‌شود؛ پاسخ همیشه متن ساده است، نه HTML.
const aiState = { mode: "quick", turns: [], notes: [], busy: false, status: null, stats: false, draft: "" };
const AI_STARTERS = [
  ["خلاصه کن", "این متن را در چند جملهٔ کوتاه خلاصه کن و کارهای لازم را بنویس:\n"],
  ["پیش‌نویس پاسخ", "برای این پیام یک پاسخ محترمانه و کوتاه بنویس:\n"],
  ["متن را بهتر کن", "این متن را روان و رسمی بازنویسی کن:\n"],
  ["ایرادها را پیدا کن", "این گزارش یا روند را بررسی کن؛ سه ایراد مهم، دلیل هر کدام و یک اقدام پیشنهادی بنویس:\n"],
];
LUCIDE["sparkles"] ||= '<path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/>';
{
  // منوی دسکتاپ از HUBS و منوی موبایل از ALL_HUBS ساخته می‌شود؛ در هر دو ثبت می‌شود.
  const hub = { id: "assistant", t: "دستیار هوشمند", ic: "sparkles", v: ["assistant"] };
  if (!HUBS.some(h => h.id === hub.id)) HUBS.push(hub);
  if (!ALL_HUBS.some(h => h.id === hub.id)) { const i = ALL_HUBS.findIndex(h => h.id === "settings"); ALL_HUBS.splice(i < 0 ? ALL_HUBS.length : i, 0, hub); }
  TAB_LABEL.assistant = "دستیار هوشمند"; titles.assistant = "دستیار هوشمند"; permViews.assistant = "account";
  if (typeof SUB_ICON === "object") SUB_ICON.assistant = "sparkles";
}
const aiToman = n => `${faDigits(Number(n || 0).toLocaleString("en-US"))} تومان`;
async function aiApi(path, body) {
  const r = await fetch(path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  let d = {}; try { d = await r.json(); } catch { /* پاسخ غیر JSON */ }
  if (!r.ok) throw new Error(d.error || "پاسخی از سرور نرسید.");
  return d;
}
// نام کامل بیماران همین پنل پیش از خروج از مرورگر هم پوشانده می‌شود (سرور دوباره بررسی می‌کند).
const aiNorm = s => String(s || "").replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\s\u200c]+/g, " ").trim();
function aiMask(text) {
  let out = text; const flat = aiNorm(text);
  for (const p of demo.people) {
    const n = aiNorm(p.name); if (n.length < 6 || !n.includes(" ") || !flat.includes(n)) continue;
    const pat = n.split(" ").map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ی/g, "[یي]").replace(/ک/g, "[کك]")).join("[\\s\\u200c]+");
    out = out.replace(new RegExp(`(?<![آ-ی])${pat}(?![آ-ی])`, "g"), "[نام]");
  }
  return out;
}
async function aiRefresh() {
  try { aiState.status = await aiApi("/api/ai/status"); message("assistant-status", ""); }
  catch (e) { aiState.status = null; message("assistant-status", session.demo ? "در نسخهٔ نمایشی دستیار وصل نیست." : e.message, true); }
  renderAssistant();
}
async function aiSend() {
  const text = aiState.draft.trim(); if (!text || aiState.busy) return;
  const mode = aiState.mode, masked = aiMask(text), keep = aiState.turns.slice(-6);
  aiState.busy = true; aiState.turns.push({ role: "user", content: masked }); aiState.draft = ""; renderAssistant();
  try {
    const { job, hidden } = await aiApi("/api/ai/ask", { mode, stats: aiState.stats, messages: [...keep, { role: "user", content: masked }] });
    let r, misses = 0;
    for (let i = 0; i < 260; i++) {
      await new Promise(ok => setTimeout(ok, i < 5 ? 800 : 2000));
      try { r = await aiApi(`/api/ai/result?job=${encodeURIComponent(job)}`); misses = 0; } catch (e) { if (++misses > 4) throw e; continue; }
      if (r.state !== "working") break;
    }
    if (r?.state !== "done") throw new Error(r?.error || "پاسخ بیش از حد طول کشید؛ دوباره بپرسید.");
    const notes = [r.note, hidden || masked !== text ? "نام یا شماره‌ای که نوشته بودید پیش از ارسال پوشانده شد." : ""].filter(Boolean).join(" ");
    aiState.turns.push({ role: "assistant", content: r.text, notes });
    message("assistant-status", "");
  } catch (e) {
    aiState.turns.pop(); aiState.draft = text; message("assistant-status", e.message, true);
  }
  aiState.busy = false;
  try { aiState.status = await aiApi("/api/ai/status"); } catch { /* مصرف بعداً تازه می‌شود */ }
  renderAssistant(); byId("ai-input")?.focus();
}
function aiAdmin(a) {
  const box = el("details", undefined, "panel ai-admin"); box.open = !aiState.status.ready;
  box.append(el("summary", "تنظیمات دستیار (فقط مدیر)"));
  const key = el("input"); key.type = "password"; key.id = "ai-key"; key.autocomplete = "off"; key.dir = "ltr";
  key.placeholder = a.hasKey ? "کلید ثبت شده است؛ برای تعویض، کلید تازه را بچسبانید" : "کلید هیبانا را اینجا بچسبانید"; key.disabled = a.keyFromEnv;
  const caps = [["clinicCap", "سقف ماهانهٔ کل کلینیک (تومان)"], ["leadCap", "سقف هر سرپرست (تومان)"], ["staffCap", "سقف هر کارمند (تومان)"]].map(([k, t]) => { const i = el("input"); i.id = `ai-${k}`; i.inputMode = "numeric"; i.dir = "ltr"; i.value = a[k].toLocaleString("en-US"); return [k, t, i]; });
  const on = el("input"); on.type = "checkbox"; on.id = "ai-on"; on.checked = a.enabled;
  const onLabel = el("label", undefined, "ai-check"); onLabel.append(on, document.createTextNode(" دستیار برای همهٔ کارکنان روشن باشد"));
  const grid = el("div", undefined, "ai-grid"); grid.append(labelled("کلید", key), ...caps.map(([, t, i]) => labelled(t, i)));
  const save = action("ذخیرهٔ تنظیمات", async () => {
    const body = { enabled: on.checked }; if (key.value.trim()) body.key = key.value.trim();
    for (const [k, t, i] of caps) { const raw = normalizeDigits(i.value).replace(/[,٬\s]/g, ""); if (!/^\d+$/.test(raw)) { message("assistant-status", `«${t}» باید عدد باشد.`, true); i.focus(); return; } body[k] = Number(raw); }
    try { aiState.status = await aiApi("/api/ai/config", body); renderAssistant(); message("assistant-status", "تنظیمات ذخیره شد."); } catch (e) { message("assistant-status", e.message, true); }
  });
  const test = action("آزمون اتصال", async () => {
    test.disabled = true; message("assistant-status", "در حال آزمون هر دو مدل…");
    try { const { results } = await aiApi("/api/ai/test", { go: true }); message("assistant-status", results.map(r => `${r.title}: ${r.ok ? "وصل است" : r.error}`).join(" · "), results.some(r => !r.ok)); } catch (e) { message("assistant-status", e.message, true); }
    test.disabled = false;
  }, "text-button"); test.disabled = !a.hasKey;
  const bar = el("div", undefined, "ai-bar"); bar.append(save, test);
  box.append(grid, onLabel, bar, el("p", `مصرف این ماه کلینیک: ${aiToman(a.total)} از ${aiToman(a.clinicCap)}`, "ai-use"));
  if (a.users.length) { const ul = el("ul", undefined, "ai-users"); for (const u of a.users) ul.append(el("li", `${u.user}: ${faDigits(u.n)} پرسش، ${aiToman(u.cost)}`)); box.append(ul); }
  return box;
}
function renderAssistant() {
  const root = byId("assistant-root"); if (!root) return; root.replaceChildren();
  const s = aiState.status; if (!s) return;
  if (s.admin) root.append(aiAdmin(s.admin));
  if (!s.ready) { if (!s.admin) root.append(el("p", "دستیار هنوز روشن نشده است؛ مدیر باید آن را فعال کند.", "data-message")); return; }
  const chat = el("section", undefined, "panel ai-chat"), log = el("div", undefined, "ai-log"); log.setAttribute("aria-live", "polite");
  if (!aiState.turns.length) {
    log.append(el("p", "متن یا پرسش خود را بنویسید، یا یکی از این‌ها را انتخاب کنید:", "ai-empty"));
    const row = el("div", undefined, "ai-bar"); for (const [t, p] of AI_STARTERS) row.append(action(t, () => { aiState.draft = p + aiState.draft; renderAssistant(); byId("ai-input").focus(); }, "text-button")); log.append(row);
  }
  for (const t of aiState.turns) {
    const b = el("article", undefined, `ai-msg ${t.role === "user" ? "me" : "bot"}`); b.append(el("strong", t.role === "user" ? "شما" : "دستیار"), el("p", t.content));
    if (t.notes) b.append(el("small", t.notes));
    if (t.role === "assistant") b.append(action("کپی", async () => { try { await navigator.clipboard.writeText(t.content); message("assistant-status", "پاسخ کپی شد."); } catch { message("assistant-status", "کپی نشد؛ متن را انتخاب کنید.", true); } }, "text-button"));
    log.append(b);
  }
  if (aiState.busy) log.append(el("p", aiState.mode === "deep" ? "در حال تحلیل… ممکن است چند دقیقه طول بکشد." : "در حال نوشتن پاسخ…", "ai-wait"));
  const modes = el("div", undefined, "ai-bar ai-modes"); modes.setAttribute("role", "group"); modes.setAttribute("aria-label", "نوع پاسخ");
  for (const m of s.modes) { const b = action(m.title, () => { aiState.mode = m.id; renderAssistant(); }, "text-button"); b.setAttribute("aria-pressed", String(m.id === aiState.mode)); b.disabled = aiState.busy; modes.append(b); }
  const input = el("textarea"); input.id = "ai-input"; input.rows = 5; input.maxLength = s.modes.find(m => m.id === aiState.mode).maxChars; input.value = aiState.draft; input.disabled = aiState.busy;
  input.addEventListener("input", () => { aiState.draft = input.value; });
  const send = action("بفرست", aiSend); send.id = "ai-send"; send.disabled = aiState.busy;
  const fresh = action("گفت‌وگوی تازه", () => { aiState.turns = []; renderAssistant(); }, "text-button"); fresh.disabled = aiState.busy || !aiState.turns.length;
  const bar = el("div", undefined, "ai-bar"); bar.append(send, fresh);
  chat.append(log, modes, labelled("پرسش یا متن", input));
  if (s.stats) { const c = el("input"); c.type = "checkbox"; c.id = "ai-stats"; c.checked = aiState.stats; c.addEventListener("change", () => { aiState.stats = c.checked; }); const l = el("label", undefined, "ai-check"); l.append(c, document.createTextNode(" آمار تجمیعی شش ماه اخیر پنل را هم ببیند (بدون نام)")); chat.append(l); }
  chat.append(bar, el("p", `نام، شماره و کد ملی بیمار ننویسید. پاسخ ممکن است اشتباه باشد؛ پیش از استفاده بررسی کنید. مصرف این ماه شما: ${aiToman(s.spent)} از ${aiToman(s.cap)}`, "ai-use"));
  root.append(chat);
}
document.addEventListener("clinic:view", e => { if (e.detail === "assistant") aiRefresh(); });
