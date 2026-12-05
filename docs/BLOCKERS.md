# Blockers

| Blocker | What is true | What resolves it |
| --- | --- | --- |
| Adena SignArbitrary | CosmJS rejects a forged proof. No genuine Adena signature has been submitted to `POST /v1/auth/verify`. | Open `/connect` in a browser with Adena on Onyx and approve the proof. Do not send a seed phrase. |
| External widget purchase | The CLI customer swap is real and is not this test. The embed has no committed widget id. No browser completed Review purchase and Sign in Adena. | Create a project and widget, set `VELPORT_PROJECT_ID` and `VELPORT_WIDGET_ID`, open the embed on another origin, and sign 100000 base units. 1000000 base units does not fill this pool. |
| Founder reserve | On 2026-12-05 the founder account held `245470864ugnot`, sequence 13. The 100 GNOT reserve is intact. | Re-read the account before another broadcast. |
| Onyx bridge | `hlgnot` is not on Onyx. | Keep bridge reads on gnoland-1. Do not spend mainnet funds. |
| Jupiter | The verified GNOT and BUBBLE mints are not tradable against USDC or SOL. | Leave the Solana swap step unavailable. |
| Public hosting | Vercel CLI is logged in as rishu4436. No `DATABASE_URL` is available for a public API, and production refuses `VELPORT_STORE=memory`. No paid database was created. | Connect an existing Postgres URL, then deploy the API, worker, web, and embed. |
| Mainnet execution | Feature flag stays off. | Do not enable it from this testnet evidence. |
| GnoSwap launchpad | `CreateProject` is administrator or governance only. | Pool creation stays on `CreatePool` and `position.Mint`. |
