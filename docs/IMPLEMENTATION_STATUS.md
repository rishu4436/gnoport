# Implementation status

Updated 2026-12-05. "Implemented" means the code path exists and unit tests cover it. It does not mean a mainnet user has signed it.

| Area | Status |
| --- | --- |
| Network registry and chain binding | Implemented. Onyx status read in live tests. |
| GnoSwap single-hop quote | Testnet verified for the WUGNOT/GNS 0.3% pool on Onyx when the live test passes. |
| GnoSwap execution message | Implemented. Not signed by a wallet in this environment. |
| Multi-hop and limit orders | Blocked by external dependency. Router `DrySwapRoute` was not separately executed. |
| Bridge quotes and message builder | Mainnet read-only verified for fee, min, max, and domain. Execution gated. |
| Bridge on Onyx | Blocked. Package not found. |
| Solana Jupiter quote client | Implemented. Not treated as an available route until a live quote returns an amount. |
| Token Studio template | Implemented and unit tested. Not deployed. |
| Project registry realm | Implemented in `contracts/gno/registry`. Not deployed. Local `gno test` is blocked because Go and gno are not installed. |
| Vesting math and distribution claim rules | Implemented as pure Gno packages with filetests. Not deployed. |
| Widget loader and origin checks | Implemented. Cross-origin demo page exists. Not yet exercised in a browser in this session. |
| Magic links | Implemented. They do not auto-execute. |
| API and memory store | Implemented. Postgres migration is present. The running API does not connect to Postgres yet. |
| Analytics attribution | Implemented in unit tests. No public adoption is counted. |
| AI assistant | Implemented without a paid provider. Read-only tools cannot sign. |
| Mainnet execution | Blocked until wallet-signed tests pass. Feature flag default off. |
| Notifications, email, Telegram, web push | Planned. No credentials, so they are not presented as available. |
| Public deployment | Not deployed. |

## Acceptance scenario

The twenty-step founder-to-widget purchase flow has not been executed with two funded wallets. Steps that are done are source generation, quote retrieval against Onyx, project and widget records, and attribution rules. Steps that need a wallet signature, a deployed package, and a second signer are not claimed.
