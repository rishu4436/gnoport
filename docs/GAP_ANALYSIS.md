# Gap analysis

Compared with the public-testnet milestone on 2026-12-05.

| Requirement | Status |
| --- | --- |
| Native tests | Passing locally and in CI, including vpts registration. |
| Onyx realm deployment and public tx hashes | Done for the seven packages, VPTS registration, pool creation, liquidity, and the CLI customer swap. Hashes are in `docs/DEPLOYMENT.md`. |
| Pool creation versus position mint | Both included on Onyx. The position approves the pool realm. |
| CLI purchase versus browser purchase | The customer swap was gnokey. It is not an external widget purchase. |
| Intent confirmation | A successful hash is not enough. The body must match the saved calls, and the hash is counted once. |
| Genuine Adena SignArbitrary | Not captured. Founder deployment transactions were Adena `DoContract` broadcasts. This session did not submit a new one. |
| Charts | One real indexed VPTS/wugnot swap. No fiat price and no invented history. |
| Discover, notifications | Live package list and in-app notices for matched purchases. Webhook signing waits on `WEBHOOK_SECRET`. |
| Bridge and Jupiter | Unchanged. No funded transfer and no tradable Solana route. |
| Public deployment | Not done. No database URL for the production API. No paid resource was created. |

The operational list is `docs/IMPLEMENTATION_STATUS.md`.
