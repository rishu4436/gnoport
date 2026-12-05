# Gap analysis

Compared with the original product directive on 2026-12-05, after the VELPORT rebrand pass.

| Requirement | Status |
| --- | --- |
| Public brand without a Gno prefix | Implemented in the application. Repository name unchanged. |
| Nine product modules sharing one stack | Implemented as one web app, one API, and shared packages. Several modules are shells over real engines. |
| Live single-hop GnoSwap quote | Testnet verified. |
| Signed swap and balance change | Not implemented in this environment. Blocked by the absence of a funded Adena session. |
| Multi-hop and limit orders | Blocked. Router-level DrySwapRoute has not been executed. |
| Token template | Implemented and unit tested. Not deployed. |
| Native realms compiled with gno | Not implemented. Go and gno are not installed on this machine. |
| Postgres persistence | Implemented. Production refuses to start without DATABASE_URL. Not exercised against a running database in this session. |
| Wallet SignArbitrary verification | Implemented with CosmJS. A forged proof is rejected. A real extension signature has not been captured. |
| Widget loader and separate embed origin | Implemented. Browser click-through with Adena is not done. |
| Magic links | Implemented. They do not auto-execute. |
| Bridge parameters | Mainnet read-only verified previously and still coded from those reads. Execution gated. Onyx package absent. |
| Jupiter route | Client implemented. A successful quote is not stored as an available route. |
| Discover rankings and imported ecosystem data | Not implemented. Public project pages show submitted records only. |
| Charts and OHLC | Not implemented. No invented candles. |
| Vesting and distribution execution | Pure Gno math and claim rules exist. Not deployed or funded. |
| Notifications | Not implemented. No provider credentials. |
| AI without a paid key | Implemented for structured answers. It cannot sign. |
| Public deployment | Not implemented. No paid host was authorized. |
| Founder-to-customer acceptance test | Not implemented. Two funded wallets and a deployed package are required. |

The status file remains the operational list. This file is the comparison against the full directive.
