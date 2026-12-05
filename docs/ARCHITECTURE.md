# Architecture

GNOPORT is one TypeScript monorepo. The web app, API, worker, and embed demo share the packages under `packages/`.

- `@gnoport/config` holds networks and verified contract manifests.
- `@gnoport/validation` parses base units with `bigint`.
- `@gnoport/gno-client` calls `vm/qeval` and `/status`.
- `@gnoport/gnoswap-adapter` quotes and builds `/vm.m_call` messages.
- `@gnoport/bridge-adapter` and `@gnoport/routing-engine` compose non-atomic routes.
- `@gnoport/transaction-engine` checks quote expiry, chain identity, and route state.
- `@gnoport/token-generator` emits the GRC20 template.
- `@gnoport/database` defines the Drizzle tables and the in-memory store used by the API.
- The API in `apps/api` is the only writer for project, widget, and link records.
- The widget loader iframes `/embed/widget` on the GNOPORT origin.

Native realms live in `contracts/gno`. They are not on a public network yet. Deploy them under the signer's address namespace.

Mainnet and testnet manifests are separate objects. A quote's chain id must match the wallet and the manifest before a message is built.
