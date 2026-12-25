import {quoteFor, names, refreshEvery, staleAfter, readSnapshot, issuerRules} from "./quote.js";
import {initializePayouts} from "./payouts.js";

const $ = (query, parent = document) => parent.querySelector(query);
const $$ = (query, parent = document) => [...parent.querySelectorAll(query)];
const nf = new Intl.NumberFormat("en-NG", {maximumFractionDigits:2});
const naira = value => "₦" + nf.format(value);
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const lagos = {timeZone:"Africa/Lagos", day:"numeric", month:"short", year:"numeric"};
async function json(url) {
  const result = await fetch(url, {cache:"no-cache"});
  if (!result.ok) throw new Error("Unable to read " + url);
  return result.json();
}
function make(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}
function brandLogo(id) {
  const image = new Image(28,28);
  image.src = "assets/promo/"+id+".png";
  image.alt = "";
  return image;
}
const install = $(".install");
$("[data-close]",install).addEventListener("click",()=>install.close());
for (const dialog of [install, $(".privacy-dialog")]) {
  dialog.addEventListener("click", e=>{
    if (e.target!==dialog) return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) dialog.close();
  });
}
function openSection(hash,scroll=false) {
  const target = document.getElementById(hash.slice(1));
  if (!target) return;
  for (let section = target.closest("details"); section; section=section.parentElement.closest("details")) section.open = true;
  if(scroll) target.scrollIntoView({block:"start",behavior:"instant"});
}
document.addEventListener("click",event=>{
  const link = event.target.closest('a[href^="#"]');
  if (link?.hash && !event.defaultPrevented) openSection(link.hash);
});
window.addEventListener("hashchange",()=>openSection(location.hash,true));
initializePayouts();

