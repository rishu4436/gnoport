// Harbor never handles a wallet key or supplies swap parameters to the iframe.
const dialog = document.querySelector("#replay");
const film = document.querySelector("#film");
const player = film.querySelector("video");
function showFilm() {
  if (floating && widget()?.close) widget().close();
  film.showModal();
  player.play().catch(() => { /* Playback controls are available if autoplay is blocked. */ });
}
document.querySelector("[data-film]").onclick = showFilm;
film.querySelector(".close").onclick = () => film.close();
film.onclose = () => {
  player.pause();
  if (location.hash === "#demo") history.replaceState(null, "", location.pathname + location.search);
};
const control = dialog.querySelector(".control");
const notice = document.querySelector(".notice");
const floating = document.body.dataset.mode === "floating";
const widget = () => document.querySelector("velport-widget");
let resetNotice;
function notify(text) {
  notice.textContent = text;
  notice.hidden = false;
  clearTimeout(resetNotice);
  resetNotice = setTimeout(() => { notice.hidden = true; }, 4500);
}

for (const button of document.querySelectorAll("[data-buy]")) {
  button.onclick = () => {
    film.close();
    dialog.close();
    if (!floating) {
      document.querySelector("#checkout").scrollIntoView({ block: "center" });
    } else if (widget()?.open) {
      widget().open();
    } else {
      notify("Checkout is still loading. Please retry in a moment.");
    }
  };
}
window.addEventListener("keydown", event => {
  if (event.key === "Escape" && floating && widget()?.panel && !widget().panel.hidden) widget().close();
});
window.addEventListener("velport", event => {
  if (event.target !== widget()) return;
  // These messages are UI feedback only. The site never grants access from a browser event.
  const state = event.detail?.type;
  if (state === "submitted") notify("Swap submitted. VELPORT is checking Onyx.");
  if (state === "confirmed") notify("Open your VELPORT receipt to see the confirmed transfer.");
  if (state === "failed") notify("This swap failed. Check the details in VELPORT.");
});

// Historical transactions. Playing a receipt does not touch the checkout or send a transaction.
const log = [
  ["0.2 GNOT wrapped", "The buyer deposited 0.2 testnet GNOT for 0.2 wugnot, the wrapped token used by the pool.",
    "1,639,416", "ca7ef752124b3bb1d6aa4645289123757e013cb7e707f5d1b153df1f01e03212"],
  ["0.2 wugnot approved", "The buyer allowed the GnoSwap router to spend exactly 0.2 wugnot for this purchase.",
    "1,639,418", "2ad4fbb49719d38a7889208034762e4f44c9e591437af71c1e2a8c53c8eb7d07"],
  ["0.196211 VPTS received", "GnoSwap exchanged 0.2 wugnot for 0.196211 VPTS. The buyer received more than the 0.1864 VPTS minimum.",
    "1,639,426", "f166ac74a096a3a24fb1dfb58eb874bb81e09c8601cb20abbcd355e54e28d4f7"],
];
const steps = [...dialog.querySelectorAll("li button")];
const finalIndex = steps.length - 1;
let current = 0;
let timer;
function render(index, play) {
  clearTimeout(timer);
  timer = null;
  current = index;
  steps.forEach((step, i) => {
    step.parentElement.classList.toggle("done", i < current);
    if (i === current) step.setAttribute("aria-current", "step");
    else step.removeAttribute("aria-current");
  });
  const [title, summary, block, hash] = log[current];
  dialog.querySelector(".stage strong").textContent = title;
  dialog.querySelector(".stage p").textContent = summary;
  const link = dialog.querySelector(".stage a");
  link.href = "https://rpc.onyx.testnets.gno.land/tx?hash=0x" + hash;
  link.textContent = "Verify block " + block;
  if (play && current < finalIndex) timer = setTimeout(() => render(current + 1, true), 4200);
  control.textContent = current === finalIndex ? "Replay" : timer ? "Pause" : "Resume";
}
steps.forEach((step, index) => { step.onclick = () => render(index, false); });
control.onclick = () => render(current === finalIndex ? 0 : current, !timer);
dialog.querySelector(".close").onclick = () => dialog.close();
dialog.onclose = () => clearTimeout(timer);
for (const button of document.querySelectorAll("[data-replay]")) {
  button.onclick = () => {
    if (floating && widget()?.close) widget().close();
    film.close();
    render(0, !matchMedia("(prefers-reduced-motion: reduce)").matches);
    dialog.showModal();
  };
}
if (location.hash === "#demo") showFilm();
