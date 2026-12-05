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
| Adena iframe | Not assumed to work cross-origin. | Keep signing on the top-level VELPORT origin. |
| Hackathon name | The application brand is VELPORT. The repository is still named gnoport. Veilport is a different product one letter away. | Keep the repository name unless the founder authorizes a rename. Decide whether the Veilport collision matters before buying a domain. |
| Postgres process | The API connects when DATABASE_URL is set. Production refuses memory mode. A database was not running in this session, so restart survival is not yet observed. | Start Postgres from `infrastructure/docker/docker-compose.yml` and set DATABASE_URL, then restart the API and confirm the project row is still there. |
| Notifications and billing | No provider credentials. | Add credentials only after the founder authorizes the accounts. |
