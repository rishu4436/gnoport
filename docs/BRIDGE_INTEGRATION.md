# Bridge integration

Adapter: `packages/bridge-adapter`.

Supported assets are GNOT and BUBBLE on `gnoland-1`. Parameters come from the live `Fee`, `Minimum`, `Maximum`, and `Domain` reads recorded in `docs/RESEARCH.md`.

`TransferRemote` is built only after those bounds pass. GNOT attaches `amount + fee` as `ugnot`. BUBBLE does not attach coins. The caller must approve the lock first. That approval message is not invented beyond the standard GRC20 `Approve`.

Execution is disabled. Onyx does not have the package. Solana devnet is not a bridge environment.

Trust assumptions shown in the quote:

- Gno to Solana uses the light client.
- Solana to Gno currently depends on two of three operator signers.
- Nothing in a three-leg purchase is atomic.
- VELPORT does not run a replacement signer.
