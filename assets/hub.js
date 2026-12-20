const menuButton = document.querySelector(".menu-toggle");
const menu = document.querySelector("#menu");
function toggleMenu(open) {
  menu.classList.toggle("open",open);
  if(open) menu.querySelector("a")?.focus({preventScroll:true});
  menuButton.setAttribute("aria-expanded",String(open));
  menuButton.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  menuButton.querySelector("use").setAttribute("href","assets/promo/icons.svg#" + (open ? "x" : "menu"));
}
document.addEventListener("focusin",event=>{
  if(menu.classList.contains("open") && !menu.contains(event.target) && event.target!==menuButton) toggleMenu(false);
});
menuButton.addEventListener("click",()=>toggleMenu(!menu.classList.contains("open")));
document.addEventListener("click",event=>{
  if(!event.target.closest(".navigation") || event.target.closest("a")) toggleMenu(false);
});
document.addEventListener("keydown",event=>{
  if(event.key==="Escape" && menu.classList.contains("open")){toggleMenu(false);menuButton.focus();}
});
// Keep the page's own timestamp visible when a tab is left open.
const stamps = [...document.querySelectorAll("[data-checked]")];
let rateUnavailable = false;
function markAge() {
  for(const stamp of stamps){
    const checked = Date.parse(stamp.nextElementSibling.dateTime);
    const stale = rateUnavailable || !Number.isFinite(checked) || Date.now() - checked >= 2 * 60 * 60 * 1000;
    stamp.textContent = stale ? "Older rates · Checked" : "Checked";
    stamp.classList.toggle("stale",stale);
  }
}
if(stamps.length) {
  markAge();
  window.setInterval(markAge,60000);
  document.addEventListener("visibilitychange",markAge);
  // Keep pre-rendered values available without JS. For open tabs, update
  // all amounts together without rebuilding the DOM or losing search input.
  const fields = [...document.querySelectorAll("[data-price]")];
  const dates = stamps.map(stamp => stamp.nextElementSibling);
  const timeFormat = new Intl.DateTimeFormat("en-GB",{
    timeZone:"Africa/Lagos", day:"numeric", month:"short", year:"numeric", hour:"2-digit", minute:"2-digit"
  });
  let busy = false, lastRead = 0;
  async function refreshPrices(event) {
    if (busy || document.hidden || (event && !rateUnavailable && Date.now()-lastRead < 300000)) return;
    busy = true;
    try {
      const {readSnapshot,quoteFor} = await import("./v3/quote.js");
      const next = await readSnapshot();
      const checked = Date.parse(next.checkedAt);
      if (dates.some(date=>checked < Date.parse(date.dateTime))) throw Error("Older snapshot");
      if (dates.some(date=>date.dateTime !== next.checkedAt)) {
        const values = fields.map(el=>{
          const q = quoteFor(next, ...el.dataset.price.split("/"));
          if (q.error) throw Error("Missing reference rate");
          return "₦"+q.value.toLocaleString("en-US");
        });
        const label = timeFormat.format(checked)+" WAT";
        fields.forEach((field,i)=> field.textContent=values[i]);
        for(const date of dates) {
          date.dateTime=next.checkedAt;
          date.textContent=label;
        }
        if (input) filterPrices();
      }
      rateUnavailable=false;
    } catch { rateUnavailable=true; }
    finally { busy=false; lastRead=Date.now(); markAge(); }
  }
  window.setInterval(refreshPrices,300000);
  document.addEventListener("visibilitychange",refreshPrices);
  window.addEventListener("online",refreshPrices);
  void refreshPrices();
}
const input=document.querySelector("#find");
let filterPrices;
if(input){
  const items=[...document.querySelectorAll("[data-search]")];
  const count=document.querySelector(".matches");
  const corpus=items.map(el=>(el.dataset.search+" "+el.textContent).toLowerCase());
  const regions=new Set(items.filter(item=>item.dataset.region).map(item=>item.dataset.region.toLowerCase()));
  const groups=document.querySelectorAll("[data-group]");
  const topics=document.querySelector(".topics");
  const buttons=document.querySelectorAll("[data-filter]");
  const clear=document.querySelector("[data-clear]");
  let selected="";
  function filter(){
    const terms=input.value.trim().toLowerCase().split(/\s+/);
    for(const [index,el] of items.entries()){
      const text=corpus[index];
      el.hidden=!!(selected && selected!==el.dataset.topic) || !terms.every(term=>regions.has(term) ? el.dataset.region.toLowerCase()===term : text.includes(term));
    }
    groups.forEach(g=>g.hidden=!g.querySelector("[data-search]:not([hidden])"));
    const visible=items.filter(item=>!item.hidden).length;
    document.querySelector("[data-empty]").hidden=visible>0;
    count.textContent=selected||input.value.trim()?visible+" of "+items.length:"";
    buttons.forEach(b=>b.setAttribute("aria-pressed",String(selected===b.dataset.filter)));
    clear.hidden=!(selected || input.value);
  }
  function reset(){input.value="";selected="";filter();}
  filterPrices=()=>{
    items.forEach((el,i)=>corpus[i]=(el.dataset.search+" "+el.textContent).toLowerCase());
    filter();
  };
  input.closest(".search").hidden=false;
  if(topics) topics.hidden=false;
  buttons.forEach(b=>b.addEventListener("click",()=>{selected=b.dataset.filter;filter();}));
  input.addEventListener("input",filter);
  clear.addEventListener("click",()=>{reset();input.focus();});
  document.querySelectorAll(".jump a").forEach(a=>a.addEventListener("click",reset));
  window.addEventListener("hashchange",()=>{
    const target=document.getElementById(location.hash.slice(1));
    if(target?.hidden){reset();target.scrollIntoView();}
  });
  filter();
}
const form=document.querySelector("#question");
if(form && ["localhost","127.0.0.1"].includes(location.hostname)){
  const endpoint="/api/questions";
  fetch(endpoint).then(r=>r.ok?r.json():null).then(cap=>{form.hidden=cap?.enabled!==true;}).catch(()=>{form.hidden=true;});
  form.addEventListener("submit",async e=>{
    e.preventDefault();
    const status=form.querySelector('[role="status"]'),button=form.querySelector("button");
    button.disabled=true;
    status.textContent="Sending for review…";
    try{
      const res=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
      const reply=await res.json();
      if(res.ok && reply.ok){
        form.reset();
        status.textContent="Received for review. Your question is still private.";
      }else status.textContent=reply.error || "Check your question and try again.";
    } catch {status.textContent="Could not confirm receipt. Please check your connection.";}
    finally {button.disabled=false;}
  });
}
