# Deployment

## Local chain

`scripts/local-chain.sh` starts gnodev on `127.0.0.1:26657` with chain id `dev` and the disposable account `g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p`. The key stays in the WSL home `.velport-keys`. It is not in this repository.

The run on 2026-12-05 included the packages and calls in `docs/TEST_RESULTS.md`. Querying the same RPC returned the project owner, the campaign commitment, the receipt, and token supply 1025. Stopping gnodev and starting it again did not keep those packages.

## Onyx

Deployed on 2026-12-05 by `g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54`. The GNS purchase is [309989cc9842d3e6cbc3b56a9c6342df3c6099114af64f547df4a39a8e6646d9](https://gnoscan.io/transactions/details?chainId=onyx-1&txhash=309989cc9842d3e6cbc3b56a9c6342df3c6099114af64f547df4a39a8e6646d9) at height 1638803. After that transaction the account held 128063199 GNS base units and 264044106 ugnot. The pool is not created yet.

| Package | Hash | Height |
| --- | --- | --- |
| portregistry | `61bb373e1f6b28a85f7359fd8ebbc5da1c3605e1413993e52fd50ed78b3febaa` | 1638818 |
| portcampaign | `707005aa7a8860f24be5e0ca7aa20b1b1023639910b4c6a8264e34753dc90191` | 1638820 |
| portreceipts | `e1558bca8421a1c894be613e620341f6c93684bdd3b799cc957bd027c85e5991` | 1638822 |
| sampletoken | `6284ffa8e4a741f2ee6824fc57b3f44820858fa7ba0e22d08f808757e76e4883` | 1638824 |
| vesting_math | `95cc364a1fc79b784145cef89c8b8e672f6d5523ecc6d9d3bde965fad0f3da4a` | 1638827 |
| distribution | `9983a85f5da3c396451aa891a516bbb996fefb6a6bfbfe0ee688b12a9f142f46` | 1638829 |

Public reads: registry, campaign, receipts, and VPTS `Render` succeed. `vesting_math.Vested` returns a value. VPTS supply is 1000 base units and the symbol is `VPTS`.

## Onyx status before this deploy

Not deployed at the start of the session.

| Item | Value |
| --- | --- |
| Chain | `onyx-1` |
| RPC | `https://rpc.onyx.testnets.gno.land:443` |
| Explorer | `https://onyx.testnets.gno.land` |
| Faucet | `https://faucet.onyx.testnets.gno.land` |
| Signer that matches the package paths | `g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p` |

The faucet asks for hCaptcha. No Onyx transaction hash exists. Do not send mainnet funds.

## Application hosts

No public URL was created. No Vercel, Railway, or Render credential was available, and no paid resource was created.

When a host is authorized:

- Web: the Next app, including `/embed/widget` and `/sign`.
- API: `DATABASE_URL` is required when `NODE_ENV=production`. `VELPORT_STORE=memory` is refused in production.
- Worker: separate from the web process, using the same database.
- Widget demo: a second origin that loads `/sdk/v1/velport.js`.
- Mainnet execution stays off. `VELPORT_DISABLE_EXECUTION=1` stops new preparation.

Health is `GET /v1/health`.
