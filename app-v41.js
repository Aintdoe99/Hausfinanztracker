const defaultState={
  overallBudget:680000,
  colors:{
    "Eigenkapital":"green",
    "KfW":"purple",
    "Banktranche 1":"yellow",
    "Banktranche 2":"blue"
  },
  financeBudgets:{
    "Eigenkapital":0,
    "KfW":0,
    "Banktranche 1":0,
    "Banktranche 2":0
  },
  financeSources:["Eigenkapital","KfW","Banktranche 1","Banktranche 2"],
  financeIcons:{...financeIconTypes},
  categoryColors:{
    "Grundstück & Nebenkosten":"teal",
    "Planung & Genehmigungen":"purple",
    "Vermessung":"green",
    "Baugrund & Gutachten":"purple",
    "Erdarbeiten":"yellow",
    "Bodenplatte":"blue",
    "Rohbau / Holzbau":"rose",
    "Dach":"red",
    "Fenster & Türen":"blue",
    "Fassade":"yellow",
    "Elektro / KNX":"teal",
    "Heizung":"red",
    "Lüftung":"teal",
    "Sanitär":"blue",
    "PV & Speicher":"yellow",
    "Innenausbau":"rose",
    "Böden":"teal",
    "Malerarbeiten":"purple",
    "Küche":"rose",
    "Bäder":"blue",
    "Carport":"blue",
    "Außenanlagen":"green",
    "Baunebenkosten":"teal",
    "Versicherungen":"purple",
    "Sonstiges":"teal"
  },
  categories:[...categories],
  categoryIcons:{...categoryIconTypes},
  budgets:{
    "Elektro / KNX":50000,"PV & Speicher":25000,"Rohbau / Holzbau":120000,
    "Heizung":40000,"Carport":30000,"Sonstiges":15000
  },
  companies:[],
  expenses:[
    {id:crypto.randomUUID(),category:"Vermessung",title:"Lage- und Höhenplan",company:"Vermessungsbüro Scholz",amount:1207.85,financing:"Eigenkapital",ordered:"2026-03-12",received:"2026-03-20",due:"2026-03-24",paid:"2026-03-24",note:"Rechnung Nr. 2026-045",docs:[]},
    {id:crypto.randomUUID(),category:"Baugrund & Gutachten",title:"Baugrundgutachten",company:"GeoPlan GmbH",amount:1380,financing:"KfW",ordered:"2026-07-02",received:"2026-07-05",due:"2026-08-15",paid:"",note:"",docs:[]},
    {id:crypto.randomUUID(),category:"Erdarbeiten",title:"Erdarbeiten",company:"Bauunternehmen Müller",amount:8750,financing:"Banktranche 1",ordered:"2026-07-10",received:"2026-07-12",due:"2026-07-28",paid:"",note:"",docs:[]},
    {id:crypto.randomUUID(),category:"Fenster & Türen",title:"Fenster",company:"Fensterwelt GmbH",amount:23450,financing:"Banktranche 2",ordered:"2026-07-01",received:"",due:"",paid:"",note:"",docs:[]},
    {id:crypto.randomUUID(),category:"Elektro / KNX",title:"Planung KNX",company:"KNX Planungsbüro",amount:4500,financing:"Eigenkapital",ordered:"2026-07-09",received:"",due:"",paid:"",note:"Angebot liegt vor",docs:[]}
  ]
};

let state=loadState();
let currentFilter="Alle";
let currentFinancing=null;
let editingId=null;
let editingBudgetKey=null;
let draftDocs=[];
let draftExpenseColor=null;
let editingCompanyId=null;
let companyReturnToExpense=false;
let editingCategoryName=null;
let editingFinanceSource=null;
let searchQuery="";
let budgetSearchQuery="";


function normalizeCompanyName(value=""){
  return String(value).trim().replace(/\s+/g," ");
}

function ensureCompaniesFromExpenses(targetState){
  targetState.companies=Array.isArray(targetState.companies)?targetState.companies:[];
  const byKey=new Map(
    targetState.companies.map(company=>[
      `${company.category}::${normalizeCompanyName(company.name).toLowerCase()}`,
      company
    ])
  );

  (targetState.expenses||[]).forEach(expense=>{
    const name=normalizeCompanyName(expense.company);
    if(!name)return;
    const category=expense.category||sortedCategories()[0];
    const key=`${category}::${name.toLowerCase()}`;
    let company=byKey.get(key);
    if(!company){
      company={id:crypto.randomUUID(),name,category,contactPerson:"",phone:"",email:""};
      targetState.companies.push(company);
      byKey.set(key,company);
    }
    expense.companyId=expense.companyId||company.id;
    expense.company=company.name;
  });

  return targetState;
}

function companyById(id){
  return state.companies.find(company=>company.id===id)||null;
}

function companiesForCategory(category){
  return state.companies
    .filter(company=>company.category===category)
    .sort((a,b)=>a.name.localeCompare(b.name,"de"));
}

function loadState(){
  try{
    const raw=localStorage.getItem("hausbauCockpitState");
    const parsed=raw?JSON.parse(raw):structuredClone(defaultState);
    parsed.colors={...defaultState.colors,...(parsed.colors||{})};
    parsed.financeBudgets={...defaultState.financeBudgets,...(parsed.financeBudgets||{})};
    parsed.financeSources=Array.isArray(parsed.financeSources)&&parsed.financeSources.length?parsed.financeSources:[...defaultState.financeSources];
    parsed.financeIcons={...defaultState.financeIcons,...(parsed.financeIcons||{})};
    parsed.categoryColors={...defaultState.categoryColors,...(parsed.categoryColors||{})};
    parsed.categories=Array.isArray(parsed.categories)&&parsed.categories.length?parsed.categories:[...defaultState.categories];
    parsed.categoryIcons={...defaultState.categoryIcons,...(parsed.categoryIcons||{})};
    parsed.companies=Array.isArray(parsed.companies)?parsed.companies:[];
    parsed.companies=parsed.companies.map(company=>({
      ...company,
      contactPerson:company.contactPerson||company.contact||"",
      phone:company.phone||"",
      email:company.email||""
    }));
    return migratePayments(ensureCompaniesFromExpenses(parsed));
  }catch{return migratePayments(ensureCompaniesFromExpenses(structuredClone(defaultState)));}
}
function saveState(){localStorage.setItem("hausbauCockpitState",JSON.stringify(state));}
function money(v){return new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR"}).format(Number(v||0));}
function dateDE(v){return v?new Date(v+"T00:00:00").toLocaleDateString("de-DE"):"";}
// Zahlungen: Jede Ausgabe ist ein Auftrag mit einer Liste einzelner Zahlungen.
// Jede Zahlung hat Betrag, Datum, Bezeichnung und eine eigene Finanzierungsquelle.
function paymentsOf(e){return Array.isArray(e?.payments)?e.payments:[];}
function paidAmountOf(e){
  if(!e)return 0;
  return paymentsOf(e).reduce((sum,p)=>sum+Math.max(0,Number(p.amount||0)),0);
}
function lastPaymentDate(e){
  const dates=paymentsOf(e).map(p=>p.date).filter(Boolean).sort();
  return dates[dates.length-1]||"";
}
function todayISO(){return new Date().toLocaleDateString("sv-SE");}
// Alte Daten übernehmen: „Davon bezahlt“ bzw. ein Bezahlt-Datum wird zu einer ersten Zahlung.
function migratePayments(targetState){
  (targetState.expenses||[]).forEach(e=>{
    if(!Array.isArray(e.payments)){
      let amount=0;
      if(e.paidAmount!==undefined&&e.paidAmount!==null&&e.paidAmount!=="")amount=Math.max(0,Number(e.paidAmount||0));
      else if(e.paid)amount=Math.max(0,Number(e.amount||0));
      e.payments=amount>0?[{id:crypto.randomUUID(),label:"1. Zahlung",amount,date:e.paid||"",financing:e.financing}]:[];
    }
    delete e.paidAmount;
    delete e.paid;
  });
  return targetState;
}
function paymentSourceInUse(source){
  return state.expenses.some(e=>e.financing===source||paymentsOf(e).some(p=>p.financing===source));
}
function isPaidExpense(e){
  return Boolean(e && Number(e.amount||0)>0 && paidAmountOf(e)>=Number(e.amount||0));
}
function statusOf(e){
  const paid=paidAmountOf(e);
  if(isPaidExpense(e))return"Bezahlt";
  if(paid>0)return"Teilbezahlt";
  if(e.received)return"Rechnung offen";
  if(e.ordered)return"Beauftragt";
  return"Geplant";
}
function escapeHtml(s=""){return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#039;"}[m]));}
function toast(msg){const el=document.getElementById("toast");el.textContent=msg;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),1800);}
function metaFor(fin,override=null,category=null){
  const key=override || (category ? state.categoryColors?.[category] : null) || state.colors[fin] || "blue";
  return palette[key]||palette.blue;
}




