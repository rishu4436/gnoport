# Research

Verified on 2026-12-05 unless a row says otherwise. Live calls used the public RPC endpoints below. No contract address in this file was guessed.

## Networks

| Network | Chain ID | RPC | Evidence |
| --- | --- | --- | --- |
| Mainnet | `gnoland-1` | `https://rpc.gno.land:443` | [docs.gno.land networks](https://docs.gno.land/resources/gnoland-networks/) |
| Onyx | `onyx-1` | `https://rpc.onyx.testnets.gno.land:443` | Same page, plus `GET /status` returning `network: onyx-1` |
| Staging | `staging` | `https://rpc.staging.gno.land:443` | Documented as down since 2026-07-10 |
| Local | `dev` | `http://127.0.0.1:26657` | gnodev default, not a public chain |

Indexers: `https://indexer.gno.land/graphql` and `https://indexer.onyx.testnets.gno.land/graphql`.

WebSocket URLs follow `wss://<rpc>/websocket`. The docs say the socket is request-response and does not provide event subscriptions.

`https://rpc.latest.testnets.gno.land:443` points at the current testnet, which is Onyx.

Native denomination is `ugnot`. Adena's transaction guide states 1 GNOT = 1,000,000 ugnot.

## GnoVM and deployment

- Packages deploy with `gnokey maketx addpkg` or Adena `/vm.m_addpkg`.
- Address namespaces `gno.land/{p,r}/<g1-address>/**` are permissionless for that address. Named namespaces require registration. Source: [Users and Teams](https://docs.gno.land/resources/users-and-teams) and `r/sys/names` on gno.land.
- Package paths must be at most 256 characters.
- Storage price default is `100ugnot` per byte. The deposit ceiling parameter ships as `100000000ugnot`. Source: [Storage deposits](https://docs.gno.land/resources/storage-deposit).
- A package can remain inert until an approver enables it. Retry after enablement instead of treating the broadcast hash as proof the package is callable.
- Realm calls use the current interrealm `cur realm` parameter. The user is `cur.Previous().Address()`, not the realm address.

## GRC20

Live package on Onyx: `gno.land/p/nt/grc20/v0`, downloaded 2026-12-05.

`NewToken(name, symbol string, decimals int, id seqid.ID, rlm realm) (*Token, *PrivateLedger)`.

Limits from `types.gno`: name 64, symbol 11 of `[A-Za-z0-9_-]`, decimals 0 through 18.

Writes go through `PrivateLedger.CallerTeller()` inside the token realm. `Mint` and `Burn` exist on `*PrivateLedger` and must not be exported. Amounts are `int64` and reject negatives.

## GnoSwap

Observed on both `https://gno.land/r/gnoswap/router` and `https://onyx.testnets.gno.land/r/gnoswap/router` on 2026-12-05:

| Field | Value |
| --- | --- |
| Router | `gno.land/r/gnoswap/router` |
| Realm address | `g1vc883gshu5z7ytk5cdynhc8c2dh67pdp4cszkp` |
| Implementation | `gno.land/r/gnoswap/router/v2` |
| Halted | false |
| Router fee | 15 bps of output, maximum 1000 bps |

Public form arguments:

- `ExactInSingleSwapRoute(inputToken, outputToken, amountIn, routeArr, amountOutMin, sqrtPriceLimitX96, deadline, referrer)`
- `ExactInSwapRoute(..., routeArr, quoteArr, amountOutMin, deadline, referrer)`

Router swaps do not accept native `ugnot`. The wrapped token key used by the live forms is `gno.land/r/gnoland/wugnot.wugnot`. `wugnot.Deposit(cur)` wraps coins sent with the call. `Withdraw(cur, amount int64)` unwraps. Source: Onyx help for `gno.land/r/gnoland/wugnot`.

`pool.DrySwap(token0Path, token1Path, fee, zeroForOne, amountSpecified, sqrtPriceLimitX96)` is read-only. A router price limit of `0` means no limit. The pool function does not treat `0` that way. The chain error on Onyx reported:

- `MIN_SQRT_RATIO = 4295128739`
- `MAX_SQRT_RATIO = 1461446703485210103287273052203988822378723970342`

Quote calls use min+1 or max-1. A live Onyx call:

```text
pool.DrySwap("gno.land/r/gnoland/wugnot.wugnot","gno.land/r/gnoswap/gns.GNS",3000,true,"1000000","4295128740")
```

returned amount0 `1000000`, amount1 `-4288839`, and no error. The 500-fee pool for that pair returned `GNOSWAP-POOL-005` not found. GNOPORT subtracts the published 15 bps router fee with integer math and refuses execution when simulation fails. Multi-hop execution stays off until `DrySwapRoute` on the router is verified the same way. Pool simulation does not include the router fee by itself.

`CreatePool(cur, token0Path, token1Path, fee uint32, sqrtPriceX96 string)` creates a pool. `position.Mint` creates a liquidity position and returns `(uint64, string, string, string)`. Those are different calls. A deployed token is not tradable until a pool route quotes.

`launchpad.CreateProject` is documented on Onyx as callable by the administrator or governance. GNOPORT does not call it as if it were permissionless.

`gno.land/r/gnoswap/gns.GetDecimals()` was not declared on Onyx. GNS amounts stay in base units.

Upstream references: [gnoswap repository](https://github.com/gnoswap-labs/gnoswap) router README, inspected via the raw file on 2026-12-05, and the live realms above. No GnoSwap source is copied into this repository.

## Bridge

Repository: [gnolang/bridges](https://github.com/gnolang/bridges). Site: [bridge.gno.world](https://bridge.gno.world). Help: [bridge.gno.world/help](https://bridge.gno.world/help).

Mainnet paths:

| Piece | Path or address |
| --- | --- |
| Mailbox realm | `gno.land/r/g1zdaz6sypk5tdsjc2fzsqrrn4ttn8qzmnl4waqp/hlmailbox` |
| GNOT lock | `gno.land/r/g1zdaz6sypk5tdsjc2fzsqrrn4ttn8qzmnl4waqp/hlgnot` |
| BUBBLE lock | `gno.land/r/g1zdaz6sypk5tdsjc2fzsqrrn4ttn8qzmnl4waqp/hlbubble` |
| BUBBLE token | `gno.land/r/g1leu8d2vsplhehcfkjg50mwgdpxdkt8tztu95wr/bubble` |
| Solana mailbox | `B5G79wBkQgW9CbBgsKDMRb3CTHeJaqYsbiHr44uEdVL4` |
| GNOT mint | `8wNfCVebn4rB5WDLQNnzpnSiY9v9FrG14rLXzETMAxn3` |
| BUBBLE mint | `CDrJ7eYvB5tsd82vxE3J6YnMyS3WoEtkQHeVXZyvw6a2` |

`TransferRemote(cur realm, destination uint32, recipient string, amount int64) string`.

For GNOT the caller must be a direct user and must send exactly `amount + fee` in ugnot. Realm recipients are refused.

Live `vm/qeval` on `gnoland-1`, 2026-12-05:

| Call | Result |
| --- | --- |
| `hlgnot.Fee()` | 5000000 |
| `hlgnot.Minimum()` | 10000000 |
| `hlgnot.Maximum()` | 25000000000 |
| `hlgnot.Domain()` | 1399811149 |
| `hlbubble.Fee()` | 100000000 |
| `hlbubble.Minimum()` | 200000000 |
| `hlbubble.Maximum()` | 25000000000 |

The domain in `launch.env.example` (`1198419788`) does not match the live realm. GNOPORT uses the live value.

The same `hlgnot.Fee()` call on Onyx returned `InvalidPkgPathError: package not found`. There is no verified testnet bridge.

Help text: gno to Solana waits for a header proof and can wait seven days after a validator change. Solana to gno is credited after two of three signer machines agree, then paid in installments under a meter. A burn below the fee is not paid automatically. GNOPORT does not implement its own bridge signer.

## Wallets

Adena injects `window.adena`. Documented methods used here:

- `AddEstablish`
- `DoContract` with `/vm.m_call` and `/vm.m_addpkg`
- `SignArbitrary({ signer, data })` for ADR-036-shaped ownership proofs, chain id included, data at most 4096 bytes

Session accounts return `UNSUPPORTED_TYPE` for `SignArbitrary`. That is a real limitation, not a bug in the adapter. Source: [Sign arbitrary data](https://docs.adena.app/integrations/transactions/sign-arbitrary-data.md) and [Sign and send](https://docs.adena.app/integrations/transactions/sign-and-send-a-transaction.md), read 2026-12-05.

Adena is not assumed to exist inside a cross-origin iframe. Widgets load an iframe from the GNOPORT origin, and signing stays there.

Solana wallet-standard wallets (Phantom, Solflare, Backpack) are the intended connectors. They are not treated as connected until the page sees the provider.

## Hackathon

[Gnome Tavern detail page](https://dorahacks.io/hackathon/gnome-tavern/detail), read 2026-12-05:

- Submissions close 2026-12-18 01:00 UTC.
- A live testnet deployment, public repository, genuine Gno realm or package, README, and demo video are required.
- Project names cannot use the "Gno" prefix or official-looking branding. The product name GNOPORT conflicts with that rule and may be disqualified. See `docs/HACKATHON.md`.

## Licenses

This repository is Apache-2.0. Gno, GnoSwap, Adena, and the bridge are separate projects. Their source is not vendored. Callers must follow those licenses if they copy code from them.

## Blockers

See `docs/BLOCKERS.md`.
