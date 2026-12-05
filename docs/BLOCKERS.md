# Blockers

| Blocker | What is true | What resolves it |
| --- | --- | --- |
| No Go or gno binary on this machine | Realm filetests are written and have not been executed. | Install the toolchain pinned to the Onyx release and run `gno test` in `contracts/gno`. |
| No funded test wallet in this session | No package was deployed and no swap was signed. | A founder connects Adena on Onyx, funds it from the faucet, and signs addpkg and the swap. |
| Bridge absent on Onyx | `hlgnot` returns package not found. | Use gnoland-1 only after an explicit funded test. Do not invent a testnet bridge. |
| Mainnet execution flag | Off by design. | Pass the wallet and security checks, then enable the flag. Do not enable it to make the interface look finished. |
| Router DrySwapRoute | Pool DrySwap was executed. The router-level dry function was not. | Capture its public signature from the proxy and compare one quote with an actual swap. |
| GnoSwap launchpad | `CreateProject` is admin or governance. | Submit a project through the operator's process. |
| Jupiter route | Client exists. A successful quote was not stored as a supported route in the registry. | Call the quote endpoint for the verified mints and record the response. |
| Postgres | Schema and compose file exist. The API uses memory. | Set `DATABASE_URL` and wire the Drizzle client. |
| Adena iframe | Not assumed to work cross-origin. | Keep signing on the top-level GNOPORT origin. |
| Hackathon name | The official rules reject a "Gno" prefix. | Choose a submission name that does not use that prefix, or accept the disqualification risk. |
| Notifications and billing | No provider credentials. | Add credentials only after the founder authorizes the accounts. |