function activeCategories(){
  return state.categories||categories;
}

// Für alle Anzeigen und Auswahlmenüs: alphabetisch sortiert
function sortedCategories(){
  return [...activeCategories()].sort((a,b)=>a.localeCompare(b,"de"));
}

function refreshCategorySelects(){
  const values=sortedCategories();
  const fill=(select,current="")=>{
    if(!select)return;
    select.innerHTML=values.map(category=>`<option>${escapeHtml(category)}</option>`).join("");
    if(current&&values.includes(current))select.value=current;
  };
  fill(fCategory,fCategory.value);
  fill(cCategory,cCategory.value);
  fill(bCategory,bCategory.value);
}

function refreshFinanceSelects(){
  if(!fFinancing)return;
  const values=state.financeSources;
  const current=fFinancing.value;
  fFinancing.innerHTML=values.map(source=>`<option>${escapeHtml(source)}</option>`).join("");
  if(current&&values.includes(current))fFinancing.value=current;
}

function syncCategoryRename(oldName,newName){
  if(oldName===newName)return;
  state.expenses.forEach(expense=>{if(expense.category===oldName)expense.category=newName;});
  state.companies.forEach(company=>{if(company.category===oldName)company.category=newName;});

  if(Object.prototype.hasOwnProperty.call(state.budgets,oldName)){
    const oldBudget=state.budgets[oldName];
    delete state.budgets[oldName];
    state.budgets[newName]=oldBudget;
  }
  if(Object.prototype.hasOwnProperty.call(state.categoryColors,oldName)){
    state.categoryColors[newName]=state.categoryColors[oldName];
    delete state.categoryColors[oldName];
  }
  if(Object.prototype.hasOwnProperty.call(state.categoryIcons,oldName)){
    state.categoryIcons[newName]=state.categoryIcons[oldName];
    delete state.categoryIcons[oldName];
  }
}

function syncFinanceRename(oldName,newName){
  if(oldName===newName)return;
  const index=state.financeSources.indexOf(oldName);
  if(index>=0)state.financeSources[index]=newName;

  state.expenses.forEach(expense=>{
    if(expense.financing===oldName)expense.financing=newName;
    paymentsOf(expense).forEach(payment=>{if(payment.financing===oldName)payment.financing=newName;});
  });

  if(Object.prototype.hasOwnProperty.call(state.colors,oldName)){
    state.colors[newName]=state.colors[oldName];
    delete state.colors[oldName];
  }
  if(Object.prototype.hasOwnProperty.call(state.financeBudgets,oldName)){
    delete state.financeBudgets[oldName];
  }
  if(Object.prototype.hasOwnProperty.call(state.financeIcons,oldName)){
    state.financeIcons[newName]=state.financeIcons[oldName];
    delete state.financeIcons[oldName];
  }
}

function renderCategoryList(){
  const values=sortedCategories();
  categoryCount.textContent=values.length;
  categoryList.innerHTML=values.map(category=>{
    const meta=categoryMeta(category);
    return `<button type="button" class="company-list-item" data-category-name="${encodeURIComponent(category)}" style="--accent:${meta.accent};--soft:${meta.soft}">
      <span class="company-list-icon">${categoryIconSvg(category)}</span>
      <span class="company-list-copy">
        <strong>${escapeHtml(category)}</strong>
        <small>${money(state.budgets[category]||0)} Budget · ${state.companies.filter(company=>company.category===category).length} Firmen</small>
      </span>
      <span class="company-list-chevron" data-lucide="chevron-right"></span>
    </button>`;
  }).join("")||`<div class="empty">Noch keine Gewerke gespeichert</div>`;

  categoryList.querySelectorAll("[data-category-name]").forEach(button=>{
    button.addEventListener("click",()=>editCategory(decodeURIComponent(button.dataset.categoryName)));
  });
  if(window.lucide)lucide.createIcons();
}

function updateCategoryPreview(){
  const colorKey=gColor?.value||"teal";
  const meta=palette[colorKey]||palette.teal;
  gIconPreview.style.setProperty("--accent",meta.accent);
  gIconPreview.style.setProperty("--soft",meta.soft);
  gIconPreview.innerHTML=categoryIconSvg(gName.value||editingCategoryName||"",gIcon.value||"tool");
}

function clearCategoryForm(){
  editingCategoryName=null;
  categoryModalTitle.textContent="Neues Gewerk";
  gName.value="";
  gIcon.value="tool";
  gColor.value="teal";
  updateCategoryPreview();
  deleteCategory.style.display="none";
}

function scrollSheetToTop(modal){
  const sheet=modal?.querySelector(".sheet");
  if(!sheet)return;
  try{sheet.scrollTo({top:0,behavior:"smooth"});}
  catch{sheet.scrollTop=0;}
}

function editCategory(name){
  editingCategoryName=name;
  categoryModalTitle.textContent="Gewerk bearbeiten";
  gName.value=name;
  gIcon.value=state.categoryIcons[name]||categoryIconTypes[name]||"tool";
  gColor.value=state.categoryColors[name]||"teal";
  updateCategoryPreview();
  deleteCategory.style.display="inline-flex";
  scrollSheetToTop(categoryModal);
}

function openCategoryManager(){
  clearCategoryForm();
  renderCategoryList();
  categoryModal.classList.add("open");
  requestAnimationFrame(renderCategoryList);
}

function closeCategoryManager(){
  categoryModal.classList.remove("open");
}

function saveCategoryItem(){
  const name=normalizeCompanyName(gName.value);
  if(!name){toast("Bitte eine Bezeichnung eingeben");return;}

  const duplicate=activeCategories().some(category=>
    category!==editingCategoryName&&category.toLowerCase()===name.toLowerCase()
  );
  if(duplicate){toast("Dieses Gewerk gibt es bereits");return;}

  if(editingCategoryName){
    const index=state.categories.indexOf(editingCategoryName);
    if(index>=0)state.categories[index]=name;
    syncCategoryRename(editingCategoryName,name);
  }else{
    state.categories.push(name);
  }

  state.categoryIcons[name]=gIcon.value;
  state.categoryColors[name]=gColor.value;

  // Alte individuelle Ausgabenfarben dieses Gewerks entfernen,
  // damit künftig immer die zentrale Gewerksfarbe gilt.
  state.expenses.forEach(expense=>{
    if(expense.category===name) expense.color=null;
  });

  editingCategoryName=name;
  saveState();

  refreshCategorySelects();
  render();
  renderCategoryList();
  editCategory(name);
  updateCategoryPreview();
  toast("Gewerk gespeichert");
}

