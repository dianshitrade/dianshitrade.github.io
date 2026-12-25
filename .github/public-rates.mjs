// The public table uses a mixture of country names, currency codes and flags.
// Match each cell by its own label, never by its position on the page.
export const sourceUrl = "https://www.cardcosmic.com/";
const markets = {
  US: ["🇺🇸 US", "United States", "USD"],
  CA: ["🇨🇦 CAD", "Canada", "CAD"],
  AU: ["🇦🇺 AUD", "Australia", "AUD"],
  DE: ["🇩🇪 Germany", "Germany", "EUR"],
  UK: ["🇬🇧 UK", "United Kingdom", "GBP"],
  MX: ["🇲🇽 MX", "Mexico", "MXN"],
  EU: ["🇪🇺 EUR", "Euro area", "EUR"],
  BR: ["🇧🇷 BR", "Brazil", "BRL"],
  MY: ["🇲🇾 MAS", "Malaysia", "MYR"],
  CH: ["🇨🇭 CHF", "Switzerland", "CHF"]
};
const catalog = [
  ["apple", "Apple/iTunes", "Apple / iTunes", ["US", "CA", "AU", "DE", "UK", "MX"]],
  ["steam", "Steam", "Steam", ["US", "UK", "EU", "MX", "CA", "AU"]],
  ["razergold", "Razer Gold", "Razer Gold", ["US", "CA", "AU", "MX", "BR", "MY"]],
  ["xbox", "XBOX", "Xbox", ["US", "UK", "EU", "CA", "AU", "CH"]],
  ["ebay", "Ebay", "eBay", ["US"]]
];
// These two Steam tables have both been verified on CardCosmic's public site.
// Never infer a currency from the order of the source cells.
const steamAlternates = {MX:59, CH:1284}; // last reviewed NGN/unit for a returning market
function marketsFor(id, regions, hasSwiss) {
  return id==="steam" && hasSwiss ? regions.map(r=>r==="MX"?"CH":r) : regions;
}
const dateInLagos = new Intl.DateTimeFormat("sv-SE", {timeZone:"Africa/Lagos"});
const basis = "NGN per 1 unit of card face currency; excludes bonuses and withdrawal fees";

export function validateSnapshot(data) {
  const checked = new Date(data.checkedAt);
  if (data.sourceUrl !== sourceUrl || data.basis !== basis ||
      !Number.isFinite(checked.valueOf()) || data.checkedAt !== checked.toISOString() ||
      data.suppliedOn !== dateInLagos.format(checked)) {
    throw Error("Invalid rate source or check time");
  }
  if (data.brands.length !== catalog.length) throw Error("Unexpected brand count");
  for (const [i, [id, , name, defaults]] of catalog.entries()) {
    const brand = data.brands[i];
    const regions = marketsFor(id, defaults, brand.rates.some(r=>r.region==="CH"));
    if (brand.id !== id || brand.name !== name || brand.rates.length !== regions.length) {
      throw Error(`Invalid brand or rate count for ${id}`);
    }
    for (const [j, region] of regions.entries()) {
      const [, label, currency] = markets[region];
      const row = brand.rates[j];
      if (row.region !== region || row.currency !== currency || row.label !== label ||
          !Number.isSafeInteger(row.rate) || row.rate <= 0) {
        throw Error(`Invalid rate for ${id} / ${region}`);
      }
    }
  }
}

// Fail closed if the layout or product mix changes. A partial refresh would
// misleadingly date old and new quotes as if they were checked together.
export function parseRates(html, checked = new Date()) {
  const section = html.match(/<h2\b[^>]*>\s*Sell gift card with high rate\s*<\/h2>([\s\S]*?)<h2\b/i)?.[1];
  if (!section) throw Error("CardCosmic rate table not found");
  const tables = new Map();
  const blocks = section.split(/<h3\b[^>]*>/i).slice(1);
  for (const block of blocks) {
    const title = block.match(/^([^<]+)<\/h3>/i)?.[1].trim();
    if (!title || tables.has(title)) throw Error("Invalid or duplicate brand");
    const cells = new Map();
    const pairs = /<div\b[^>]*>\s*([^<]+?)\s*<\/div>\s*<div\b[^>]*>\s*₦([1-9]\d*)\s*<\/div>/gi;
    for (const [, market, amount] of block.matchAll(pairs)) {
      if (cells.has(market)) throw Error(`Duplicate rate for ${title} / ${market}`);
      cells.set(market, Number(amount));
    }
    if (cells.size !== (block.match(/₦/g) || []).length) throw Error(`Malformed rate for ${title}`);
    tables.set(title, cells);
  }
  if (tables.size !== catalog.length) throw Error("Unexpected public rate table size");
  const brands = catalog.map(([id, title, name, defaults]) => {
    const cells = tables.get(title);
    const regions = marketsFor(id, defaults, cells?.has(markets.CH[0]));
    if (cells?.size !== regions.length) throw Error(`Incomplete or changed rates for ${title}`);
    const rates = regions.map(region => {
      const [key, label, currency] = markets[region];
      return {region, label, currency, rate:cells.get(key)};
    });
    return {id, name, rates};
  });
  // The source does not provide the effective time of its quotes.
  const snapshot = {suppliedOn:dateInLagos.format(checked), checkedAt:checked.toISOString(), sourceUrl, basis, brands};
  validateSnapshot(snapshot);
  return snapshot;
}

export function checkChanges(previous, next) {
  for (const brand of next.brands) {
    const prior = previous.brands.find(item => item.id === brand.id);
    for (const row of brand.rates) {
      const old = prior?.rates.find(item => item.region === row.region && item.currency === row.currency);
      if (!old) {
        const baseline = brand.id==="steam" && steamAlternates[row.region];
        if (!baseline || Math.abs(row.rate/baseline-1)>.25) {
          throw Error(`Review new market for ${brand.id} / ${row.region}`);
        }
      }
      if (old && (row.rate >= old.rate * 2 || row.rate <= old.rate / 2)) {
        throw Error(`Verify large rate change for ${brand.id} / ${row.region}: ${old.rate} to ${row.rate}`);
      }
    }
  }
}

const maxAge = 15 * 60_000;

// The source only publishes a public reference table. checkedAt records the
// successful read, not the effective time of an in-app trade.
export async function fetchRates(previous, request = fetch) {
  validateSnapshot(previous);
  const response = await request(sourceUrl, {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000)
  });
  if (response.status !== 200 || !/^text\/html\b/i.test(response.headers.get("content-type"))) {
    throw Error(`Unexpected response from ${sourceUrl}: HTTP ${response.status}`);
  }
  const html = await response.text();
  const checked = new Date();
  const responseDate = Date.parse(response.headers.get("date"));
  const cacheAge = Number(response.headers.get("age") || 0) * 1000;
  if (!Number.isFinite(responseDate) || Math.abs(checked - responseDate) > maxAge ||
      !Number.isFinite(cacheAge) || cacheAge < 0 || cacheAge > maxAge) {
    throw Error("Stale or undated HTTP response");
  }
  const next = parseRates(html, checked);
  checkChanges(previous, next);
  return next;
}
