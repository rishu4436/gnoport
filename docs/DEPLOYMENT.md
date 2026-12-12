# Deployment

## Local chain

`scripts/local-chain.sh` starts gnodev on `127.0.0.1:26657` with chain id `dev` and the disposable account `g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p`. The key stays in the WSL home `.velport-keys`. It is not in this repository.

The run on 2026-12-05 included the packages and calls in `docs/TEST_RESULTS.md`. Querying the same RPC returned the project owner, the campaign commitment, the receipt, and token supply 1025. Stopping gnodev and starting it again did not keep those packages.

## Onyx

Chain `onyx-1`, RPC `https://rpc.onyx.testnets.gno.land:443`. Re-read on 2026-12-05. Founder `g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54` held `245470864ugnot`, sequence 13, and 28063199 GNS base units. The 100 GNOT reserve is intact. Do not spend mainnet funds.

Package deploys, the pool, and liquidity were signed by that founder address from the deploy page through Adena `DoContract`. The customer rows were signed by local gnokey for `g1e7539ukyrlqs955v7e4u7wg3tj6whkwarwvdex`. They are not widget purchases.

| Action | Hash | Height | How it was signed |
| --- | --- | --- | --- |
| GNS buy | `309989cc9842d3e6cbc3b56a9c6342df3c6099114af64f547df4a39a8e6646d9` | 1638803 | Adena, founder |
| portregistry | `61bb373e1f6b28a85f7359fd8ebbc5da1c3605e1413993e52fd50ed78b3febaa` | 1638818 | Adena, founder |
| portcampaign | `707005aa7a8860f24be5e0ca7aa20b1b1023639910b4c6a8264e34753dc90191` | 1638820 | Adena, founder |
| portreceipts | `e1558bca8421a1c894be613e620341f6c93684bdd3b799cc957bd027c85e5991` | 1638822 | Adena, founder |
| sampletoken | `6284ffa8e4a741f2ee6824fc57b3f44820858fa7ba0e22d08f808757e76e4883` | 1638824 | Adena, founder |
| vesting_math | `95cc364a1fc79b784145cef89c8b8e672f6d5523ecc6d9d3bde965fad0f3da4a` | 1638827 | Adena, founder |
| distribution | `9983a85f5da3c396451aa891a516bbb996fefb6a6bfbfe0ee688b12a9f142f46` | 1638829 | Adena, founder |
| VPTS realm | `84d0932eda7b6edfcb6000dfb333878206ac50f02a8269dcc8af74f46efb6107` | 1639088 | Adena, founder |
| CreatePool | `4b0be134f2b0c9066b9710940f8cec63e937675d16a8403947fd139665372cc5` | 1639153 | Adena, founder |
| position.Mint | `5301bf32b2ed9665490395165f1ad10aa4b75c1fadecc6aa2fc1019518b571ae` | 1639330 | Adena, founder |
| Customer wrap | `ca7ef752124b3bb1d6aa4645289123757e013cb7e707f5d1b153df1f01e03212` | 1639416 | gnokey |
| Customer approve | `2ad4fbb49719d38a7889208034762e4f44c9e591437af71c1e2a8c53c8eb7d07` | 1639418 | gnokey |
| Customer swap | `f166ac74a096a3a24fb1dfb58eb874bb81e09c8601cb20abbcd355e54e28d4f7` | 1639426 | gnokey |

Explorer links use `https://gnoscan.io/transactions/details?chainId=onyx-1&txhash=` plus the hash.

Registered token `gno.land/r/g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54/vpts.VPTS`. `Render` shows supply 10000000 and decimals 6. Current customer VPTS balance is 196211. Founder VPTS balance is 9600000. sampletoken supply is 500000 and is not the pool token.

Customer bank balances from `auth/accounts` at historical heights:

| Height | ugnot | Sequence |
| --- | --- | --- |
| 1639415, before the wrap | 12000000 | 0 |
| 1639425, after wrap and approve, before the swap | 10980000 | 2 |
| 1639426, after the swap | 10051700 | 3 |

The same account still holds 10051700 ugnot, 0 wugnot, and 196211 VPTS. The swap result is `("200000" string)` and `("196211" string)`. A `vm/qeval` with an old height returned the current VPTS balance, so that call is not a historical balance.

`gno.land/p/.../vesting_math.Vested(100,0,0,10,10)` returns 100. Distribution resolves `MarkClaimed`. Registry, campaign, and receipt `Render` succeed. No on-chain project, campaign, or receipt row was written.

## Application hosts

The [public pilot](https://velport-production.up.railway.app) runs on Railway with Postgres. On December 12, 2026 the deployed application source was [f6b3b5f](https://github.com/rishu4436/gnoport/commit/f6b3b5f96f53d845742ac0779fbc7f81e029c514) from the velport-onyx-pilot branch. Verify the exact release commit on Railway for each rollout. The production build uses infrastructure/docker/Dockerfile and the launcher in scripts/start-pilot.mjs.

- [Web and database health](https://velport-production.up.railway.app/api/v1/health) checks a database query. Chain availability is independent.
- [Onyx node status](https://velport-production.up.railway.app/api/v1/networks/onyx-1/status) checks chain ID, sync, height and block time. A 503 blocks fresh purchases.
- The [external embed demo](SDK.md#test-an-external-origin) uses VELPORT_WIDGET_ID, VELPORT_MODE and VELPORT_WEB_ORIGIN.
- Mainnet execution stays disabled in this pilot. See [the mainnet release checklist](MAINNET.md) for the Gnome Tavern requirement. VELPORT_DISABLE_EXECUTION=1 stops new preparation.
- Local key scripts read VELPORT_KEY_PASSPHRASE. Keep local keys and credentials out of the application environment.

## Onyx pilot packaging

The pilot stack runs the web app, Fastify API, and reconciliation worker. Set `APP_ORIGIN` to the public HTTPS origin and `DATABASE_URL` to a persistent Postgres database. The API and worker share that database. Keep the database URL in the deployment environment.

Build and start the stack with `docker compose -f infrastructure/docker/compose.pilot.yml up --build -d`. The web listener binds to server loopback. Put the HTTPS reverse proxy in front of it. The browser sends API requests through Next’s same-origin `/api/v1` route. Enable signed webhook delivery by setting `WEBHOOK_SECRET` in the API and worker.

Check `/api/v1/health` on the public web origin before creating the first project. Complete the pilot with a genuine Adena sign-in and a separate-origin purchase signed by a second Onyx wallet.

For Railway or another single-container host, `npm run start:pilot` runs the three application processes together and serves the web app on `PORT`. The API listens on loopback. Give the service the persistent `DATABASE_URL` and its HTTPS `APP_ORIGIN`, or use Railway’s generated service domain. Set `VELPORT_SEED_ONYX_DEMO=1` to add the existing Onyx VPTS demo to Discover and enable `/buy/vpts-onyx`.
