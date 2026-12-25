import {readFileSync, writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {fetchRates,validateSnapshot,checkChanges} from "./public-rates.mjs";
import {rateRow,miniRate} from "./rate-markup.mjs";

// Update amounts, WAT times and the two verified Steam market layouts.
// Reject any unknown page structure or mismatch with the last public JSON.
const pages = {
  "rates.html":[50,1], "apple-rate-today.html":[12,1], "gift-card-hub.html":[25,1],
  "blog.html":[4,1], "tiktok.html":[3,3], "social-growth.html":[3,3],
  "sell-gift-cards-nigeria.html":[5,5]
};
const rateFile = "assets/promo/rates.json";
const stamp = iso => new Date(iso).toLocaleString("en-GB",{
  timeZone:"Africa/Lagos",day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"
})+" WAT";
const amount = (snapshot, id, region, units) => {
  const entry = snapshot.brands.find(b=>b.id===id)?.rates.find(r=>r.region===region);
  if (!entry) throw Error("Unsupported card or region");
  return "₦"+(entry.rate*Number(units)).toLocaleString("en-US");
};
export function plan(before,after,read) {
  validateSnapshot(before);
  validateSnapshot(after);
  checkChanges(before,after);
  if (after.checkedAt <= before.checkedAt) throw Error("Non-advancing check time");
  for (const brand of after.brands) {
    const previous=before.brands.find(b=>b.id===brand.id);
    for (const r of brand.rates) {
      // Returning markets have a separate reviewed baseline in checkChanges.
      const old=previous.rates.find(o=>o.region===r.region && o.currency===r.currency);
      if (old && Math.abs(r.rate/old.rate-1)>.25) throw Error("Review large move: "+brand.id+" "+r.region);
    }
  }
  const steam=before.brands.find(b=>b.id==="steam");
  const nextSteam=after.brands.find(b=>b.id==="steam");
  const removed=steam.rates.find(r=>!nextSteam.rates.some(n=>n.region===r.region));
  const added=nextSteam.rates.find(r=>!steam.rates.some(o=>o.region===r.region));
  const templates={"rates.html":rateRow,"gift-card-hub.html":miniRate};
  const updated = new Map();
  for (const [file,[count,marks]] of Object.entries(pages)) {
    let prices=0,times=0;
    let html = read(file)
      .replace(/(<span data-price="([a-z]+)\/([A-Z]{2})\/(1|100)">)(₦[0-9,]+)<\/span>/g,(_,tag,id,region,units,display)=>{
        if(display!==amount(before,id,region,units)) throw Error("Stale page: "+file);
        prices++;
        if(id==="steam" && region===removed?.region && templates[file]) return _;
        return tag+amount(after,id,region,units)+"</span>";
      })
      .replace(/(<span data-checked>Checked<\/span> <time datetime=")([^"]+)">([^<]+)<\/time>/g,(_,tag,iso,value)=>{
        if(iso!==before.checkedAt || value!==stamp(iso)) throw Error("Time mismatch: "+file);
        times++;
        return tag+after.checkedAt+'">'+stamp(after.checkedAt)+'</time>';
      });
    if(prices!==count || times!==marks) throw Error("Unexpected reference fields on "+file);
    if(removed && templates[file]) {
      const render=templates[file];
      const oldRow=render(steam,removed);
      if(html.split(oldRow).length!==2) throw Error("Unrecognized Steam markup: "+file);
      html=html.replace(oldRow,render(nextSteam,added));
      if(html.includes('data-price="steam/'+removed.region+'/')) throw Error("Stale Steam field: "+file);
    }
    updated.set(file,html);
  }
  updated.set(rateFile,JSON.stringify(after,null,2)+"\n");
  return updated;
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  const read = file=>readFileSync(file,"utf8");
  if(read("CNAME").trim()!=="cardcosmic.top") throw Error("Unexpected domain");
  const before = JSON.parse(read(rateFile));
  const next = await fetchRates(before);
  const changed=plan(before,next,read);
  if (!process.argv.includes("--check")) {
    for (const [file,text] of changed) writeFileSync(file,text);
  }
  console.log(next.checkedAt,"25 reference rates validated across 7 pages");
}
