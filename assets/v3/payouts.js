// Only the redacted in-app withdrawal record is shown. It is not a bank receipt.
export function initializePayouts() {
  const record = document.querySelector(".payout-record");
  const dialog = document.querySelector(".payout-dialog");
  if (!record || !dialog || typeof dialog.showModal !== "function") return;
  const image = dialog.querySelector("[data-payout-image]");
  const state = dialog.querySelector("[data-payout-state]");
  dialog.querySelector("[data-payout-title]").textContent = record.querySelector("strong").textContent + " · " + record.dataset.bank;
  dialog.querySelector("[data-payout-note]").textContent = "Historical example from the app. The status shows that CardCosmic marked the withdrawal complete. Check your bank statement to confirm receipt. Processing times vary.";
  image.alt = "Redacted First Bank withdrawal marked completed in the app";
  image.onload = () => { image.hidden = false; state.hidden = true; };
  image.onerror = () => { state.textContent = "The record could not load. Open the full-size image below."; };
  record.addEventListener("click", e => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    e.preventDefault();
    if (image.hidden) {
      state.hidden = false;
      state.textContent = "Opening record…";
      image.src = record.href;
    }
    dialog.showModal();
    document.dispatchEvent(new CustomEvent("cardcosmic:conversion", {detail:{name:"PayoutProofView",properties:{record:"1"}}}));
  });
  dialog.querySelector("[data-payout-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", e => {
    const r = dialog.getBoundingClientRect();
    if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dialog.close();
  });
}