function deleteCategoryItem(){
  if(!editingCategoryName)return;
  const usedByExpense=state.expenses.some(expense=>expense.category===editingCategoryName);
  const usedByCompany=state.companies.some(company=>company.category===editingCategoryName);
  const hasBudget=Object.prototype.hasOwnProperty.call(state.budgets,editingCategoryName);

  if(usedByExpense||usedByCompany||hasBudget){
    toast("Gewerk ist noch in Ausgaben, Firmen oder Budget verwendet");
    return;
  }
  if(!confirm(`Gewerk "${editingCategoryName}" wirklich löschen?`))return;

  state.categories=state.categories.filter(category=>category!==editingCategoryName);
  delete state.categoryColors[editingCategoryName];
  delete state.categoryIcons[editingCategoryName];

  saveState();
  clearCategoryForm();
  refreshCategorySelects();
  renderCategoryList();
  render();
  toast("Gewerk gelöscht");
}

function navTo(id){
  document.querySelectorAll(".screen").forEach(s=>s.classList.toggle("active",s.id===id));
  document.querySelectorAll(".nav-btn").forEach(b=>b.classList.toggle("active",b.dataset.nav===id));
  const t={overview:["Hausbau","Übersicht"],expenses:["Ausgaben","Alle Vorgänge"],budget:["Budget","Gewerke"],documents:["Dokumente","PDF-Ablage"],more:["Mehr","Einstellungen & Export"]};
  document.getElementById("pageTitle").textContent=t[id][0];
  pageSub.textContent=t[id][1];
  pageSub.hidden=false;
  updateExpensesHeader();
}

// Im Ausgaben-Reiter zeigt der Kopf nur an, was die Chips nicht schon zeigen.
function updateExpensesHeader(){
  if(!titleRow)return;
  const onExpenses=document.getElementById("expenses").classList.contains("active");
  const filtered=onExpenses&&(currentFilter!=="Alle"||Boolean(currentFinancing));

  clearFilterBtn.hidden=!filtered;
  titleRow.classList.toggle("clearable",filtered);

  if(!onExpenses)return;
  // Der Status steht schon im schwarzen Chip. Nur die Finanzierungsquelle
  // ist sonst nirgends sichtbar und wird deshalb hier genannt.
  if(currentFinancing){
    pageSub.textContent="Finanzierung: "+currentFinancing;
    pageSub.hidden=false;
  }else{
    pageSub.textContent="";
    pageSub.hidden=true;
  }
}

function showAllExpenses(){
  currentFilter="Alle";
  currentFinancing=null;
  document.querySelectorAll(".chip").forEach(c=>c.classList.remove("active"));
  renderExpenseList();
}
function openFinanceBudgetEditor(source){
  editingFinanceSource=source;
  const used=totalsByFinance()[source]||0;
  const budget=Number(state.financeBudgets[source]||0);
  const available=budget-used;
  const meta=metaFor(source);

  financeBudgetModalTitle.textContent=source;
  financeBudgetSourceName.textContent=source;
  financeBudgetSourceIcon.innerHTML=financeIconSvg(source);
  financeBudgetSourceCard.style.setProperty("--accent",meta.accent);
  financeBudgetSourceCard.style.setProperty("--soft",meta.soft);
  financeBudgetName.value=source;
  financeBudgetIcon.value=state.financeIcons[source]||financeIconTypes[source]||"banknote";
  financeBudgetAmount.value=budget||"";
  financeBudgetUsed.textContent=money(used);
  financeBudgetAvailable.textContent=money(available);
  financeBudgetAvailable.classList.toggle("negative",available<0);
  const inUse=paymentSourceInUse(source);
  const onlyOne=state.financeSources.length<=1;
  deleteFinanceSource.disabled=inUse||onlyOne;
  deleteFinanceSourceHint.textContent=inUse?"Wird noch in Ausgaben oder Zahlungen verwendet und kann deshalb nicht entfernt werden.":onlyOne?"Mindestens eine Finanzierungsquelle muss bleiben.":"";
  deleteFinanceSourceHint.hidden=!(inUse||onlyOne);
  financeBudgetModal.classList.add("open");
}

function closeFinanceBudgetEditor(){
  financeBudgetModal.classList.remove("open");
  editingFinanceSource=null;
}

function refreshFinanceBudgetPreview(){
  if(!editingFinanceSource)return;
  const used=totalsByFinance()[editingFinanceSource]||0;
  const budget=Number(financeBudgetAmount.value||0);
  const available=budget-used;
  financeBudgetUsed.textContent=money(used);
  financeBudgetAvailable.textContent=money(available);
  financeBudgetAvailable.classList.toggle("negative",available<0);
}

function saveFinanceBudgetItem(){
  if(!editingFinanceSource)return;
  const newName=normalizeCompanyName(financeBudgetName.value)||editingFinanceSource;
  const amount=Number(financeBudgetAmount.value||0);
  if(!newName){toast("Bitte eine Bezeichnung eingeben");return;}
  if(!Number.isFinite(amount)||amount<0){
    toast("Bitte einen gültigen Gesamtbetrag eingeben");
    return;
  }
  const duplicate=state.financeSources.some(source=>
    source!==editingFinanceSource&&source.toLowerCase()===newName.toLowerCase()
  );
  if(duplicate){toast("Diese Bezeichnung gibt es bereits");return;}

  if(newName!==editingFinanceSource)syncFinanceRename(editingFinanceSource,newName);
  state.financeBudgets[newName]=amount;
  state.financeIcons[newName]=financeBudgetIcon.value;

  saveState();
  closeFinanceBudgetEditor();
  refreshFinanceSelects();
  render();
  toast("Finanzierung gespeichert");
}

function deleteFinanceSourceItem(){
  const source=editingFinanceSource;
  if(!source)return;
  if(paymentSourceInUse(source)){toast("Quelle wird noch verwendet");return;}
  if(state.financeSources.length<=1){toast("Mindestens eine Quelle muss bleiben");return;}
  if(!confirm(`Finanzierungsquelle "${source}" wirklich entfernen?`))return;
  state.financeSources=state.financeSources.filter(s=>s!==source);
  delete state.financeBudgets[source];
  delete state.colors[source];
  delete state.financeIcons[source];
  saveState();
  closeFinanceBudgetEditor();
  refreshFinanceSelects();
  render();
  toast("Finanzierungsquelle entfernt");
}

