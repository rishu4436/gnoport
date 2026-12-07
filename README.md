# VELPORT

Launch. Connect. Grow.

VELPORT is distribution infrastructure for the Gno.land economy. People discover projects, request executable quotes, and sign with their own wallets. Founders register a project, generate a reviewed GRC20 package, and embed a purchase widget. GnoSwap remains the liquidity venue.

VELPORT is an independent product. It is not operated, endorsed, or partnered with Gno.land, GnoSwap, Adena, or the bridge operator.

## Current capability

- Onyx packages, the registered VPTS token, a GnoSwap vpts/wugnot pool, and a liquidity position. Hashes are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
- Live single-hop GnoSwap quotes. Mainnet sending stays off.
- A purchase is counted only when the chain transaction matches the calls saved with the intent. A successful unrelated hash is not confirmation.
- Bridge parameter reads stay on mainnet. Onyx has no lock realm. No bridge transfer has been sent.
- The embed demo takes `VELPORT_PROJECT_ID` and `VELPORT_WIDGET_ID` from the environment. It does not ship a local widget id.
- Local key scripts read `VELPORT_KEY_PASSPHRASE`. They do not contain a password.

The application connects verified Adena sessions to builder permissions and shares the same signing flow across Trade, hosted purchases, magic links, and embeds. Postgres stores submitted intents and the worker reconciles them with Onyx.

The recorded customer swap was signed from a CLI wallet. A genuine Adena ownership proof and signed purchase from a separate origin remain verification steps for the public Onyx pilot. See [deployment](docs/DEPLOYMENT.md) for the pilot stack.

## Local development

```bash
npm install
npm test
npm run dev:api
npm run dev:web
npm run dev:embed
```

The web app is http://localhost:3000. The API is http://localhost:4000. The embed demo is http://127.0.0.1:3010.

Copy `.env.example`. Without `DATABASE_URL`, the API keeps projects in memory for the process lifetime. Production refuses that mode. Set `VELPORT_KEY_PASSPHRASE` only in your shell when a local script asks for it.

## Wallets

Adena signs Gno transactions in the browser. VELPORT never asks for a seed phrase or private key. A transaction hash is submitted until the chain endpoint shows success.

## License

Apache-2.0. See [LICENSE](LICENSE). Third-party protocols are called, not copied. Their licenses stay with those projects.
