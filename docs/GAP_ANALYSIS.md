# Gap analysis

Compared with the Milestone 3 directive on 2026-12-05.

| Requirement | Status |
| --- | --- |
| Install gno, gnokey, gnodev, and Go | Done in WSL from the gno v1.8.1 source. CI builds the same toolchain. |
| Native tests for registry, token, vesting, distribution, and campaign rules | Passing, including unauthorized edits, bad mints, invalid amounts, supply cap, overflow, duplicate claims, bad vesting inputs, and calling-realm identity. |
| Local chain transactions and queried state | Done on gnodev. Restart of that process did not retain the packages. |
| Onyx realm deployment and public tx hashes | Not done. Faucet captcha is still required. |
| Postgres restart persistence and project isolation | Done with embedded PostgreSQL. Docker was not running. |
| Router DrySwapRoute, wrapping, allowances, deadlines, slippage | Quote and message builders are implemented and unit tested. A live router quote is used for the single-hop path. |
| Pool creation versus position mint | Separate builders, matched to live `vm/qfuncs` signatures. Not broadcast to Onyx. |
| Genuine Adena signature | Not captured. Forged proofs are rejected. |
| External-origin purchase | Parameter locking is tested. A browser on another origin has not completed a signed purchase. |
| Bridge research without an invented Onyx bridge | Mainnet reads remain. Onyx bridge package is absent. No funded transfer. |
| Jupiter for GNOT and BUBBLE | Called. Both mints are not tradable. Marked unavailable. |
| Charts, discover imports, notifications, paid AI | Not added. No invented prices or candles. |
| Public deployment | Not done. No credentials for a free host were available, and no paid resource was created. |

The operational list is `docs/IMPLEMENTATION_STATUS.md`.
