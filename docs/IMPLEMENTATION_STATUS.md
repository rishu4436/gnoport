# Implementation status

Updated 2026-12-05 after native tests, a local chain run, and the locked widget purchase path.

| Area | Status |
| --- | --- |
| Public brand | VELPORT. Repository name unchanged. |
| Toolchain | Source-built gno v1.8.1, gnokey, and gnodev with Go 1.26.11. The official linux prebuilt binary looks for stdlibs under `/__w/gno/gno` and is not used. CI builds `gno` from the v1.8.1 tag. |
| Native packages | `gno test` passed for the registry, campaign, receipts, sample token, vesting math, and distribution rules. |
| Local chain | Packages were added on gnodev chain `dev` and calls were queried back. A later process restart did not keep those packages. |
| Onyx deployment | Not done. The package paths use disposable address `g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p`. The faucet requires a human hCaptcha. |
| GnoSwap quote | Single-hop quotes use live `router.DrySwapRoute`. Pool `DrySwap` is only a fee comparison. |
| Multi-hop simulation | A live Onyx round trip WUGNOT to GNS to WUGNOT returned a positive router amount. VELPORT refuses to prepare a purchase that starts and ends on the same token. |
| Pool creation and liquidity | Message builders follow the live `CreatePool` and `position.Mint` signatures. They are separate calls. `launchpad.CreateProject` is refused because it is administrator or governance only. |
| Decimals | `GetDecimals` is not declared on wugnot or GNS. Amounts stay in base units. Native ugnot is 6 decimals by the network definition. |
| Widget purchase | The API stores the widget tokens and rejects host overrides of token, amount, minimum, fee, route, and recipient. Signing is a VELPORT popup. No Adena extension was present, so no wallet signed a purchase. |
| Postgres | Embedded PostgreSQL 17.5 kept project, widget, link, and analytics rows after the pool closed and a new connection opened. Production still refuses memory mode. |
| Sign-in proof | CosmJS rejects a forged proof. A genuine Adena signature has not been captured. |
| Jupiter | Live quote API returned `TOKEN_NOT_TRADABLE` for the verified GNOT and BUBBLE mints in both directions against USDC and SOL. No executable Solana route is available. |
| Bridge | Mainnet fee, minimum, maximum, and domain still read. Onyx package is absent. Execution stays off. No funded bridge transfer was made. |
| Public hosting | Not deployed. No paid resource was created. |
| Dependency audit | `npm audit` reports 0 vulnerabilities. |

## Acceptance scenario

The founder-to-customer purchase is not finished. The locked quote, the popup review page, and the local realm calls exist. A second wallet has not signed an Onyx swap, and the external site has not completed a real token purchase.