function totalsByFinance(){
  const out={};
  state.financeSources.forEach(source=>out[source]=0);
  state.expenses.forEach(e=>paymentsOf(e).forEach(p=>{
    const source=p.financing||e.financing;
    out[source]=(out[source]||0)+Math.max(0,Number(p.amount||0));
  }));
  return out;
}
function showExpenses(filter="Alle",financing=null){
  currentFilter=filter;currentFinancing=financing;
  searchQuery="";
  if(typeof expenseSearch!=="undefined"&&expenseSearch)expenseSearch.value="";
  document.querySelectorAll(".chip").forEach(c=>c.classList.toggle("active",c.dataset.filter===filter));
  navTo("expenses");renderExpenseList();
}
function percentDE(v){
  return new Intl.NumberFormat("de-DE",{maximumFractionDigits:v<10?1:0}).format(v)+" %";
}
function render(){
  saveState();
  const total=state.expenses.reduce((s,e)=>s+paidAmountOf(e),0);
  const pct=state.overallBudget?Math.min(100,total/state.overallBudget*100):0;
  totalSpent.textContent=money(total);overallBudgetText.textContent=moneyShort(state.overallBudget);
  remainingText.textContent=moneyShort(Math.round(Math.max(0,state.overallBudget-total)));
  overallPctSmall.textContent=percentDE(pct);overallBar.style.width=pct+"%";

  const by=totalsByFinance();
  financeGrid.innerHTML=financeOverviewHtml(by);
  financeGrid.querySelectorAll("[data-financing]").forEach(c=>c.onclick=()=>openFinanceBudgetEditor(c.dataset.financing));

  const open=state.expenses
    .filter(e=>e.received && !isPaidExpense(e))
    .reduce((s,e)=>s+Math.max(0,Number(e.amount||0)-paidAmountOf(e)),0);
  openAmount.textContent=money(open);
  const openOrders=state.expenses
    .filter(e=>(e.ordered||e.received||paidAmountOf(e)>0) && !isPaidExpense(e))
    .reduce((s,e)=>s+Math.max(0,Number(e.amount||0)-paidAmountOf(e)),0);
  openOrdersText.textContent=openOrders>0?`Aus Aufträgen noch offen: ${money(openOrders)}`:"noch nicht bezahlt";

  const recent=state.expenses
    .flatMap(e=>paymentsOf(e).map(p=>({e,p})))
    .sort((a,b)=>(b.p.date||"").localeCompare(a.p.date||""))
    .slice(0,4);
  recentExpenses.innerHTML=recent.length?recent.map(paymentSummaryRow).join(""):`<div class="empty">Noch keine Zahlungen</div>`;

  renderExpenseList();renderBudgets();renderDocuments();renderColorSettings();renderCompanyList();renderCategoryList();if(window.lucide)lucide.createIcons();
}
// Ganze Beträge ohne „,00“, damit die Finanzierungszeilen auf schmale Displays passen.
function moneyShort(v){
  const n=Number(v||0);
  const whole=Math.abs(n-Math.round(n))<0.005;
  return new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR",minimumFractionDigits:whole?0:2,maximumFractionDigits:whole?0:2}).format(n);
}
function financeOverviewHtml(by){
  const sources=state.financeSources;
  const budgetOf=k=>Math.max(0,Number(state.financeBudgets[k]||0));
  const total=sources.reduce((s,k)=>s+budgetOf(k),0);
  const segments=total?sources.filter(k=>budgetOf(k)>0).map(k=>{
    const m=metaFor(k);const b=budgetOf(k);
    const share=b/total*100;
    const used=Math.min(100,Math.max(0,(by[k]||0)/b*100));
    return `<div class="fin-seg" style="--accent:${m.accent};--soft:${m.soft};flex:${b} 1 0" title="${escapeHtml(k)}">
      <span class="fin-seg-used" style="width:${used}%"></span>
      <span class="fin-seg-label">${share>=7?Math.round(share)+" %":""}</span>
    </div>`;
  }).join(""):"";
  const rows=sources.map(k=>{
    const m=metaFor(k);const b=budgetOf(k);const used=Number(by[k]||0);const available=b-used;
    let badge="",cls="";
    if(b&&used>=b){badge="Ausgeschöpft";cls="done";}
    else if(used>0){badge="Aktiv";cls="active";}
    else if(b){badge="Ab Abruf";}
    return `<button type="button" class="fin-row" data-financing="${escapeHtml(k)}" style="--accent:${m.accent};--soft:${m.soft}">
      <span class="fin-row-icon">${financeIconSvg(k)}</span>
      <span class="fin-row-main">
        <span class="fin-row-name"><b>${escapeHtml(k)}</b>${badge?`<span class="fin-badge ${cls}">${badge}</span>`:""}</span>
        <span class="fin-row-sub">${b?`${moneyShort(used)} von ${moneyShort(b)}`:"Gesamtbetrag festlegen"}</span>
      </span>
      <span class="fin-row-value">${b?`<b class="${available<0?"negative":""}">${moneyShort(available)}</b><small>verfügbar</small>`:""}</span>
    </button>`;
  }).join("");
  let coverage="";
  if(total>0&&state.overallBudget>0){
    const diff=state.overallBudget-total;
    const detail=`Finanzierung ${moneyShort(total)} · Plan ${moneyShort(state.overallBudget)}`;
    if(Math.abs(diff)<0.005)coverage=`<div class="fin-coverage ok"><b>Plan vollständig gedeckt</b><span>${detail}</span></div>`;
    else if(diff>0)coverage=`<div class="fin-coverage warn"><b>${moneyShort(diff)} nicht gedeckt</b><span>${detail}</span></div>`;
    else coverage=`<div class="fin-coverage ok"><b>${moneyShort(-diff)} Puffer</b><span>${detail}</span></div>`;
  }
  return `<div class="fin-head"><h2>Finanzierung</h2><span>${moneyShort(total)} gesamt</span></div>
    ${segments?`<div class="fin-bar">${segments}</div>`:""}
    <div class="fin-rows">${rows}</div>
    ${coverage}`;
}
function paymentSummaryRow({e,p}){
  const m=metaFor(e.financing,e.color,e.category);
  const sub=[e.company,p.financing,p.date?dateDE(p.date):""].filter(Boolean).map(escapeHtml).join(" · ");
  return `<div class="summary-row" onclick="openExpense('${e.id}')">
    <div class="summary-left">
      <span class="summary-category-icon" style="--accent:${m.accent};--soft:${m.soft}" title="${escapeHtml(e.category)}">${categoryIconSvg(e.category)}</span>
      <div><div class="summary-name">${escapeHtml(e.title)} · ${escapeHtml(p.label||"Zahlung")}</div><div class="summary-sub">${sub}</div></div>
    </div>
    <div class="summary-value">−${money(p.amount)}</div>
  </div>`;
}
function summaryRow(e){
  const m=metaFor(e.financing,e.color,e.category);
  return `<div class="summary-row" onclick="openExpense('${e.id}')">
    <div class="summary-left">
      <span class="summary-category-icon" style="--accent:${m.accent};--soft:${m.soft}" title="${escapeHtml(e.category)}">${categoryIconSvg(e.category)}</span>
      <div><div class="summary-name">${escapeHtml(e.title)}</div><div class="summary-sub">${statusOf(e)}</div></div>
    </div>
    <div class="summary-value">${money(e.amount)}</div>
  </div>`;
}
function renderExpenseList(){
  const q=searchQuery.trim().toLowerCase();
  const list=state.expenses.filter(e=>
    (currentFilter==="Alle"||statusOf(e)===currentFilter)&&
    (!currentFinancing||e.financing===currentFinancing||paymentsOf(e).some(p=>p.financing===currentFinancing))&&
    (!q||[e.title,e.company,e.category,e.note].filter(Boolean).join(" ").toLowerCase().includes(q))
  );
  updateExpensesHeader();
  expenseList.innerHTML=list.length?list.map(e=>{
    const m=metaFor(e.financing,e.color,e.category);const st=statusOf(e);
    const lastPaid=lastPaymentDate(e);
    const dateText=st==="Bezahlt"?(lastPaid?"Bezahlt am "+dateDE(lastPaid):"Bezahlt"):st==="Teilbezahlt"?`${money(paidAmountOf(e))} bezahlt`:st==="Rechnung offen"?"fällig "+dateDE(e.due):st==="Beauftragt"?"Beauftragt am "+dateDE(e.ordered):"Geplant";
    return `<div class="card expense-card" onclick="openExpense('${e.id}')">
      <div class="expense-icon" style="--accent:${m.accent};--soft:${m.soft}" title="${escapeHtml(e.category)}">${categoryIconSvg(e.category)}</div>
      <div class="expense-main">
        <div class="expense-head"><div class="expense-title">${escapeHtml(e.title)}</div><div class="expense-amount">${money(e.amount)}</div></div>
        <div class="expense-meta">${escapeHtml(e.company||e.category)}</div>
        <div class="expense-foot"><span class="status">${dateText}</span><span class="badge" style="--accent:${m.accent};--soft:${m.soft}">${e.financing}</span></div>
      </div>
    </div>`;
  }).join(""):`<div class="card empty">Keine passenden Ausgaben</div>`;
}
function renderBudgets(){
  const totalBudget=Object.values(state.budgets).reduce((sum,value)=>sum+Number(value||0),0);
  const budgetCategories=new Set(Object.keys(state.budgets));
  const totalUsed=state.expenses
    .filter(expense=>budgetCategories.has(expense.category))
    .reduce((sum,expense)=>sum+Number(expense.amount||0),0);
  const totalAvailable=totalBudget-totalUsed;

  budgetTotalValue.textContent=money(totalBudget);
  budgetUsedValue.textContent=money(totalUsed);
  budgetAvailableValue.textContent=money(totalAvailable);
  budgetAvailableValue.classList.toggle("negative",totalAvailable<0);

  const bq=budgetSearchQuery.trim().toLowerCase();
  const rows=Object.entries(state.budgets)
    .filter(([cat])=>!bq||cat.toLowerCase().includes(bq))
    .sort((a,b)=>a[0].localeCompare(b[0],"de"));

  budgetList.innerHTML=rows.map(([cat,budget])=>{
    const spent=state.expenses.filter(e=>e.category===cat).reduce((s,e)=>s+Number(e.amount||0),0);
    const pct=budget?Math.min(100,spent/budget*100):0;
    const m=categoryMeta(cat);
    return `<button type="button" class="budget-row budget-row-button budget-row-with-icon" data-budget-key="${encodeURIComponent(cat)}" style="--accent:${m.accent};--soft:${m.soft};--pct:${pct}%">
      <div class="budget-category-icon" title="${escapeHtml(cat)}">${categoryIconSvg(cat)}</div>
      <div class="budget-content">
        <div class="budget-head">
          <div>
            <div class="budget-title">${escapeHtml(cat)}</div>
            <div class="budget-sub">${money(spent)} von ${money(budget)}</div>
          </div>
          <b>${Math.round(pct)} %</b>
        </div>
        <div class="budget-bar"><span></span></div>
      </div>
    </button>`;
  }).join("")||`<div class="empty">${bq?"Keine passenden Budgetposten":"Noch keine Budgets erfasst"}</div>`;

  budgetList.querySelectorAll("[data-budget-key]").forEach(row=>{
    row.addEventListener("click",()=>openBudgetEditor(decodeURIComponent(row.dataset.budgetKey)));
  });
}

