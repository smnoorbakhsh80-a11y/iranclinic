"use strict";
// ارتباط داخلی (درخواست مدیر ۱۴۰۵/۰۹/۰۸): گفت‌وگو با اعضا، سنجاق، منشن، دیده‌شدن، فایل و عکس (بدون پیوند پرونده)؛
// نامه با گیرندهٔ واحد یا فرد، رونوشت، فوریت، مهلت، شماره و پیوست فایل؛ صورتجلسه با نوع جلسه (هفتگی یا دپارتمان).
const unitStaff = u => staff.filter(s => s.unit === u).map(s => s.id);
const fileLink = f => { const url = `/api/files/get?id=${encodeURIComponent(f.fileId)}`; if (/^image\//.test(f.mime || "")) { const img = el("img", undefined, "chat-img"); img.src = url; img.alt = f.name || "عکس"; img.loading = "lazy"; img.addEventListener("click", () => window.open(url, "_blank", "noopener")); return img; } return action(`پیوست: ${f.name || "فایل"}`, () => window.open(url, "_blank", "noopener"), "text-button"); };
const withMentions = (text, members) => { const p = el("p"); const names = members.map(id => staffName(id)).filter(Boolean).sort((a, b) => b.length - a.length); let rest = text; while (rest) { let hit = -1, who = ""; for (const n of names) { const i = rest.indexOf(`@${n}`); if (i >= 0 && (hit < 0 || i < hit)) { hit = i; who = n; } } if (hit < 0) { p.append(document.createTextNode(rest)); break; } p.append(document.createTextNode(rest.slice(0, hit)), el("mark", `@${who}`, "mention")); rest = rest.slice(hit + who.length + 1); } return p; };
chatThread = function (c, statusId = "chat-status") {
  const record = el("article", undefined, "panel cc-record bt-form chat-thread");
  record.append(recordHead(chatName(c), c.kind === "direct" ? "گفت‌وگوی خصوصی" : `${c.kind === "channel" ? "کانال · فقط مدیر می‌نویسد · " : ""}${faDigits(c.members.length)} عضو`));
  // اعضا
  const mem = el("div", undefined, "chat-members"); for (const id of c.members) mem.append(el("span", `${staffName(id)}${units[staff.find(s => s.id === id)?.unit] ? ` · ${units[staff.find(s => s.id === id).unit]}` : ""}`, "check-chip")); record.append(mem);
  // سنجاق‌شده‌ها
  const pinned = c.messages.filter(m => m.pinned); if (pinned.length) { const pb = el("div", undefined, "chat-pinned"); pb.append(el("strong", "سنجاق‌شده")); for (const m of pinned) pb.append(el("p", `${staffName(m.from)}: ${m.text.slice(0, 160)}`)); record.append(pb); }
  const list = el("ol", undefined, "chat-messages"); let lastDay = "";
  for (const m of c.messages) {
    const day = isoDay(m.at); if (day !== lastDay) { list.append(el("li", dayLabel(day), "chat-day")); lastDay = day; }
    if (m.from === "system") { list.append(el("li", m.text, "system")); continue; }
    const li = el("li", undefined, `${m.from === internal.me ? "mine" : ""}${m.pinned ? " pinned" : ""}${(m.mentions || []).includes(internal.me) ? " mentioned" : ""}`); li.append(el("strong", staffName(m.from)), withMentions(m.text, c.members));
    for (const f of m.files || []) li.append(fileLink(f));
    const foot = el("div", undefined, "chat-foot"), readers = Object.entries(m.readBy || {}).filter(([w]) => w !== m.from);
    foot.append(el("small", timestamp(m.at), "muted"));
    const seen = el("details", undefined, "chat-readers"); seen.append(el("summary", readers.length ? `دیده شد · ${faDigits(readers.length)} از ${faDigits(c.members.length - 1)}` : "هنوز دیده نشده")); const ul = el("ul"); for (const [who, at] of readers) ul.append(el("li", `${staffName(who)} · ${timestamp(at)}`)); const notYet = c.members.filter(x => x !== m.from && !m.readBy?.[x]); if (notYet.length) ul.append(el("li", `ندیده: ${notYet.map(staffName).join("، ")}`, "muted")); seen.append(ul); foot.append(seen);
    foot.append(action(m.pinned ? "برداشتن سنجاق" : "سنجاق", () => { m.pinned = !m.pinned; document.dispatchEvent(new CustomEvent("internal:changed")); }, "text-button"));
    if (m.taskId) foot.append(action("وظیفهٔ ساخته‌شده", () => openTask(m.taskId), "text-button"));
    else if (typeof startTaskFrom === "function") foot.append(action("تبدیل به وظیفه", () => startTaskFrom({ type: "message", chatId: c.id, id: m.id, title: m.text.slice(0, 80), text: m.text, projectId: c.projectId }), "text-button"));
    li.append(foot); list.append(li);
  }
  if (!c.messages.length) list.append(el("li", "اولین پیام را بنویسید.", "muted"));
  record.append(list);
  if (c.kind === "channel" && !isManager()) { record.append(el("p", "در کانال فقط مدیر پیام می‌فرستد.", "data-message")); return record; }
  const form = el("form", undefined, "chat-compose"), text = el("textarea"); text.maxLength = 1000; text.rows = 2; text.placeholder = "پیام… (برای منشن، @ و نام همکار)"; text.setAttribute("aria-label", "متن پیام");
  const men = el("select"); options(men, [{ id: "", name: "منشن…" }, ...c.members.filter(x => x !== internal.me).map(id => ({ id, name: staffName(id) }))]); men.setAttribute("aria-label", "منشن همکار");
  men.addEventListener("change", () => { if (!men.value) return; text.value = `${text.value}${text.value && !/\s$/.test(text.value) ? " " : ""}@${staffName(men.value)} `; men.value = ""; text.focus(); });
  const files = []; const inp = el("input"); inp.type = "file"; inp.accept = "image/*,.pdf,.doc,.docx,.xls,.xlsx"; inp.className = "preop-upload"; const up = el("label", undefined, "text-button preop-upload-label"); up.append(document.createTextNode("فایل یا عکس"), inp); const fl = el("small", "", "muted");
  inp.addEventListener("change", async () => { const f = inp.files[0]; if (!f) return; try { fl.textContent = "در حال بارگذاری…"; const id = await uploadPatientFile(f); files.push({ fileId: id, name: f.name.slice(0, 120), mime: f.type }); fl.textContent = files.map(x => x.name).join("، "); } catch (e) { fl.textContent = e.message; } });
  const bar = el("div", undefined, "chat-tools"); bar.append(men, up, fl);
  form.append(text, bar, submitButton("ارسال"));
  form.addEventListener("submit", e => { e.preventDefault(); guarded(statusId, () => { const body = text.value.trim() || (files.length ? `فایل: ${files.map(x => x.name).join("، ")}` : ""); internalModel.send(c.id, body, ""); const m = c.messages.at(-1); if (files.length) m.files = files.slice(); m.mentions = c.members.filter(id => id !== internal.me && body.includes(`@${staffName(id)}`)); message(statusId, ""); document.dispatchEvent(new CustomEvent("internal:changed")); }); });
  text.addEventListener("keydown", e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) form.requestSubmit(); });
  record.append(form); return record;
};
// نامه
letterForm = function () {
  const form = el("form", undefined, "panel cc-record bt-form letter-form");
  form.append(recordHead("نامهٔ جدید", "گیرنده را واحد به واحد یا نفر به نفر انتخاب کنید؛ گیرنده پاسخ می‌دهد یا پاراف می‌کند."));
  const head = section(form, "گیرندگان");
  const kind = field(head, "نوع", el("select")); options(kind, [{ id: "message", name: "پیام / اطلاع‌رسانی" }, { id: "decision", name: "درخواست تصمیم" }], "message");
  const pri = field(head, "فوریت", el("select")); options(pri, ["عادی", "فوری", "خیلی فوری"], "عادی");
  const due = field(head, "مهلت پاسخ (اختیاری)", dateInput("")); due.dataset.date = "1";
  const unitItems = Object.entries(units).filter(([u]) => unitStaff(u).some(id => id !== internal.me)).map(([u, n]) => [u, `${n} (${faDigits(unitStaff(u).filter(id => id !== internal.me).length)})`]);
  const toUnits = checkGroup(unitItems, [], "واحدهای گیرنده"); field(head, "به واحد", toUnits, true);
  const toPeople = checkGroup(staffItems().filter(([id]) => id !== internal.me), [], "افراد گیرنده"); field(head, "یا به فرد", toPeople, true);
  const cc = checkGroup(staffItems().filter(([id]) => id !== internal.me), [], "رونوشت"); const ccd = el("details", undefined, "cc-auto-details"); ccd.append(el("summary", "رونوشت به…"), cc); head.append(ccd);
  const content = section(form, "متن");
  const subject = field(content, "موضوع", textInput("", 150)), body = field(content, "متن", el("textarea"), true); body.maxLength = 4000; body.rows = 7;
  const labels = checkGroup(letterLabels.map(x => [x, x]), [], "برچسب‌ها"); field(content, "برچسب‌ها", labels, true);
  const files = [], inp = el("input"); inp.type = "file"; inp.className = "preop-upload"; const up = el("label", undefined, "text-button preop-upload-label"); up.append(document.createTextNode("پیوست فایل"), inp); const fl = el("small", "", "muted"); const fb = el("div", undefined, "pd-bar"); fb.append(up, fl); content.append(fb);
  inp.addEventListener("change", async () => { const f = inp.files[0]; if (!f) return; try { fl.textContent = "در حال بارگذاری…"; files.push({ fileId: await uploadPatientFile(f), name: f.name.slice(0, 120), mime: f.type }); fl.textContent = files.map(x => x.name).join("، "); } catch (e) { fl.textContent = e.message; } });
  actionsBar(form, submitButton("ارسال"));
  form.addEventListener("submit", e => { e.preventDefault(); guarded("letters-status", () => {
    const to = [...new Set([...toUnits.values().flatMap(unitStaff), ...toPeople.values(), ...cc.values()])];
    const l = internalModel.sendLetter({ kind: kind.value, subject: subject.value, body: body.value, to, labels: labels.values(), attachment: files.map(f => f.name).join("، ") });
    Object.assign(l, { files, priority: pri.value, dueDate: readDate(due) || "", cc: cc.values(), toUnits: toUnits.values(), number: `${sheetDate(todayISO).slice(0, 7)}/${faDigits(internal.letters.length)}` });
    lettersState.open = null; lettersState.mode = null; renderLetters(); message("letters-status", `نامه ${l.number} فرستاده شد.`); document.dispatchEvent(new CustomEvent("internal:changed")); }); });
  return form;
};
letterRecord = (orig => l => { const rec = orig(l), info = el("div", undefined, "letter-meta");
  for (const [k, v] of [["شماره", l.number], ["فوریت", l.priority], ["مهلت", l.dueDate ? jalaliText(l.dueDate) : ""], ["به واحد", (l.toUnits || []).map(u => units[u]).join("، ")], ["رونوشت", (l.cc || []).map(staffName).join("، ")]]) if (v) info.append(el("span", `${k}: ${v}`, `check-chip${k === "فوریت" && v !== "عادی" ? " urgent" : ""}`));
  for (const f of l.files || []) info.append(fileLink(f));
  rec.querySelector(".cc-record-head")?.after(info); return rec; })(letterRecord);
