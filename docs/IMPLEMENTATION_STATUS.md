# Implementation status

Updated 2026-12-05 after the VELPORT rebrand.

| Area | Status |
| --- | --- |
| Public brand | Implemented as VELPORT. Repository name unchanged. Veilport collision recorded in `docs/BRAND.md`. |
| Network registry and chain binding | Implemented. Onyx status read in live tests. |
| GnoSwap single-hop quote | Testnet verified for the WUGNOT/GNS 0.3% pool on Onyx. |
| GnoSwap execution message | Implemented. Not signed by a wallet in this environment. |
| Multi-hop and limit orders | Blocked by external dependency. Router `DrySwapRoute` was not separately executed. |
| Bridge quotes and message builder | Mainnet read-only verified for fee, min, max, and domain. Execution gated. |
| Bridge on Onyx | Blocked. Package not found. |
| Solana Jupiter quote client | Implemented. Not treated as an available route until a live quote returns an amount. |
| Token Studio template | Implemented and unit tested. Not deployed. |
| Project registry realm | Implemented in `contracts/gno/registry`. Not compiled. Go and gno are not installed. |
| Vesting math and distribution claim rules | Implemented as pure Gno packages with filetests. Not executed by the Gno toolchain. |
| Widget loader and origin checks | Implemented for `velport-widget`, with the previous tag still registered. Not browser-verified with Adena. |
| Magic links | Implemented. They do not auto-execute. |
| API persistence | Implemented. `NODE_ENV=production` refuses to start without `DATABASE_URL` and refuses memory mode. A live Postgres process was not started in this session. |
| Sign-in proof | Implemented with CosmJS. Forged proofs are rejected. A genuine Adena extension signature has not been captured. |
| Analytics attribution | Implemented in unit tests. No public adoption is counted. |
| AI assistant | Implemented without a paid provider. Read-only tools cannot sign. |
| Dependency audit | `npm audit` reports 0 vulnerabilities after removing `@adena-wallet/sdk`, upgrading Vitest to 5.1.2, Drizzle to 0.45.4, and Next.js to 16.5.0. |
| Mainnet execution | Blocked until wallet-signed tests pass. Feature flag default off. |
| Notifications | Not implemented. No provider credentials. |
| Public deployment | Not deployed. No paid host was authorized. |

## Acceptance scenario

The twenty-step founder-to-widget purchase has not been executed with two funded wallets. Quote retrieval, source generation, project records, and attribution rules are in place. Deployment and a signed swap are not.