function renderDocuments(){
  const items=[];
  state.expenses.forEach(e=>(e.docs||[]).forEach(d=>items.push({e,d})));
  documentOverview.innerHTML=items.length?items.map(({e,d})=>`
    <div class="summary-row">
      <div class="summary-left"><div class="bubble" style="--accent:#df3c45;--soft:#fdebed">PDF</div>
      <div><div class="summary-name">${escapeHtml(d.name)}</div><div class="summary-sub">${escapeHtml(e.title)}</div></div></div>
      <button class="mini" onclick="event.stopPropagation();openStoredDoc('${d.id}')">Öffnen</button>
    </div>`).join(""):`<div class="empty">Noch keine PDFs hinterlegt</div>`;
}
function renderColorSettings(){
  const fins=state.financeSources;
  colorSettings.innerHTML=fins.map(fin=>`
    <div class="color-setting">
      <div><b>${fin}</b></div>
      <div class="swatches">${Object.entries(palette).map(([key,m])=>`
        <button class="swatch ${state.colors[fin]===key?"active":""}" title="${m.name}"
          style="background:${m.soft};border-color:${m.accent}" onclick="setFinanceColor('${fin}','${key}')"></button>`).join("")}
      </div>
    </div>`).join("");
}
function setFinanceColor(fin,key){state.colors[fin]=key;render();toast("Farbe gespeichert");}


function renderExpenseColorPicker(){
  const manualColors=expenseColorOrder;
  expenseColorNote.textContent=draftExpenseColor
    ? `Individuell: ${palette[draftExpenseColor]?.name||""}`
    : `Automatisch: ${palette[state.colors[fFinancing.value]]?.name||""}`;
  expenseColorSwatches.innerHTML=`
    <button type="button"
      class="expense-color-choice auto ${draftExpenseColor===null?"active":""}"
      title="Automatisch nach Finanzierung"
      aria-label="Automatisch nach Finanzierung"
      onclick="setExpenseColor(null)"></button>
    ${manualColors.map(key=>{
      const m=palette[key];
      return `<button type="button"
        class="expense-color-choice ${draftExpenseColor===key?"active":""}"
        title="${m.name}" aria-label="${m.name}"
        style="background:${m.soft};border-color:${m.accent}"
        onclick="setExpenseColor('${key}')"></button>`;
    }).join("")}
  `;
}
function setExpenseColor(key){
  draftExpenseColor=key;
  const category=fCategory.value;
  if(key && category){
    state.categoryColors[category]=key;
    state.expenses.forEach(expense=>{
      if(expense.category===category) expense.color=null;
    });
  }
  renderExpenseColorPicker();
  render();
}


function updateCategoryFieldIcon(){
  const icon=document.getElementById("fCategoryIcon");
  const select=document.getElementById("fCategory");
  if(!icon||!select)return;

  const category=select.value||sortedCategories()[0];
  const m=categoryMeta(category);
  const type=categoryIconTypes[category]||"tool";
  const paths=categorySvgPaths[type]||categorySvgPaths.tool;

  icon.style.setProperty("--category-accent",m.accent);
  icon.style.setProperty("--category-soft",m.soft);

  const template=document.createElement("template");
  template.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"
    fill="none" stroke="${m.accent}" stroke-width="1.9"
    stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  icon.replaceChildren(template.content.cloneNode(true));
}


function renderCompanyOptions(selectedId=""){
  const category=fCategory.value||sortedCategories()[0];
  const companies=companiesForCategory(category);
  fCompany.innerHTML=`<option value="">Keine Firma ausgewählt</option>`+
    companies.map(company=>`<option value="${company.id}">${escapeHtml(company.name)}</option>`).join("");
  if(selectedId && companies.some(company=>company.id===selectedId)) fCompany.value=selectedId;
  else fCompany.value="";
  updateCompanyContactHint();
}

function updateCompanyContactHint(){
  const company=companyById(fCompany.value);
  const parts=[company?.contactPerson,company?.phone,company?.email].filter(Boolean);
  companyContactHint.textContent=parts.join(" · ");
  companyContactHint.classList.toggle("visible",parts.length>0);
}

