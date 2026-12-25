export function quoteFor(snapshot, brandId, region, input) {
  const brand = snapshot?.brands?.find(item => item.id === brandId);
  const rate = brand?.rates?.find(item => item.region === region);
  if (!rate || !Number.isFinite(rate.rate) || rate.rate <= 0) return { error: "unavailable" };
  const text = String(input).trim();
  if (!text) return { error: "empty" };
  if (!/^(?:\d+|\d*\.\d{1,2})$/.test(text)) return { error: "invalid" };
  const amount = Number(text);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) return { error: "invalid" };
  return { amount, rate: rate.rate, currency: rate.currency, value: Math.round(amount * rate.rate * 100) / 100 };
}

export const names = { apple:"Apple", steam:"Steam", razergold:"Razer Gold", xbox:"Xbox", ebay:"eBay" };
const markets = { apple:"US CA AU DE UK MX", steam:"US UK EU MX CA AU", razergold:"US CA AU MX BR MY", xbox:"US UK EU CA AU CH", ebay:"US" };
const currencies = { US:"USD", CA:"CAD", AU:"AUD", DE:"EUR", UK:"GBP", MX:"MXN", EU:"EUR", BR:"BRL", MY:"MYR", CH:"CHF" };
export const refreshEvery = 5 * 60_000, staleAfter = 2 * 60 * 60_000;

export function validSnapshot(snapshot) {
  const checked = Date.parse(snapshot.checkedAt);
  return snapshot.sourceUrl==="https://www.cardcosmic.com/" && Number.isFinite(checked) &&
    checked<=Date.now()+15*60_000 && Array.isArray(snapshot.brands) && snapshot.brands.length===5 &&
    snapshot.brands.every(({id, rates, name},i) => id===Object.keys(names)[i] && typeof name==="string" &&
      Array.isArray(rates) && rates.map(r=>r.region).join(" ")===
        (id==="steam" && rates.some(r=>r.region==="CH") ? "US UK EU CH CA AU" : markets[id]) &&
      rates.every(r=>Number.isSafeInteger(r.rate) && r.rate>0 && Object.hasOwn(currencies,r.region) &&
        r.currency===currencies[r.region] && typeof r.label==="string"));
}
export async function readSnapshot() {
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),12000);
  try {
    const response = await fetch("assets/promo/rates.json",{cache:"no-store",signal:controller.signal});
    if (!response.ok) throw Error("Rate data unavailable");
    const snapshot = await response.json();
    if (!validSnapshot(snapshot)) throw Error("Incomplete table");
    return snapshot;
  } finally { clearTimeout(timer); }
}


// These notices are specific to the linked issuer, product and market.
// Absence of a notice is not a promise of trading eligibility.
export const issuerRules = {
  apple: {region:"US", caption:"US terms ban resale.", text:"US Apple terms prohibit resale.", url:"https://www.apple.com/legal/internet-services/itunes/giftcards/us/terms.html"},
  ebay: {region:"US", caption:"US terms ban resale.", text:"US eBay terms prohibit resale.", url:"https://pages.ebay.com/giftcard/terms_conditions.html"},
  razergold: {region:"AU", caption:"AU resale restrictions.", text:"Razer Gold’s Australian terms prohibit PIN resale unless stated otherwise.", url:"https://gold.razer.com/au/en/legal/terms"}
};
