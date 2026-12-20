(function () {
  "use strict";

  const INVITE_CODE = "000000";
  const PIXEL_ID = "1640453284465039";
  const CONSENT_KEY = "cardcosmic-promo-analytics-v2";
  const LEGACY_KEY = "cardcosmic-promo-analytics-v1";
  const LIFETIME = 180 * 24 * 60 * 60 * 1000;
  const banner = document.querySelector(".consent");
  const privacyDialog = document.querySelector(".privacy-dialog");
  const toast = document.querySelector(".toast");
  const privacySignal = navigator.globalPrivacyControl === true;
  const isLocalPreview = location.protocol !== "https:" ||
    !["cardcosmic.top", "www.cardcosmic.top"].includes(location.hostname) ||
    window.self !== window.top || new URLSearchParams(location.search).has("preview");
  let pixelReady = false, toastTimer, expires = 0, expiryTimer;
  let consent = readConsent();

  function readConsent() {
    if (privacySignal || isLocalPreview) return "denied";
    try {
      const value = JSON.parse(localStorage.getItem(CONSENT_KEY));
      if (value && ["granted","denied"].includes(value.choice) &&
          Number.isFinite(value.until) && value.until > Date.now() && value.until <= Date.now()+LIFETIME) {
        expires = value.until;
        return value.choice;
      }
      if (!value && localStorage.getItem(LEGACY_KEY) === "denied") return "denied";
    } catch (_) { /* Keep analytics off until the visitor chooses. */ }
    return null;
  }

  function trackingOn() {
    return !privacySignal && !isLocalPreview && consent === "granted" && expires > Date.now();
  }

  function initializePixel() {
    if (!trackingOn()) {
      if (typeof window.fbq === "function") window.fbq("consent", "revoke");
      return;
    }
    if (pixelReady) return;
    pixelReady = true;
    if (!window.fbq) {
      const fbq = window.fbq = function () {
        if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
        else fbq.queue.push(arguments);
      };
      if (!window._fbq) window._fbq = fbq;
      fbq.push = fbq;
      fbq.loaded = true;
      fbq.version = "2.0";
      fbq.queue = [];
      const script = document.createElement("script");
      script.async = true;
      script.src = "https://connect.facebook.net/en_US/fbevents.js";
      document.head.appendChild(script);
    }
    window.fbq("consent", "grant");
    window.fbq("set", "autoConfig", false, PIXEL_ID);
    window.fbq("init", PIXEL_ID);
    window.fbq("trackSingle", PIXEL_ID, "PageView", { referral_code: INVITE_CODE });
  }

  // Only browser actions are recorded here. Verified registration belongs to the app/backend.
  function trackAction(name, properties) {
    if (!trackingOn() || !pixelReady || typeof window.fbq !== "function") return;
    window.fbq("trackSingleCustom", PIXEL_ID, name, {
      referral_code: INVITE_CODE,
      page_source: document.body.dataset.campaignSource,
      ...properties
    });
  }

  document.addEventListener("cardcosmic:conversion", event => {
    const { name, properties = {} } = event.detail || {};
    if (name === "RateEstimate") trackAction(name, { card_brand: properties.card_brand, card_region: properties.card_region });
    if (name === "PayoutProofView") trackAction(name, { record: properties.record });
  });

  function applyChoice() {
    const on = trackingOn();
    if (pixelReady && typeof window.fbq === "function") window.fbq("consent",on ? "grant" : "revoke");
    if (on) initializePixel();
    banner.hidden = consent !== null;
    const status = isLocalPreview ? "Analytics are disabled in preview."
      : privacySignal ? "Your browser’s privacy signal has turned analytics off."
      : on ? "Analytics are on. Choose No thanks to turn them off."
      : "Analytics are off.";
    privacyDialog.querySelector(".privacy-status").textContent = status;
    privacyDialog.querySelector('[data-consent="granted"]').disabled = privacySignal || isLocalPreview;
    clearTimeout(expiryTimer);
    if (expires > 0 && consent !== null) {
      expiryTimer = setTimeout(() => {
        if (Date.now() >= expires) { consent = null; expires = 0; }
        applyChoice();
      }, Math.min(24*3600000,Math.max(1,expires-Date.now())));
    }
  }

  function setConsent(value) {
    if (!isLocalPreview && (value === "denied" || (!privacySignal && value === "granted"))) {
      expires = Date.now()+LIFETIME;
      consent = value;
      try {
        localStorage.setItem(CONSENT_KEY,JSON.stringify({choice:value,until:expires}));
        localStorage.removeItem(LEGACY_KEY);
      } catch (_) { /* In memory only if browser storage is unavailable. */ }
      applyChoice();
    }
    if (privacyDialog.open) privacyDialog.close();
  }
  function showPrivacy() {
    if (!privacyDialog.open) privacyDialog.showModal();
  }
  function openSettingsLink() {
    if (location.hash === "#analytics-settings") showPrivacy();
  }
  window.addEventListener("hashchange",openSettingsLink);
  window.addEventListener("storage",event=>{
    if (event.key !== CONSENT_KEY && event.key !== null) return;
    expires = 0;
    consent = readConsent();
    applyChoice();
  });
  privacyDialog.addEventListener("close",()=>{
    if (location.hash === "#analytics-settings") history.replaceState(null,"",location.pathname+location.search);
  });

  function notify(message) {
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add("visible");
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 4200);
  }

  async function copyCode(button) {
    if (button.disabled) return;
    button.disabled = true;
    const dialog = button.closest("dialog");
    const help = dialog?.querySelector(".copy-help");
    if (help) help.hidden = true;
    let copied = false;
    try {
      await navigator.clipboard.writeText(INVITE_CODE);
      copied = true;
    } catch (_) {
      const field = document.createElement("textarea");
      field.value = INVITE_CODE;
      field.setAttribute("readonly", "");
      field.setAttribute("aria-label", "Invitation code");
      field.style.cssText = "position:fixed;left:-9999px;top:0";
      (dialog || document.body).appendChild(field);
      field.select();
      try { copied = document.execCommand("copy"); } catch (_) { copied = false; }
      field.remove();
      button.focus({ preventScroll: true });
    }
    button.disabled = false;
    if (!copied) {
      const message = "Copy wasn't available. Enter 000000 (six zeros) in the app.";
      if (help) {
        help.textContent = message;
        help.hidden = false;
      } else notify(message);
      return;
    }
    const label = button.querySelector("[data-copy-label]");
    const icon = button.querySelector("use");
    if (!button.dataset.originalLabel) button.dataset.originalLabel = label.textContent;
    label.textContent = "Copied!";
    button.setAttribute("aria-label","Copied 000000");
    icon.setAttribute("href", "assets/promo/icons.svg#check");
    button.dataset.copied = "true";
    if (!dialog && !button.closest(".offer")) notify("000000 copied. Paste it into the invitation field when you register.");
    trackAction("ReferralCodeCopy", { placement: button.dataset.placement });
    clearTimeout(button.copyTimer);
    button.copyTimer = setTimeout(() => {
      label.textContent = button.dataset.originalLabel;
      button.setAttribute("aria-label","Copy invitation code 000000");
      icon.setAttribute("href", "assets/promo/icons.svg#copy");
      delete button.dataset.copied;
    }, 3000);
  }

  const menuButton = document.querySelector(".menu-toggle");
  const menu = document.querySelector(".nav-links");
  function setMenu(open) {
    menu.classList.toggle("open", open);
    menuButton.setAttribute("aria-expanded", String(open));
    menuButton.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    document.body.classList.toggle("menu-open", open);
    if (open) menu.querySelector("a")?.focus({preventScroll:true});
    menuButton.title = open ? "Close menu" : "Open menu";
    menuButton.querySelector("use").setAttribute("href", `assets/promo/icons.svg#${open ? "x" : "menu"}`);
  }
  document.addEventListener("focusin",event=>{
    if (menu.classList.contains("open") && !menu.contains(event.target) && event.target !== menuButton) setMenu(false);
  });
  menuButton.addEventListener("click", () => setMenu(menuButton.getAttribute("aria-expanded") !== "true"));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && menu.classList.contains("open")) {
      setMenu(false);
      menuButton.focus();
    }
  });
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-copy-code]");
    if (button) void copyCode(button);
    const choice = event.target.closest("[data-consent]");
    if (choice) setConsent(choice.dataset.consent);
    if (event.target.closest("[data-open-privacy]")) {
      showPrivacy();
    }
    if (event.target.closest("[data-close-privacy]")) privacyDialog.close();
    const link = event.target.closest("a");
    if (link?.getAttribute("href") === "#download") {
      if (!event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        document.querySelector(".install").showModal();
      }
      trackAction("DownloadSectionClick", { placement: link.dataset.placement || "navigation" });
    }
    if (link?.getAttribute("href") === "#reward-terms") {
      document.getElementById("reward-terms").open = true;
    }
    if (link?.dataset.store) {
      trackAction("AppDownloadClick", { platform: link.dataset.store, placement: link.dataset.placement });
    }
    if (link?.hasAttribute("data-web-app")) {
      trackAction("WebAppClick", { placement: link.dataset.placement });
    }
    if (link || !event.target.closest(".navigation")) setMenu(false);
  });

  function initializeStepGuide(name) {
    const tabs = Array.from(document.querySelectorAll(`[data-${name}-tab]`));
    const panels = Array.from(document.querySelectorAll(`[data-${name}-panel]`));
    const tabList = document.querySelector(`[data-${name}-tabs]`);
    const navigation = document.querySelector(`[data-${name}-navigation]`);
    if (!tabList || !navigation || tabs.length !== panels.length || !tabs.length) return;
    let activeStep = 0;
    let transition;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    function showStep(index, focus = false) {
      activeStep = (index + tabs.length) % tabs.length;
      transition?.cancel();
      tabs.forEach((tab, i) => {
        tab.setAttribute("aria-selected", String(i === activeStep));
        tab.tabIndex = i === activeStep ? 0 : -1;
        panels[i].hidden = i !== activeStep;
      });
      navigation.querySelector(`[data-${name}-count]`).textContent = `${String(activeStep + 1).padStart(2, "0")} / ${String(tabs.length).padStart(2, "0")}`;
      if (focus) tabs[activeStep].focus({ preventScroll: true });
      if (!reducedMotion.matches) transition = panels[activeStep].animate(
        [{ opacity: .5, transform: "translateY(6px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 260, easing: "ease-out" }
      );
    }
    tabList.setAttribute("role", "tablist");
    tabs.forEach((tab, i) => {
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-controls", panels[i].id);
      panels[i].setAttribute("role", "tabpanel");
      panels[i].setAttribute("aria-labelledby", tab.id);
      panels[i].tabIndex = 0;
      tab.addEventListener("click", () => showStep(i));
      tab.addEventListener("keydown", event => {
        const destinations = { ArrowLeft: activeStep - 1, ArrowRight: activeStep + 1, Home: 0, End: tabs.length - 1 };
        if (!(event.key in destinations)) return;
        event.preventDefault();
        showStep(destinations[event.key], true);
      });
    });
    navigation.querySelector(`[data-${name}-prev]`).addEventListener("click", () => showStep(activeStep - 1));
    navigation.querySelector(`[data-${name}-next]`).addEventListener("click", () => showStep(activeStep + 1));
    reducedMotion.addEventListener("change", () => { if (reducedMotion.matches) transition?.cancel(); });
    tabList.hidden = navigation.hidden = false;
    showStep(0);
  }
  initializeStepGuide("trade");
  initializeStepGuide("referral");

  if ("IntersectionObserver" in window) {
    const bar = document.querySelector(".mobile-bar");
    const visible = new Set();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      bar.classList.toggle("in-download", visible.size > 0);
    }, { rootMargin: "-66px 0px -65px 0px", threshold: 0 });
    document.querySelectorAll(".offer, #download").forEach(el => observer.observe(el));
  }
  const device = /Android/i.test(navigator.userAgent) ? "google_play"
    : /iPad|iPhone|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ? "app_store" : "";
  if (device) {
    for (const group of document.querySelectorAll(".store-buttons")) {
      const preferred = group.querySelector('[data-store="'+device+'"]');
      if (preferred) { group.prepend(preferred); preferred.classList.add("preferred"); }
    }
  }
  applyChoice();
  openSettingsLink();
})();