const form=$("#estimate"), brand=$("[data-rate-brand]"), market=$("[data-rate-region]"), amount=$("#amount");
const out=$("[data-rate-value]"), unit=$("[data-rate-unit]"), note=$("#estimate-note");
const caption=note.textContent, pending=$("#rate-loading");
const picks=$$(".presets button");
const selected=$("[data-selected]");
let lastAction, valueTransition;
function mount(snapshot) {
  const params = new URLSearchParams(location.search);
  const currentBrand = () => snapshot.brands.find(b=>b.id===brand.value);
  let failed = false;
  function showChecked() {
    const checked = new Date(snapshot.checkedAt);
    const older = failed || Date.now()-checked.getTime()>=staleAfter;
    $("#checked").textContent = (older?"Older rate · ":"Checked ") + checked.toLocaleString("en-GB",{...lagos,hour:"2-digit",minute:"2-digit",hourCycle:"h23"})+" WAT";
    $("#checked").classList.toggle("older",older);
  }
  function updateMarkets(preferred, preserve=false) {
    const b=currentBrand();
    $("#brand-icon").src="assets/promo/"+b.id+".png";
    market.replaceChildren(...b.rates.map(r=>{
      const opt = new Option(r.region+" / "+r.currency,r.region);
      opt.setAttribute("aria-label",r.label+" / "+r.currency);
      opt.title=r.label;
      return opt;
    }));
    if (b.rates.some(r=>r.region===preferred)) market.value=preferred;
    else if(preserve && b.id==="steam" && ["MX","CH"].includes(preferred)){
      const unavailable=new Option(preferred+" unavailable",preferred,false,true);
      unavailable.disabled=true;
      market.add(unavailable);
      market.value=preferred;
    }
  }
  function render(animate=false){
    const b=currentBrand(),r=b.rates.find(x=>x.region===market.value);
    if (!r) {
      market.title="Choose a listed market";
      $("[data-rate-currency]").textContent="—";
      unit.textContent="Unavailable";
      $("[data-quote-label]").textContent=names[b.id]+" estimate";
      out.textContent="—";
      note.textContent="No current rate for this market. Select another country only if it matches your card.";
      note.classList.add("error");
      selected.hidden=true;
      selected.textContent="";
      amount.setAttribute("aria-invalid","false");
      $$(".quotes button").forEach(el=>el.setAttribute("aria-pressed","false"));
      return false;
    }
    const q=quoteFor(snapshot,b.id,r.region,amount.value);
    market.title=r.label;
    $("[data-rate-currency]").textContent=r.currency;
    unit.textContent=naira(r.rate)+" / "+r.currency;
    $("[data-quote-label]").textContent = q.error ? names[b.id]+" estimate" :
      names[b.id]+" · "+nf.format(q.amount)+" "+r.currency+" estimate";
    amount.setAttribute("aria-invalid",String(!!q.error));
    const value = q.error ? "—" : naira(q.value);
    if (value!==out.textContent) {
      out.textContent=value;
      out.classList.toggle("long",value.length>9);
      if (animate && !reduced.matches) {
        valueTransition?.cancel();
        valueTransition=out.animate([{opacity:.52,transform:"translateY(3px)"},{opacity:1,transform:"none"}],{duration:220,easing:"ease-out"});
      }
    }
    note.classList.toggle("error",!!q.error);
    note.textContent=q.error?(q.error==="empty"?"Enter the face value printed on your card.":"Use 0.01 to 1,000,000 with up to two decimal places."):caption;
    const restriction = issuerRules[b.id];
    const restricted = restriction?.region === r.region;
    const cta = document.querySelector('[data-placement="rate-estimate"]');
    cta.firstChild.textContent = restricted ? "View in the app " : "Sell in the app ";
    if (restricted && !q.error) {
      const rule = make("a",restriction.caption);
      rule.href = restriction.url;
      rule.target="_blank";
      rule.rel="noopener noreferrer";
      note.replaceChildren("Before fees, no bonus. ",rule);
    }
    selected.hidden=!!q.error;
    selected.textContent=q.error?"":b.name+" · "+nf.format(q.amount)+" "+r.currency+" ≈ "+value+" before fees";
    picks.forEach(el=>el.setAttribute("aria-pressed",String(!q.error&&q.amount===Number(el.dataset.face))));
    $$(".quotes button").forEach(el=>el.setAttribute("aria-pressed",String(b.id===el.dataset.id&&r.region==="US")));
    return !q.error;
  }
  function commit() {
    if(!render(true))return;
    const key=[brand.value,market.value,amount.value].join("/");
    if(key===lastAction)return;
    lastAction=key;
    document.dispatchEvent(new CustomEvent("cardcosmic:conversion",{detail:{name:"RateEstimate",properties:{card_brand:brand.value,card_region:market.value}}}));
  }
  const quoteStrip=$("#popular-rates");
  function showPrice(btn,b){
    const price=naira(b.rates.find(r=>r.region==="US").rate);
    btn.setAttribute("aria-label","Calculate "+b.name+" US at "+price+" per dollar");
    $("strong",btn).textContent=price;
  }
  for(const b of snapshot.brands){
    brand.add(new Option(b.name,b.id));
    const btn=make("button");
    btn.type="button";
    btn.dataset.id=b.id;
    btn.append(brandLogo(b.id),make("span",names[b.id]),make("strong"));
    showPrice(btn,b);
    btn.addEventListener("click",()=>{
      brand.value=b.id;
      updateMarkets("US");commit();
      $("#card-rates").scrollIntoView({block:"nearest"});
      brand.focus({preventScroll:true});
    });
    quoteStrip.append(btn);
  }
  const narrow = matchMedia("(max-width:380px)");
  const labelBrands = () => {
    for (const [i,b] of snapshot.brands.entries()) {
      brand.options[i].text = narrow.matches ? names[b.id] : b.name;
    }
  };
  narrow.addEventListener("change",labelBrands);
  labelBrands();
  if(snapshot.brands.some(b=>b.id===params.get("brand")))brand.value=params.get("brand");
  updateMarkets(params.get("region"),true);
  if (!quoteFor(snapshot,brand.value,market.value,params.get("amount")||"").error)amount.value=params.get("amount");
  brand.addEventListener("change",()=>{ updateMarkets(market.value);commit(); });
  market.addEventListener("change",commit);
  amount.addEventListener("input",()=>render());
  amount.addEventListener("change",commit);
  form.addEventListener("submit",ev=>{ev.preventDefault();commit()});
  picks.forEach(btn=>btn.addEventListener("click",()=>{ amount.value=btn.dataset.face;commit() }));
  // Only re-read the same-origin snapshot. Keep inputs, focus and the last
  // valid estimate on failure. Automated checks must not emit ad events.
  let busy = false, lastRead = Date.now();
  async function recheck(event) {
    if (document.hidden || busy) return;
    showChecked();
    if (event && Date.now()-lastRead<refreshEvery && !failed) return;
    busy=true;
    try {
      const next=await readSnapshot();
      if(Date.parse(next.checkedAt)<Date.parse(snapshot.checkedAt)) throw Error("Older snapshot");
      failed=false;
      if(next.checkedAt!==snapshot.checkedAt){
        snapshot=next;
        updateMarkets(market.value,true);
        snapshot.brands.forEach((b,i)=>showPrice(quoteStrip.children[i],b));
        render();
      }
    } catch { failed=true; }
    finally { lastRead=Date.now(); busy=false; showChecked(); }
  }
  document.addEventListener("visibilitychange",recheck);
  window.addEventListener("pageshow",recheck);
  window.addEventListener("online",recheck);
  setInterval(recheck,refreshEvery);
  render();showChecked();
  form.hidden=false;pending.hidden=true;
}
async function loadRates(){
  if (pending.getAttribute("aria-busy")==="true") return;
  pending.setAttribute("aria-busy","true");
  try{ mount(await readSnapshot()); }
  catch {
    const button = make("button","Retry");
    button.className="plain gold-link";
    button.onclick=loadRates;
    pending.replaceChildren("Rates unavailable. Check your connection. ",button);
    $(".market").hidden=true;
  }finally{
    pending.removeAttribute("aria-busy");
    if(!form.hidden)$(".market").hidden=false;
  }
}
window.addEventListener("online",()=>{ if(form.hidden)loadRates(); });
async function loadHeadline() {
  const news=await json("data/stories.json");
  const first=news.sort((a,b)=>b.date.localeCompare(a.date))[0];
  if (!first) return;
  $("[data-news-title]").textContent=first.title;
  $("[data-news-date]").textContent=new Date(first.date+"T00:00:00Z").toLocaleDateString("en-GB",lagos)+" · "+first.source;
}
const historyPane=$("#completed-trades");
async function loadTrades(){
  if(!historyPane.open||historyPane.dataset.loaded)return;
  const rows=$(".trade-history");
  historyPane.dataset.loaded="true";
  try {
    const {records}=await json("assets/promo/transactions.json");
    const entries=records.map(record=>{
      const row=make("div");
      const who=record.name.replace(/\*{3,}/,"***");
      row.append(brandLogo(record.brand),make("strong",record.value+" "+names[record.brand]),make("span",who),make("small","Completed"));
      return row;
    });
    rows.replaceChildren(...entries);
  }catch{
    rows.textContent="Unable to load records. Reopen this section to retry.";
    delete historyPane.dataset.loaded;
  }
}
historyPane.addEventListener("toggle",loadTrades);
openSection(location.hash);
Promise.allSettled([loadRates(),loadHeadline(),loadTrades(),document.fonts.ready]).then(()=>{
  if(location.hash)openSection(location.hash,true);
});
