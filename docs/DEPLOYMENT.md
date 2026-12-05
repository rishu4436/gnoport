# Deployment

## Local chain

`scripts/local-chain.sh` starts gnodev on `127.0.0.1:26657` with chain id `dev` and the disposable account `g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p`. The key stays in the WSL home `.velport-keys`. It is not in this repository.

The run on 2026-12-05 included the packages and calls in `docs/TEST_RESULTS.md`. Querying the same RPC returned the project owner, the campaign commitment, the receipt, and token supply 1025. Stopping gnodev and starting it again did not keep those packages.

## Onyx

Not deployed.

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
