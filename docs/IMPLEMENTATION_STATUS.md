# Implementation status

## Application pilot

Updated December 12, 2026. The [public Railway pilot](https://velport-production.up.railway.app) serves Next.js, Fastify and the reconciliation worker with a shared Postgres database. The [widget guide](SDK.md) describes inline checkout, the floating button, hosted links, website permissions and transaction events.

The production build passed local cross-origin browser tests with simulated quotes, Adena and confirmation. Onyx status recovered at 11:57 UTC. A real router simulation from the rebuilt app quoted 0.095984 VPTS for 0.1 GNOT. A genuine Adena sign-in and a purchase from a second wallet on a separate site remain outstanding. Review [current blockers](BLOCKERS.md), [test results](TEST_RESULTS.md) and the [mainnet requirement](MAINNET.md).

Builder authorization uses verified wallet sessions. The workspace includes token preparation, pool and position preparation, Onyx registry and campaign calls, immediate distribution batches, analytics, team access and developer settings. Vesting schedules can be modeled and exported. Funded claim escrow is a separate contract deployment.

## Onyx deployment record

Recorded 2026-12-05 after the Onyx reads and the original confirmation fix.

| Area | Status |
| --- | --- |
| Public brand | VELPORT. Repository name unchanged. |
| Toolchain | Source-built gno v1.8.1. CI builds that tag. Local `sh scripts/ci-gno.sh` passed, including `vpts`. |
| Onyx packages | Live qeval for vpts, portregistry, portcampaign, portreceipts, sampletoken, vesting_math, and distribution. Signer `g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54`. |
| VPTS token | `gno.land/r/g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54/vpts.VPTS` is registered. Decimals 6. Supply 10000000 base units. Deployment hash `84d0932eda7b6edfcb6000dfb333878206ac50f02a8269dcc8af74f46efb6107`. |
| Pool and liquidity | CreatePool hash `4b0be134f2b0c9066b9710940f8cec63e937675d16a8403947fd139665372cc5`. Position mint hash `5301bf32b2ed9665490395165f1ad10aa4b75c1fadecc6aa2fc1019518b571ae`. Both are founder Adena broadcasts. |
| Customer purchase | CLI gnokey, not the widget. Hash `f166ac74a096a3a24fb1dfb58eb874bb81e09c8601cb20abbcd355e54e28d4f7`. 200000 wugnot in, 196211 VPTS out. |
| Charts | One indexed VPTS/wugnot swap, the CLI purchase above. The ratio is 981055 output base units per 1,000,000 input base units. No fiat price. |
| Discover and notifications | Discover lists API projects and live package qeval. A notification is stored when a matched purchase is counted. Webhook delivery is signed only when `WEBHOOK_SECRET` is set. |
| Widget | Parameter locking remains. The embed reads environment ids. No browser on another origin has completed a signed purchase. |
| Sign-in | CosmJS rejects a forged proof. A genuine Adena `SignArbitrary` proof has not been submitted. |
| Confirmation | A hash is counted only when the chain result succeeds and the body matches the saved caller, calls, arguments, and amounts. The same hash cannot be counted twice. |
| Mainnet | Execution stays off. |
| Bridge and Jupiter | Unchanged. Onyx has no `hlgnot`. Jupiter still has no tradable route for the verified mints. No mainnet spend. |
| Dependency audit | `npm audit` reports 0 vulnerabilities. |

## Acceptance scenario

The founder Adena wallet deployed the packages, created the pool, and added liquidity. A second, local key bought VPTS on Onyx. That buy was not signed in the embed or in Adena. The external widget purchase and a genuine `SignArbitrary` session are still open.
