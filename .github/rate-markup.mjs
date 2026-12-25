// Shared by the local renderer and the cloud updater. Only validated market data is used.
export const esc = value => String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const money = value => "₦" + value.toLocaleString("en-US");
export const icon = id => `<svg class="icon" aria-hidden="true"><use href="assets/promo/icons.svg#${id}"></use></svg>`;
export const price = (brand,row,units=1) => `<span data-price="${brand.id}/${row.region}/${units}">${money(row.rate*units)}</span>`;
export const calc = (b,r=b.rates[0]) => `index.html?brand=${b.id}&amp;region=${r.region}#card-rates`;
export const rateRow = (b,r) => `<tr data-search="${esc(b.name)} ${b.id} ${r.region} ${r.currency}" data-region="${r.region}"><td><a aria-label="Estimate ${b.name} for ${r.label} / ${r.currency}" href="${calc(b,r)}">${r.label} <small>${r.currency}</small></a></td><td>${price(b,r)}</td><td>${price(b,r,100)}</td><td>${icon("arrow-up-right")}</td></tr>`;
export const miniRate = (b,r) => `<a class="mini-rate" href="${calc(b,r)}"><span>${r.region} / ${r.currency}</span><strong>${price(b,r)}</strong>${icon("arrow-right")}</a>`;
