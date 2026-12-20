(() => {
  "use strict";
  const page = document.querySelector("[data-channel]");
  if (!page) return;

  // Keep source labels only on same-origin download links. No analytics,
  // persistent identifiers, custom invitation codes or third-party redirects.
  const qs = new URLSearchParams(location.search);
  const source = qs.get("src");
  const validSource = ["website","facebook"].includes(source);
  const labels = ["utm_source","utm_medium","utm_campaign","utm_content"];
  for (const link of page.querySelectorAll("a[data-registration-link]")) {
    const url = new URL(link.href);
    if (url.origin !== location.origin || !url.pathname.endsWith("/app-download.html")) continue;
    if (validSource) url.searchParams.set("src",source);
    for (const key of labels) {
      const value = qs.get(key);
      if (value && /^[a-z0-9][a-z0-9_.-]{0,63}$/i.test(value)) url.searchParams.set(key,value);
    }
    link.href = url.href;
  }
  if (validSource && page.dataset.channel === "download") {
    // The QR entry uses the same public offer for either source.
    page.dataset.channelSource = source;
  }

  const group = page.querySelector("[data-store-options]");
  if (group) {
    const android = navigator.userAgentData?.platform === "Android" || /Android/i.test(navigator.userAgent);
    const apple = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const preferred = android ? "[data-google-play]" : apple ? "[data-app-store]" : "";
    const first = preferred && group.querySelector(preferred);
    if (first) {
      first.classList.add("preferred");
      group.prepend(first);
    }
  }

  const copy = page.querySelector("[data-copy-code]");
  if (!copy) return;
  const value = page.querySelector("[data-invite-code]").textContent.trim();
  if (value !== window.CARD_COSMIC?.socialInviteCode) return;
  const label = copy.querySelector("[data-copy-label]");
  const icon = copy.querySelector("use");
  const status = page.querySelector("[data-copy-status]");
  let timer;
  copy.hidden = false;
  copy.addEventListener("click",async () => {
    clearTimeout(timer);
    let ok = false;
    try {
      await navigator.clipboard.writeText(value);
      ok = true;
    } catch {
      // The code remains readable and manually selectable in restricted browsers.
    }
    copy.classList.toggle("copied",ok);
    icon.setAttribute("href", "assets/promo/icons.svg#" + (ok ? "check" : "copy"));
    label.textContent = ok ? "Copied!" : "Copy code";
    status.textContent = ok
      ? "Code copied. Paste it into the invitation field when you register."
      : "Copy unavailable. Type 000000 (six zeros) into the invitation field.";
    timer = setTimeout(() => {
      copy.classList.remove("copied");
      label.textContent = "Copy code";
      icon.setAttribute("href","assets/promo/icons.svg#copy");
      status.textContent = "";
    },ok ? 3500 : 7000);
  });
})();