// صورتجلسه: نوع جلسه و دعوت‌شدگان خودکار؛ غایبان = دعوت‌شده‌هایی که حاضر نیستند.
minutesForm = (orig => m => { const form = orig(m), fields = [...form.querySelectorAll(".bt-field")], f = t => fields.find(x => x.querySelector("span")?.textContent === t);
  const titleIn = f("عنوان")?.querySelector("input"), att = f("حاضران")?.querySelector(".check-grid"), absF = f("غایبان"), abs = absF?.querySelector(".check-grid"); if (!titleIn || !att || !abs) return form;
  absF.hidden = true; let invited = m ? [...new Set([...(m.attendees || []), ...(m.absent || [])])] : [internal.me];
  const sync = () => { const here = new Set(att.values()); for (const i of abs.querySelectorAll("input")) i.checked = invited.includes(i.value) && !here.has(i.value); };
  const type = el("select"); options(type, [{ id: "", name: "انتخاب نوع جلسه" }, { id: "weekly", name: "جلسهٔ هفتگی کل کلینیک" }, ...Object.entries(units).filter(([u]) => unitStaff(u).length).map(([u, n]) => ({ id: `unit:${u}`, name: `جلسهٔ دپارتمان ${n}` })), { id: "finance", name: "جلسهٔ مالی ماهانه" }, { id: "other", name: "سایر" }], m?.meetingType || "");
  type.addEventListener("change", () => { const v = type.value; if (!v) return; invited = v === "weekly" ? staff.filter(s => s.unit !== "services").map(s => s.id) : v.startsWith("unit:") ? [...new Set(["manager", ...unitStaff(v.slice(5))])] : v === "finance" ? [...new Set(["manager", "owner", ...unitStaff("finance")])] : [internal.me];
    for (const i of att.querySelectorAll("input")) i.checked = invited.includes(i.value); if (!titleIn.value.trim()) titleIn.value = `${type.selectedOptions[0].textContent} · ${sheetDate(todayISO)}`; form.dataset.meetingType = v; sync(); });
  att.addEventListener("change", sync); const lab = el("label", undefined, "bt-field"); lab.append(el("span", "نوع جلسه"), type); f("عنوان").before(lab); form.dataset.meetingType = m?.meetingType || ""; sync();
  minutesMeetingType = m?.meetingType || ""; type.addEventListener("change", () => { minutesMeetingType = type.value; });
  return form; })(minutesForm);
let minutesMeetingType = "";
minutesModel.save = (orig => data => { const m = orig(data); if (minutesMeetingType) m.meetingType = minutesMeetingType; return m; })(minutesModel.save);
