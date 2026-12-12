# VELPORT demo guide

Open the [public pilot](https://velport-production.up.railway.app) and name the network on screen. Use the [mainnet checklist](MAINNET.md) before preparing the judging submission. The Onyx app demonstrates the widget and wallet interface. Judges require a mainnet deployment.

1. Open [Widget Studio](https://velport-production.up.railway.app/build/widgets) without signing in. Add a logo and banner, choose a color, and compare the inline card, floating launcher and magic link. Try the phone preview. Test an unpublished design with a read-only quote.
2. Connect a founder wallet in Adena. Register a project. Choose the GRC20 key and the fee tier of an existing GnoSwap pool, enable native wrapping where appropriate and add the exact partner website origin.
3. Save the widget. Copy its snippet, then show it in the [example partner site](SDK.md#test-an-external-origin) on a second origin. Show the same configuration as a hosted link.
4. Check the [Onyx node](https://velport-production.up.railway.app/api/v1/networks/onyx-1/status). If it is syncing, explain the availability message and wait before demonstrating live quotes. Never present a test fixture as a real swap.
5. With a separate buyer account on Onyx, try 0.1 GNOT for VPTS. Read the current GnoSwap router estimate, minimum output, expiry, slippage and fee information. The pool comparison estimates the router fee.
6. Open the VELPORT review window. Check the wallet address, token realm and calls. Sign only after reviewing the live transaction in Adena.
7. Return to the partner page. Show the submitted hash and wait for a matched chain result. Check the explorer, buyer balance change and project analytics. The historical CLI swap is separate evidence.
8. For judging, show the verified mainnet gnoweb page and the submitted functionality there. Clearly distinguish mainnet features from the Onyx checkout. Bridge sending stays disabled.
