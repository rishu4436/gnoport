# VELPORT

[Harbor partner demo](https://harbor-sailing-production.up.railway.app/) · [Try a widget](https://velport-production.up.railway.app/build/widgets) · [Buy VPTS on Onyx](https://velport-production.up.railway.app/buy/vpts-onyx) · [Integration guide](docs/SDK.md)

Give a Gno.land project a hosted purchase page, a shareable buy link and a buy button for its website. Buyers review an exact-input GnoSwap quote and approve the purchase with Adena.

**Gnome Tavern update** · A mainnet deployment by the original testnet signer is required for judging. [Deadlines and read-only verification](docs/MAINNET.md). The public checkout is an Onyx testnet pilot.

VELPORT is distribution infrastructure for the Gno.land economy. People discover projects, request executable quotes, and sign with their own wallets. Founders register a project, generate a reviewed GRC20 package, and embed a purchase widget. GnoSwap remains the liquidity venue.

VELPORT is an independent product. It is not operated, endorsed, or partnered with Gno.land, GnoSwap, Adena, or the bridge operator.

## Current capability

- Onyx packages, the registered VPTS token, a GnoSwap vpts/wugnot pool, and a liquidity position. Hashes are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
- [VELPORT](https://velport-production.up.railway.app/) introduces the product. [Launch the app](https://velport-production.up.railway.app/app) to explore Onyx markets. Search by token, project or realm, compare indexed liquidity and swap activity, or star favorites in this browser.
- [Swap](https://velport-production.up.railway.app/app/swap) compares four direct GnoSwap pool tiers and checks routes through wrapped GNOT for supported pairs. Widget Studio also supports a fixed pool. Mainnet sending stays off.
- A purchase is counted only when the chain transaction matches the calls saved with the intent. A successful unrelated hash is not confirmation.
- Optional read-only Gno.land mainnet → Solana estimates for GNOT and BUBBLE. The bridge tab checks current fees and limits from the lock realms and links to the official bridge. Onyx has no verified lock.
- The embed demo takes `VELPORT_WEB_ORIGIN`, `VELPORT_WIDGET_ID` and an optional `VELPORT_MODE` from the environment.
- Local key scripts read `VELPORT_KEY_PASSPHRASE`. They do not contain a password.

The application connects verified Adena sessions to builder permissions and shares the same signing flow across Trade, hosted purchases, magic links, and embeds. Postgres stores submitted intents and the worker reconciles them with Onyx.

The recorded customer swap was signed from a CLI wallet. A genuine Adena ownership proof and signed purchase from a separate origin remain verification steps for the public Onyx pilot. See [deployment](docs/DEPLOYMENT.md) for the pilot stack.

## Local development

```bash
npm ci
npm run test:offline
# Run each development service in its own terminal
VELPORT_SEED_ONYX_DEMO=1 npm run dev:api
npm run dev:web
npm run dev:embed
```

Run `npm run test:live` for public RPC checks or `npm test` for both suites. For the simulated cross-origin checkout see [the SDK tests](docs/SDK.md#test-an-external-origin).

The web app is http://localhost:3000. The API is http://localhost:4000. The embed demo is http://127.0.0.1:3010.

Copy `.env.example`. Without `DATABASE_URL`, the API keeps projects in memory for the process lifetime. Production refuses that mode. Set `VELPORT_KEY_PASSPHRASE` only in your shell when a local script asks for it.

## Wallets

Adena signs Gno transactions in the browser. VELPORT never asks for a seed phrase or private key. A transaction hash is submitted until the chain endpoint shows success.

## License

Apache-2.0. See [LICENSE](LICENSE). Third-party protocols are called, not copied. Their licenses stay with those projects.

[Rewards](https://velport-production.up.railway.app/app/rewards) · [Campaign results](https://velport-production.up.railway.app/build/analytics) · [Pilot rules](docs/SDK.md#onyx-rewards)