function renderCompanyList(){
  const companies=[...state.companies].sort((a,b)=>
    a.category.localeCompare(b.category,"de")||a.name.localeCompare(b.name,"de")
  );
  companyCount.textContent=companies.length;
  companyList.innerHTML=companies.length?companies.map(company=>{
    const meta=categoryMeta(company.category);
    return `<button type="button" class="company-list-item" data-company-id="${company.id}" style="--accent:${meta.accent};--soft:${meta.soft}">
      <span class="company-list-icon">${categoryIconSvg(company.category)}</span>
      <span class="company-list-copy">
        <strong>${escapeHtml(company.name)}</strong>
        <small>${escapeHtml(company.category)}${company.contactPerson?` · ${escapeHtml(company.contactPerson)}`:""}${company.phone?` · ${escapeHtml(company.phone)}`:""}${company.email?` · ${escapeHtml(company.email)}`:""}</small>
      </span>
      <span class="company-list-chevron" data-lucide="chevron-right"></span>
    </button>`;
  }).join(""):`<div class="empty">Noch keine Firmen gespeichert</div>`;

  companyList.querySelectorAll("[data-company-id]").forEach(button=>{
    button.addEventListener("click",()=>editCompany(button.dataset.companyId));
  });
  if(window.lucide)lucide.createIcons();
}

function clearCompanyForm(category=null){
  editingCompanyId=null;
  companyModalTitle.textContent="Neue Firma";
  cName.value="";
  cCategory.value=category||fCategory.value||sortedCategories()[0];
  cContactPerson.value="";
  cPhone.value="";
  cEmail.value="";
  deleteCompany.style.display="none";
}

function editCompany(id){
  const company=companyById(id);
  if(!company)return;
  editingCompanyId=id;
  companyModalTitle.textContent="Firma bearbeiten";
  cName.value=company.name;
  cCategory.value=company.category;
  cContactPerson.value=company.contactPerson||company.contact||"";
  cPhone.value=company.phone||"";
  cEmail.value=company.email||"";
  deleteCompany.style.display="inline-flex";
  scrollSheetToTop(companyModal);
}

function openCompanyManager({category=null,returnToExpense=false}={}){
  companyReturnToExpense=returnToExpense;
  clearCompanyForm(category);
  renderCompanyList();
  companyModal.classList.add("open");
}

function closeCompanyManager(){
  companyModal.classList.remove("open");
  companyReturnToExpense=false;
}

function saveCompanyItem(){
  const name=normalizeCompanyName(cName.value);
  const category=cCategory.value;
  const contactPerson=cContactPerson.value.trim();
  const phone=cPhone.value.trim();
  const email=cEmail.value.trim();
  if(!name){toast("Bitte einen Firmennamen eingeben");return;}
  if(!category){toast("Bitte ein Gewerk auswählen");return;}

  const duplicate=state.companies.find(company=>
    company.id!==editingCompanyId &&
    company.category===category &&
    normalizeCompanyName(company.name).toLowerCase()===name.toLowerCase()
  );
  if(duplicate){toast("Diese Firma ist für das Gewerk bereits gespeichert");return;}

  let company;
  if(editingCompanyId){
    company=companyById(editingCompanyId);
    if(!company)return;
    company.name=name;
    company.category=category;
    company.contactPerson=contactPerson;
    company.phone=phone;
    company.email=email;
    delete company.contact;
    state.expenses.forEach(expense=>{
      if(expense.companyId===company.id){
        expense.company=company.name;
        expense.category=company.category;
      }
    });
  }else{
    company={id:crypto.randomUUID(),name,category,contactPerson,phone,email};
    state.companies.push(company);
  }

  saveState();
  renderCompanyList();
  renderCompanyOptions(companyReturnToExpense?company.id:fCompany.value);
  render();

  if(companyReturnToExpense){
    fCategory.value=company.category;
    updateCategoryFieldIcon();
    renderCompanyOptions(company.id);
    companyModal.classList.remove("open");
    companyReturnToExpense=false;
  }else{
    editCompany(company.id);
  }
  toast("Firma gespeichert");
}

function deleteCompanyItem(){
  if(!editingCompanyId)return;
  const company=companyById(editingCompanyId);
  if(!company)return;
  if(!confirm(`Firma "${company.name}" wirklich löschen?`))return;

  state.companies=state.companies.filter(item=>item.id!==editingCompanyId);
  state.expenses.forEach(expense=>{
    if(expense.companyId===editingCompanyId) expense.companyId="";
  });

  saveState();
  clearCompanyForm();
  renderCompanyList();
  renderCompanyOptions();
  render();
  toast("Firma gelöscht");
}

function openExpense(id=null){
  editingId=id;const e=id?state.expenses.find(x=>x.id===id):null;
  const head=document.querySelector("#expenseModal .premium-head");
  head.classList.toggle("mode-edit",!!e);
  head.classList.toggle("mode-new",!e);
  modalTitle.textContent=e?"Ausgabe bearbeiten":"Neue Ausgabe";
  deleteExpense.style.display=e?"inline-block":"none";
  fCategory.value=e?.category||sortedCategories()[0];updateCategoryFieldIcon();fTitle.value=e?.title||"";
  const matchedCompanyId=e?.companyId||state.companies.find(company=>
    company.category===fCategory.value &&
    normalizeCompanyName(company.name).toLowerCase()===normalizeCompanyName(e?.company||"").toLowerCase()
  )?.id||"";
  renderCompanyOptions(matchedCompanyId);
  fAmount.value=e?.amount||"";fFinancing.value=e?.financing||"Eigenkapital";fOrdered.value=e?.ordered||"";
  fReceived.value=e?.received||"";fDue.value=e?.due||"";draftPayments=structuredClone(paymentsOf(e));closePaymentForm();renderPayments();fNote.value=e?.note||"";noteCount.textContent=fNote.value.length;
  draftDocs=structuredClone(e?.docs||[]);draftExpenseColor=state.categoryColors[fCategory.value]||null;renderExpenseColorPicker();renderDraftDocs();expenseModal.classList.add("open");if(window.lucide)lucide.createIcons();updateCategoryFieldIcon();
}
function closeExpense(){expenseModal.classList.remove("open");}
async function saveExpenseRecord(){
  const title=fTitle.value.trim();if(!title){toast("Bitte eine Bezeichnung eingeben");return;}
  if(!payForm.hidden&&Number(pAmount.value||0)>0&&!savePayment())return;
  const selectedCompany=companyById(fCompany.value);
  const obj={id:editingId||crypto.randomUUID(),category:fCategory.value,title,companyId:selectedCompany?.id||"",company:selectedCompany?.name||"",amount:Number(fAmount.value||0),payments:draftPayments,financing:fFinancing.value,ordered:fOrdered.value,received:fReceived.value,due:fDue.value,note:fNote.value.trim(),color:null,docs:draftDocs};
  if(editingId){const i=state.expenses.findIndex(x=>x.id===editingId);state.expenses[i]=obj;}else state.expenses.push(obj);
  const overpaid=obj.amount>0&&paidAmountOf(obj)>obj.amount;
  closeExpense();render();if(window.lucide)lucide.createIcons();toast(overpaid?"Gespeichert – Zahlungen übersteigen den Betrag":"Gespeichert");
}
async function deleteExpenseItem(){
  if(!editingId)return;const e=state.expenses.find(x=>x.id===editingId);if(!e)return;
  if(!confirm(`Ausgabe "${e.title}" wirklich löschen?`))return;
  for(const d of e.docs||[])await deleteDocument(d.id);
  state.expenses=state.expenses.filter(x=>x.id!==editingId);closeExpense();render();toast("Ausgabe gelöscht");
}

