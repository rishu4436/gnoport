# Blockers

Updated December 12, 2026. The [public Onyx pilot](https://velport-production.up.railway.app) is deployed on Railway.

| Blocker | What is true | What resolves it |
| --- | --- | --- |
| Mainnet eligibility | The organizer requires the build on mainnet. The original address returned no mainnet account at 11:17 UTC. The Onyx GPAS checker warned that earlier passes could be stale. | Confirm the BUIDL and screening status. Follow [the deadlines and wallet checklist](MAINNET.md). |
| Onyx availability | Both official RPC URLs were unavailable or syncing during the pilot check. A public 0.1 GNOT quote returned HTTP 503. | Check [node status](https://velport-production.up.railway.app/api/v1/networks/onyx-1/status) and repeat a fresh router quote when synchronized. |
| Adena SignArbitrary | CosmJS rejects a forged proof. No genuine Adena signature has been submitted to `POST /v1/auth/verify`. | Open `/connect` in a browser with Adena on Onyx and approve the proof. Do not send a seed phrase. |
| External widget purchase | A two-origin Chromium test passed with a simulated wallet and quote. The recorded chain purchase used gnokey. | [Configure the host](SDK.md#test-an-external-origin), open a small quote and approve with a separate Onyx wallet. Verify the receipt, balance delta and attribution. |
| Founder reserve | On 2026-12-05 the founder account held `245470864ugnot`, sequence 13. The 100 GNOT reserve is intact. | Re-read the account before another broadcast. |
| Onyx bridge | `hlgnot` is not on Onyx. | Keep bridge reads on gnoland-1. Do not spend mainnet funds. |
| Jupiter | The verified GNOT and BUBBLE mints are not tradable against USDC or SOL. | Leave the Solana swap step unavailable. |
| Mainnet execution | Feature flag stays off. | Do not enable it from this testnet evidence. |
| GnoSwap launchpad | `CreateProject` is administrator or governance only. | Pool creation stays on `CreatePool` and `position.Mint`. |
