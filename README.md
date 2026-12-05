# GNOPORT

Launch. Connect. Grow.

GNOPORT is distribution infrastructure for the Gno.land economy. People discover projects, request executable quotes, and sign with their own wallets. Founders register a project, generate a reviewed GRC20 package, and embed a purchase widget. GnoSwap remains the liquidity venue.

GNOPORT is an independent product. It is not operated, endorsed, or partnered with Gno.land, GnoSwap, Adena, or the bridge operator.

## Current capability

- Onyx and mainnet network registry, with chain-id checks.
- Live single-hop GnoSwap quotes through `pool.DrySwap`, plus the published 15 bps router fee.
- Swap execution is prepared only from an executable quote. Mainnet sending is gated.
- Bridge parameters for GNOT and BUBBLE are the values read from `gnoland-1` on 2026-12-05. Sending is gated. The lock realms are absent on Onyx.
- Token Studio emits a deterministic GRC20 realm for `gno.land/p/nt/grc20/v0` under the owner's address namespace.
- Widget loader, origin checks, and a separate embed demo.
- API, in-memory project registry, and a Postgres schema. The process does not require a database to boot.

Details and evidence are in [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) and [docs/RESEARCH.md](docs/RESEARCH.md).

## Local development

```bash
npm install
npm test
npm run dev:api
npm run dev:web
npm run dev:embed
```

The web app is http://localhost:3000. The API is http://localhost:4000. The embed demo is http://127.0.0.1:3010.

Copy `.env.example` if you want Postgres. Without `DATABASE_URL`, the API keeps projects in memory for the process lifetime.

## Wallets

Adena signs Gno transactions in the browser. GNOPORT never asks for a seed phrase or private key. A transaction hash is submitted until the chain endpoint shows success.

## License

Apache-2.0. See [LICENSE](LICENSE). Third-party protocols are called, not copied. Their licenses stay with those projects.