function renderDraftDocs(){
  draftDocsEl.innerHTML=draftDocs.length?draftDocs.map(d=>`
    <div class="doc-row"><div class="doc-name">📄 ${escapeHtml(d.name)} · ${(d.size/1024/1024).toFixed(1).replace(".",",")} MB</div>
    <div class="doc-actions"><button class="mini" onclick="openStoredDoc('${d.id}')">Öffnen</button><button class="mini" onclick="removeDraftDoc('${d.id}')">Löschen</button></div></div>`).join(""):`<div class="empty">Noch keine PDF hinterlegt</div>`;
}
async function addPdfs(files){
  for(const file of files){
    if(file.type!=="application/pdf")continue;
    const id=crypto.randomUUID();
    await putDocument({id,name:file.name,type:file.type,size:file.size,blob:file,createdAt:new Date().toISOString()});
    draftDocs.push({id,name:file.name,size:file.size,type:file.type});
  }
  renderDraftDocs();toast("PDF hinzugefügt");
}
async function removeDraftDoc(id){draftDocs=draftDocs.filter(d=>d.id!==id);await deleteDocument(id);renderDraftDocs();}
async function openStoredDoc(id){
  const rec=await getDocument(id);if(!rec){toast("Dokument nicht gefunden");return;}
  const url=URL.createObjectURL(rec.blob);window.open(url,"_blank");setTimeout(()=>URL.revokeObjectURL(url),60000);
}

function openBudgetEditor(category=null){
  editingBudgetKey=category;budgetModalTitle.textContent=category?"Budget bearbeiten":"Budget hinzufügen";
  refreshCategorySelects();
  bCategory.value=category||sortedCategories()[0]||"";
  bCategory.disabled=Boolean(category);
  bAmount.value=category?(state.budgets[category]||""):"";
  deleteBudget.style.display=category?"inline-block":"none";budgetModal.classList.add("open");
}
function closeBudgetEditor(){budgetModal.classList.remove("open");bCategory.disabled=false;}
function saveBudgetItem(){
  const category=bCategory.value;const amount=Number(bAmount.value||0);
  if(!category){toast("Bitte einen Budgetposten eingeben");return;}
  state.budgets[category]=amount;closeBudgetEditor();render();toast("Budget gespeichert");
}
function deleteBudgetItem(){
  if(!editingBudgetKey)return;if(!confirm(`Budgetposten "${editingBudgetKey}" wirklich löschen?`))return;
  delete state.budgets[editingBudgetKey];closeBudgetEditor();render();toast("Budgetposten gelöscht");
}

