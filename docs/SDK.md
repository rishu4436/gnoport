# VELPORT widget v1

[Widget Studio](https://velport-production.up.railway.app/build/widgets) · [VPTS checkout](https://velport-production.up.railway.app/buy/vpts-onyx) · [Developer guide](https://velport-production.up.railway.app/docs)

## Live example

[Harbor Sailing Club](https://harbor-sailing-production.up.railway.app/) is a sample project website on a separate Railway service. **Get VPTS** opens the actual VELPORT checkout. [Watch demo](https://harbor-sailing-production.up.railway.app/#demo) shows the historical swap and a clearly labeled simulation of checkout through confirmation. **View transactions** walks through a past gnokey purchase, including links to the wrap, approval and final Onyx transaction. The replay runs without a wallet and never submits a transaction.

Railway serves the standalone files on the `harbor-sailing-site` branch. The contents of that branch match the [apps/embed-demo](../apps/embed-demo) directory on the pilot branch. Publish just this directory for the partner site so it does not inherit the pilot’s Railway configuration.

The example under [apps/embed-demo](../apps/embed-demo) uses a dedicated VPTS widget with only the Harbor origin enabled. The VELPORT seed creates this placement once on the public pilot. Restarting the server preserves edits and revocations. If the Harbor service moves, remove its old origin in Widget Studio before releasing the domain. A different site needs its own saved widget or explicit origin authorization.

For the standalone Node service use the apps/embed-demo directory, set HOST to 0.0.0.0 for a container, specify PORT, VELPORT_WEB_ORIGIN, VELPORT_WIDGET_ID and VELPORT_MODE, and start with `node server.mjs`. The service is static, has a /health check and requires no database or private keys. Harbor's token labels and historical example are specific to VPTS. Replace them for a different project.

## Set up

Register a project with Adena on Onyx. Choose a pair with existing GnoSwap liquidity. Enter both full token keys. Select a fixed pool fee tier or Auto under Pool & slippage. The common 3000 tier represents 0.3%. For native GNOT, choose `gno.land/r/gnoland/wugnot.wugnot` as input and enable wrapping. Each widget has a fixed destination token. Quotes depend on current liquidity and a synchronized Onyx node.

Auto routing compares exact-input GnoSwap simulations across 0.01%, 0.05%, 0.3% and 1% pools. For GNS ↔ VPTS it also checks a two-pool path through wrapped GNOT at 0.3% per pool. The highest full-fill output wins before network gas, with direct routes preferred on ties. The selected path and minimum received stay bound to the quote for review. An embedding page cannot change them. Existing fixed-pool widgets keep their original tier.

Enable **Show mainnet bridge estimates** to add a Bridge tab. It reads GNOT or BUBBLE fees and limits for Gno.land mainnet → Solana. The official bridge opens separately. The widget never asks for a bridge signature and cannot combine a mainnet transfer with an Onyx swap.

Add one HTTPS origin per line, including non-default ports. For example use `https://shop.example.org`. Subdomains are separate origins. Paths, trailing slashes and wildcards are rejected. An empty list enables hosted checkout only. The VPTS example allows the VELPORT site by default. Create your own widget to embed it elsewhere.

## Design and preview

Choose Inline, Floating button or Magic link. Preview changes at desktop and mobile sizes. Test a custom pair without publishing through the read-only preview. The VPTS example and already saved widgets support live testnet checkout. Signing always requires a separate confirmation in Adena.

Choose a custom hex color, upload a square token logo and a wide banner, then select solid, outline or icon-only for a floating button. Place the launcher in either bottom corner. The browser crops and converts PNG, JPEG and WebP uploads up to 8 MB. Public designs are stored on the widget. Do not use private images. Edit design updates the existing widget and invalidates earlier quotes. Reload pages that are already open to fetch the new version.

A quote is requested after 600 ms of inactivity on a valid amount. VELPORT shows the estimated impact relative to the pool's spot price after pool fees when that read is available. The signing page displays the original quote, then reads the delivered amount from the matched Onyx transaction when available. Neither the estimated output nor a browser event is proof of receipt.

## One tag

Paste the saved snippet in the page body where the card should appear. Set `data-mode="floating"` for a floating launcher.

```html
<script defer src="https://velport-production.up.railway.app/sdk/v1/velport.js"
  data-widget-id="YOUR_WIDGET_ID" data-mode="inline"></script>
```

For a client-rendered site, load the script once without data attributes and mount the element when the page is ready. The optional project-id must match the saved widget.

```html
<script defer src="https://velport-production.up.railway.app/sdk/v1/velport.js"></script>
<velport-widget widget-id="YOUR_WIDGET_ID" mode="floating"></velport-widget>
```

Allow the VELPORT origin in both script-src and frame-src. Allow popups opened by a user click. Wallet permissions, review and signing use a top-level VELPORT page. The host cannot choose the recipient, contract calls, minimum output, slippage or fee tier. A buyer can connect first or wait until review. They can always use the hosted page if the browser blocks embedded checkout.

## Controls and events

```js
window.addEventListener("velport", ({ detail }) => {
  const { widgetId, type, payload } = detail
  if (type === "submitted") console.log(widgetId, payload.chainId, payload.hash)
})
await customElements.whenDefined("velport-widget")
const card = document.querySelector("velport-widget")
// Use card.open(), card.close(), card.refresh() or card.destroy() as needed.
```

The event bubbles from the element. The SDK validates iframe source and origin. Browser events are UI signals only. Check the transaction on chain before delivering goods, granting access or crediting an order. Keep API keys off the client.

| Event | Meaning |
| --- | --- |
| loaded, open, close | Authorized embed ready or visibility changed |
| quote_received | amountIn, expectedOutput and minimumOutput in base units |
| quote_error | Simulation unavailable or amount rejected |
| review_opened, review_closed | Review popup started or closed before submission |
| wallet_connected, signature_requested, wallet_error | Review reached a wallet stage or needs attention |
| submitted | Transaction hash saved for tracking |
| confirmed, failed | Server reconciliation returned a final state |

If a popup closes after submission, the widget polls the saved result. If the browser blocks the popup, the manual fallback tab shows its own result. A host should retain the hash before calling refresh or destroy. The API is under `/api/v1` on the public domain. Analytics keys are read-only per project. Pausing a widget stops new quotes and preparation for its hosted, linked and embedded purchases. It cannot cancel a request already sent to a wallet.

## Test an external origin

Add `http://127.0.0.1:3010` to allowed websites on a saved widget. In a local checkout run the following and open http://127.0.0.1:3010.

```sh
VELPORT_WEB_ORIGIN=https://velport-production.up.railway.app \
VELPORT_WIDGET_ID=YOUR_WIDGET_ID VELPORT_MODE=inline npm run dev:embed
```

Switch the mode to floating to test the launcher. Test a denied origin by opening the same server with a different hostname. For automated browser checks install Python Playwright and Chromium, then run `npm run build:web` and `npm run test:browser`. Ports 3918–3920 must be free. The fixture has an in-memory API and simulated quotes, Adena and final confirmation. The landing page, partner iframe, SDK, hosted links, signing handoff and status messages use the production web build.
