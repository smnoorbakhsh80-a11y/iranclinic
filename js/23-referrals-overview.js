"use strict";
// ارجاع به پشتیبانی و زیبایی، کارت‌های نمای کلی در دمو، صف لیدهای تقسیم‌شده و مخزن آمپول.

// Referrals into one unit, gathered from every unit that sends them.
const referralState = { support: { preset: "all", from: "", to: "", origin: "all", status: "open" }, beauty: { preset: "all", from: "", to: "", origin: "all", status: "open" } };
function renderReferrals(to) {
  const root = byId(`referrals-${to}`); if (!root) return; root.replaceChildren();
  const st = referralState[to], all = demo.state.referrals.filter(r => r.to === to);
  const head = el("div", undefined, "referral-head"); head.append(el("h3", `ارجاعی‌ها به ${demo.referralTargets[to]}`), el("span", `${all.filter(r => r.status === "open").length.toLocaleString("fa-IR")} باز`, "tag cc-tag-due")); root.append(head);
  const bar = el("div", undefined, "list-filters");
  const dl = dateRangeControl(st, () => renderReferrals(to), "تاریخ ارجاع");
  const fl = el("label", "مبدأ"), from = el("select"); options(from, [{ id: "all", name: "همهٔ بخش‌ها" }, ...["کال‌سنتر", "پشتیبانی", ...new Set(all.map(r => r.from.split(" · ")[0]))].filter((v, i, a) => a.indexOf(v) === i).map(n => ({ id: n, name: n }))], st.origin); fl.append(from); from.addEventListener("change", () => { st.origin = from.value; renderReferrals(to); });
  const sl = el("label", "وضعیت"), status = el("select"); options(status, [{ id: "open", name: "باز" }, { id: "done", name: "رسیدگی‌شده" }, { id: "all", name: "همه" }], st.status); sl.append(status); status.addEventListener("change", () => { st.status = status.value; renderReferrals(to); });
  bar.append(dl, fl, sl); root.append(bar);
  const shown = all.filter(r => inRange(tehranDay(r.at), st) && (st.origin === "all" || r.from.startsWith(st.origin)) && (st.status === "all" || r.status === st.status));
  const table = el("table", undefined, "bt-table"), tr0 = el("tr"), body = el("tbody");
  for (const h of ["نام", "مبدأ", "تاریخ ارجاع", "توضیح", "وضعیت"]) { const th = el("th", h); th.scope = "col"; tr0.append(th); }
  const thead = el("thead"); thead.append(tr0); table.append(thead, body);
  for (const r of shown) {
    const tr = el("tr"), statusCell = el("td");
    if (r.status === "open") {
      const form = el("form", undefined, "referral-close"), input = el("input"); input.placeholder = "نتیجهٔ رسیدگی"; input.maxLength = 300; input.required = true; input.setAttribute("aria-label", `نتیجهٔ رسیدگی ${person(r.personId)}`);
      const button = el("button", "ثبت رسیدگی", "refresh-button"); button.type = "submit"; form.append(input, button);
      form.addEventListener("submit", event => { event.preventDefault(); try { demo.closeReferral(r.id, input.value); renderReferrals(to); } catch (e) { message(`referrals-${to}-status`, e.message, true); } });
      statusCell.append(form);
    } else statusCell.append(el("span", `رسیدگی شد · ${r.result}`, "tag success"));
    tr.append(el("td", person(r.personId)), el("td", r.from), el("td", timestamp(r.at)), el("td", r.note || "—"), statusCell); body.append(tr);
  }
  if (!shown.length) { const tr = el("tr"), td = el("td", "ارجاعی با این فیلترها نیست.", "bt-empty"); td.colSpan = 5; tr.append(td); body.append(tr); }
  const wrap = el("div", undefined, "list-table"); wrap.append(table); root.append(wrap, el("p", "", "data-message"));
  root.lastChild.id = `referrals-${to}-status`;
}
document.addEventListener("clinic:demo-overview", () => {
  if(demo.state.importedAban){renderOverviewCards(demo.state.sourceOverview,demo.state.leads.length,"شیت اتاق قوتی؛ نوبت آمپول از CRM");return;}
  const month = sheetDate(todayISO).slice(0, 7), next = (() => { const [y, m] = month.split("/").map(Number); return m === 12 ? `${y + 1}/01` : `${y}/${String(m + 1).padStart(2, "0")}`; })();
  const kind = type => /اسلیو|بای/.test(type) ? "obesity" : /فتق|کیسه صفرا/.test(type) ? "therapeutic" : "other";
  const done = { obesity: 0, therapeutic: 0, other: 0 }, booked = { current: 0, next: 0 };
  for (const s of demo.state.surgeries) {
    if (s.status === "completed" && sheetDate(s.actualDate).startsWith(month)) done[kind(s.type)]++;
    if (s.status === "planned" && kind(s.type) === "obesity") { if (sheetDate(s.date).startsWith(month)) booked.current++; else if (sheetDate(s.date).startsWith(next)) booked.next++; }
  }
  const ampoule = demo.state.appointments.filter(a => a.service === "ampoule" && a.status !== "cancelled" && sheetDate(a.date).startsWith(month)).length;
  const leads = demo.state.leads.filter(l => sheetDate(l.receivedDate || l.history[0].at).startsWith(month)).length;
  const names = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
  renderOverviewCards({ period: `${names[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`, nextPeriod: names[Number(next.slice(5)) - 1], done, bookedObesity: booked, ampouleClinicVisits: ampoule, targets: { available: true } }, leads, demo.state.importedAban?"وضعیت آزمون محلی؛ گزارش عملکرد منابع نیست":"دادهٔ ساختگی دمو");
});
const leadQueueFilters={owner:"all",show:"new",q:""};
// «لیدهای تقسیم‌شده»: همهٔ لیدهای هر خدمت (نه فقط بدون نتیجه‌ها) در قالب استاندارد فهرست؛ با ثبت نتیجه از فهرست و از کال‌سنتر حذف نمی‌شوند.
function renderLeadQueues(){
  function queue(root,leads,amp){
    root.replaceChildren();
    const mine = typeof leadsMyOwner === "function" ? leadsMyOwner() : "all";
    if (mine !== "all") leads = leads.filter(l => l.owner === mine || (amp && !l.owner));
    const controls=el("div",undefined,"panel list-filters"),show=el("select"),sl=el("label","نمایش"),search=el("input"),ql=el("label","جست‌وجو");search.value=leadQueueFilters.q;search.maxLength=40;
    options(show,[{id:"all",name:`همهٔ لیدها (${faDigits(leads.length)})`},{id:"new",name:`بدون نتیجه (${faDigits(leads.filter(l=>ccState(l).q.new).length)})`},{id:"done",name:`دارای نتیجه (${faDigits(leads.filter(l=>!ccState(l).q.new).length)})`}],leadQueueFilters.show);sl.append(show);
    show.addEventListener("change",()=>{leadQueueFilters.show=show.value;renderLeadQueues();});search.placeholder="نام یا شماره";search.setAttribute("aria-label","جست‌وجوی لید");search.addEventListener("change",()=>{leadQueueFilters.q=search.value;renderLeadQueues();});ql.append(search);controls.append(sl);
    if(!amp && mine === "all"){const label=el("label","کال‌سنتر"),select=el("select");select.id="lead-queue-owner";options(select,[{id:"all",name:"همهٔ کارشناسان"},...demo.owners],leadQueueFilters.owner);select.addEventListener("change",()=>{leadQueueFilters.owner=select.value;renderLeadQueues();});label.append(select);controls.append(label);leads=leads.filter(l=>leadQueueFilters.owner==="all"||l.owner===leadQueueFilters.owner);}
    controls.append(ql);root.append(controls);
    const t=normalizeDigits(leadQueueFilters.q).trim();
    leads=leads.filter(l=>(leadQueueFilters.show==="all"||(leadQueueFilters.show==="new")===ccState(l).q.new)&&(!t||String(demo.people.find(p=>p.id===l.personId)?.name||"").includes(t)||normalizeDigits(String(demo.people.find(p=>p.id===l.personId)?.phone||"")).includes(t)));
    const wrap=el("div",undefined,"panel list-table"),table=el("table",undefined,"bt-table"),thead=el("thead"),tr=el("tr"),body=el("tbody");
    for(const title of ["تاریخ لید","نام","شماره تماس","منبع","خدمت درخواستی","توضیحات ستایش / فاطمه","BMI",amp?"مسئول":"کال‌سنتر مسئول","وضعیت","عملیات"]){const th=el("th",title);th.scope="col";tr.append(th);}thead.append(tr);table.append(thead,body);wrap.append(table);root.append(wrap);
    const open=l=>{try{openOperatorLead(l,amp?"ampoulepool":"surgeryleads");}catch(e){message(amp?"cc-pool-status":"cc-surgery-status",e.message,true);}};
    for(const l of leads){const row=el("tr"),p=demo.people.find(p=>p.id===l.personId);row.dataset.leadId=l.id;row.dataset.personId=l.personId;
      const ownerName=l.owner==="مسئول آمپول"?"عبداللهی":l.owner,s=ccState(l);
      const cells=[jalaliText(l.receivedDate || tehranDay(l.history[0].at)),null,p.phone,l.source,demo.services[l.requestedService || l.service],l.intakeNote || "—",l.bmi==null?"—":faDigits(l.bmi),amp?(l.ownerChangeReason?`${ownerName} · مورد خاص`:`${ownerName} · خودکار`) : l.owner];
      cells.forEach((v,i)=>{const td=el("td");if(i===1)td.append(action(p.name,()=>open(l),"row-open"));else td.textContent=String(v);row.append(td);});
      const st=el("td");st.append(ccStatusTag(s));row.append(st);
      const cell=el("td");cell.append(action("باز کردن پرونده",()=>open(l),"text-button"));
      // Special case only: move an ampoule lead away from Abdollahi, with the reason kept in its history.
      if(amp){const change=el("details",undefined,"owner-change"),form=el("form"),who=el("select"),why=el("input"),save=el("button","ثبت تغییر","refresh-button");
        change.append(el("summary","تغییر مسئول"));options(who,[{id:"مسئول آمپول",name:"عبداللهی"},...demo.owners.map(o=>({id:o,name:o}))],l.owner);why.placeholder="علت (اجباری)";why.maxLength=200;why.required=true;save.type="submit";
        form.append(who,why,save);form.addEventListener("submit",event=>{event.preventDefault();try{demo.reassignLead(l.id,who.value,why.value);renderAll();message("cc-pool-status","مسئول تغییر کرد و علت در سابقهٔ لید ثبت شد.");}catch(e){message("cc-pool-status",e.message,true);}});change.append(form);cell.append(change);}
      row.append(cell);row.addEventListener("click",e=>{if(e.target===row||e.target.tagName==="TD")open(l);});body.append(row);
    }
    if(!leads.length){const row=el("tr"),cell=el("td","لیدی با این فیلتر نیست.","bt-empty");cell.colSpan=10;row.append(cell);body.append(row);}
  }
  queue(byId("cc-surgery-queue"),demo.state.leads.filter(l=>l.service==="surgery" && !l.source.startsWith("تماس مستقیم")),false);
  queue(byId("cc-ampoule-queue"),demo.state.leads.filter(l=>l.service==="ampoule"),true);
  const duplicates=byId("cc-duplicate-queue");duplicates.replaceChildren();
  for(const entry of demo.state.intakes.filter(i=>i.status==="duplicate")){const l=demo.state.leads.find(l=>l.id===entry.leadId),card=el("div",undefined,"demo-record");card.append(el("p",`${person(entry.personId)} · ${entry.source} · تکراری احتمالی؛ مسئول قبلی: ${l.owner || "مخزن آمپول"}`));for(const [label,decision] of [["همان مراجع است","same"],["فرد جدا با شمارهٔ مشترک است","distinct"]])card.append(action(label,()=>{try{demo.resolveDuplicate(entry.id,decision);renderAll();}catch(e){message("cc-surgery-status",e.message,true);}},"text-button"));duplicates.append(card);}
}