async function exportBackup(){
  const docs=await getAllDocuments();
  const docsExport={};
  for(const d of docs)docsExport[d.id]={...d,blob:await blobToDataUrl(d.blob)};
  const backup={version:2,exportedAt:new Date().toISOString(),state,docs:docsExport};
  const blob=new Blob([JSON.stringify(backup)],{type:"application/json"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="Hausbau-Backup_"+new Date().toISOString().slice(0,10)+".json";a.click();URL.revokeObjectURL(a.href);
}
async function importBackup(file){
  const backup=JSON.parse(await file.text());if(!backup.state)throw new Error("Ungültige Datei");
  state=migratePayments(ensureCompaniesFromExpenses(backup.state));
  state.categories=Array.isArray(state.categories)&&state.categories.length?state.categories:[...defaultState.categories];
  state.categoryIcons={...defaultState.categoryIcons,...(state.categoryIcons||{})};
  state.financeSources=Array.isArray(state.financeSources)&&state.financeSources.length?state.financeSources:[...defaultState.financeSources];
  state.financeIcons={...defaultState.financeIcons,...(state.financeIcons||{})};
  state.companies=(state.companies||[]).map(company=>({
    ...company,
    contactPerson:company.contactPerson||company.contact||"",
    phone:company.phone||"",
    email:company.email||""
  }));
  await clearDocuments();
  for(const [id,d] of Object.entries(backup.docs||{})){
    const blob=typeof d.blob==="string"?dataUrlToBlob(d.blob):d.blob;
    await putDocument({...d,id,blob});
  }
  refreshCategorySelects();refreshFinanceSelects();
  render();toast("Backup importiert");
}

// Zahlungen im Ausgabenformular: Liste, Zusammenfassung und Erfassen/Bearbeiten.
let draftPayments=[];
let editingPaymentId=null;
const payCheckSvg=`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>`;
function renderPayments(){
  const total=Number(fAmount.value||0);
  const paid=draftPayments.reduce((s,p)=>s+Math.max(0,Number(p.amount||0)),0);
  const open=Math.max(0,total-paid);
  const pct=total?Math.min(100,paid/total*100):0;
  paySummary.innerHTML=(total||paid)?`
    <div class="pay-bar"><span style="width:${pct}%"></span></div>
    <div class="pay-tiles">
      <div class="pay-tile paid"><span>Bezahlt${total?` · ${Math.round(pct)} %`:""}</span><strong>${money(paid)}</strong></div>
      <div class="pay-tile open"><span>Noch offen</span><strong>${money(open)}</strong></div>
    </div>
    ${total>0&&paid>total?`<div class="pay-warning">Die Zahlungen liegen ${money(paid-total)} über dem Betrag.</div>`:""}`:"";
  payList.innerHTML=draftPayments.length?draftPayments.map(p=>{
    const m=metaFor(p.financing);
    return `<button type="button" class="pay-row" onclick="editPayment('${p.id}')">
      <span class="pay-check">${payCheckSvg}</span>
      <span class="pay-main">
        <b>${escapeHtml(p.label||"Zahlung")}</b>
        <span class="pay-meta"><span>${p.date?dateDE(p.date):"ohne Datum"}</span><span class="badge" style="--accent:${m.accent};--soft:${m.soft}">${escapeHtml(p.financing||"")}</span></span>
      </span>
      <span class="pay-amount">${money(p.amount)}</span>
    </button>`;
  }).join(""):`<div class="empty pay-empty">Noch keine Zahlung erfasst</div>`;
}
function openPaymentForm(id=null){
  editingPaymentId=id;
  const p=id?draftPayments.find(x=>x.id===id):null;
  pFinancing.innerHTML=state.financeSources.map(source=>`<option>${escapeHtml(source)}</option>`).join("");
  pLabel.value=p?.label||`${draftPayments.length+1}. Zahlung`;
  pAmount.value=p?.amount??"";
  pDate.value=p?p.date||"":todayISO();
  pFinancing.value=p?.financing&&state.financeSources.includes(p.financing)?p.financing:fFinancing.value;
  pDelete.hidden=!p;
  payFormTitle.textContent=p?"Zahlung bearbeiten":"Neue Zahlung";
  payForm.hidden=false;
  pAdd.hidden=true;
  payForm.scrollIntoView({behavior:"smooth",block:"nearest"});
}
function closePaymentForm(){
  editingPaymentId=null;
  payForm.hidden=true;
  pAdd.hidden=false;
}
function savePayment(){
  const amount=Number(pAmount.value||0);
  if(!Number.isFinite(amount)||amount<=0){toast("Bitte einen Betrag eingeben");return false;}
  const payment={
    id:editingPaymentId||crypto.randomUUID(),
    label:pLabel.value.trim()||`${draftPayments.length+1}. Zahlung`,
    amount,
    date:pDate.value,
    financing:pFinancing.value
  };
  const i=draftPayments.findIndex(x=>x.id===payment.id);
  if(i>=0)draftPayments[i]=payment;else draftPayments.push(payment);
  closePaymentForm();
  renderPayments();
  return true;
}
function deletePayment(){
  if(!editingPaymentId)return;
  const p=draftPayments.find(x=>x.id===editingPaymentId);
  if(p&&!confirm(`Zahlung "${p.label}" über ${money(p.amount)} löschen?`))return;
  draftPayments=draftPayments.filter(x=>x.id!==editingPaymentId);
  closePaymentForm();
  renderPayments();
}
function editPayment(id){openPaymentForm(id);}
pAdd.addEventListener("click",()=>openPaymentForm());
pCancel.addEventListener("click",closePaymentForm);
pSave.addEventListener("click",savePayment);
pDelete.addEventListener("click",deletePayment);
fAmount.addEventListener("input",renderPayments);
window.editPayment=editPayment;

// Android/Chrome: Tippen auf die komplette Terminzeile öffnet zuverlässig den nativen Datumspicker.
document.querySelectorAll("#expenseModal .date-field").forEach(row=>{
  const input=row.querySelector('input[type="date"]');
  if(!input)return;
  row.style.cursor="pointer";
  row.addEventListener("click",event=>{
    if(event.target===input)return;
    event.preventDefault();
    input.focus({preventScroll:true});
    if(typeof input.showPicker==="function"){
      try{input.showPicker();}catch{}
    }else input.click();
  });
  input.addEventListener("click",()=>{
    if(typeof input.showPicker==="function"){try{input.showPicker();}catch{}}
  });
});

refreshCategorySelects();
refreshFinanceSelects();
updateCategoryFieldIcon();
renderCompanyOptions();
document.querySelectorAll("[data-nav]").forEach(b=>b.addEventListener("click",()=>navTo(b.dataset.nav)));
settingsBtn.onclick=()=>navTo("more");
document.getElementById("inlineAddExpense").addEventListener("click",()=>openExpense());
document.getElementById("cancelExpense").addEventListener("click",closeExpense);
document.getElementById("saveExpense").addEventListener("click",saveExpenseRecord);
document.getElementById("deleteExpense").addEventListener("click",deleteExpenseItem);
expenseModal.addEventListener("click",e=>{if(e.target.id==="expenseModal")closeExpense();});
document.querySelectorAll(".chip").forEach(c=>c.onclick=()=>{document.querySelectorAll(".chip").forEach(x=>x.classList.remove("active"));c.classList.add("active");currentFilter=c.dataset.filter;currentFinancing=null;renderExpenseList();});
expenseSearch.addEventListener("input",()=>{searchQuery=expenseSearch.value;renderExpenseList();});
budgetSearch.addEventListener("input",()=>{budgetSearchQuery=budgetSearch.value;renderBudgets();});
titleRow.addEventListener("click",()=>{if(!clearFilterBtn.hidden)showAllExpenses();});
openInvoicesCard.onclick=()=>showExpenses("Rechnung offen");openInvoicesCard.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();showExpenses("Rechnung offen");}};
fCategory.addEventListener("change",()=>{
  requestAnimationFrame(updateCategoryFieldIcon);
  draftExpenseColor=state.categoryColors[fCategory.value]||null;
  renderExpenseColorPicker();
  renderCompanyOptions();
});
fFinancing.addEventListener("change",()=>{if(draftExpenseColor===null)renderExpenseColorPicker();});
fCompany.addEventListener("change",updateCompanyContactHint);
addCompanyFromExpense.addEventListener("click",()=>openCompanyManager({category:fCategory.value,returnToExpense:true}));
manageCategoriesBtn.addEventListener("click",openCategoryManager);
cancelCategory.addEventListener("click",closeCategoryManager);
saveCategory.addEventListener("click",saveCategoryItem);
newCategory.addEventListener("click",clearCategoryForm);
gIcon.addEventListener("change",updateCategoryPreview);
gColor.addEventListener("change",updateCategoryPreview);
gName.addEventListener("input",updateCategoryPreview);
deleteCategory.addEventListener("click",deleteCategoryItem);
categoryModal.addEventListener("click",event=>{if(event.target.id==="categoryModal")closeCategoryManager();});
manageCompaniesBtn.addEventListener("click",()=>openCompanyManager());
cancelCompany.addEventListener("click",closeCompanyManager);
saveCompany.addEventListener("click",saveCompanyItem);
newCompany.addEventListener("click",()=>clearCompanyForm());
deleteCompany.addEventListener("click",deleteCompanyItem);
companyModal.addEventListener("click",event=>{if(event.target.id==="companyModal")closeCompanyManager();});

fNote.addEventListener("input",()=>noteCount.textContent=fNote.value.length);
addPdfBtn.onclick=()=>pdfInput.click();pdfInput.onchange=e=>addPdfs([...e.target.files]);
addBudgetBtn.onclick=()=>openBudgetEditor();cancelBudget.onclick=closeBudgetEditor;saveBudget.onclick=saveBudgetItem;deleteBudget.onclick=deleteBudgetItem;
budgetModal.addEventListener("click",e=>{if(e.target.id==="budgetModal")closeBudgetEditor();});
cancelFinanceBudget.addEventListener("click",closeFinanceBudgetEditor);
financeBudgetUsedTile.addEventListener("click",()=>{
  if(!editingFinanceSource)return;
  const source=editingFinanceSource;
  closeFinanceBudgetEditor();
  showExpenses("Alle",source);
});
saveFinanceBudget.addEventListener("click",saveFinanceBudgetItem);
deleteFinanceSource.addEventListener("click",deleteFinanceSourceItem);
financeBudgetAmount.addEventListener("input",refreshFinanceBudgetPreview);
financeBudgetName.addEventListener("input",()=>{
  financeBudgetSourceName.textContent=financeBudgetName.value.trim()||editingFinanceSource||"";
});
financeBudgetIcon.addEventListener("change",()=>{
  financeBudgetSourceIcon.innerHTML=financeIconSvg(editingFinanceSource,financeBudgetIcon.value);
});
financeBudgetModal.addEventListener("click",event=>{if(event.target.id==="financeBudgetModal")closeFinanceBudgetEditor();});
editBudgetBtn.onclick=()=>{const v=prompt("Gesamtbudget in Euro",state.overallBudget);if(v!==null&&!isNaN(Number(v))){state.overallBudget=Number(v);render();}};
exportBtn.onclick=exportBackup;importBtn.onclick=()=>importFile.click();importFile.onchange=async e=>{try{await importBackup(e.target.files[0]);}catch{toast("Import fehlgeschlagen");}};
resetBtn.onclick=async()=>{if(confirm("Testdaten wirklich zurücksetzen?")){state=migratePayments(structuredClone(defaultState));await clearDocuments();render();toast("Zurückgesetzt");}};
window.openExpense=openExpense;window.openStoredDoc=openStoredDoc;window.removeDraftDoc=removeDraftDoc;window.openBudgetEditor=openBudgetEditor;window.setFinanceColor=setFinanceColor;window.setExpenseColor=setExpenseColor;window.editCompany=editCompany;

const draftDocsEl=document.getElementById("draftDocs");
render();
if(window.lucide)lucide.createIcons();
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("sw-v41.js"));
