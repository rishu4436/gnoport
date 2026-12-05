# Architecture

VELPORT is one TypeScript monorepo. The web app, API, worker, and embed demo share the packages under `packages/`.

- `@velport/config` holds networks and verified contract manifests.
- `@velport/validation` parses base units with `bigint`.
- `@velport/gno-client` calls `vm/qeval` and `/status`.
- `@velport/gnoswap-adapter` quotes and builds `/vm.m_call` messages.
- `@velport/bridge-adapter` and `@velport/routing-engine` compose non-atomic routes.
- `@velport/transaction-engine` checks quote expiry, chain identity, and route state.
- `@velport/token-generator` emits the GRC20 template.
- `@velport/database` defines the Drizzle tables and the in-memory store used by the API.
- The API in `apps/api` is the only writer for project, widget, and link records.
- The widget loader iframes `/embed/widget` on the VELPORT origin.

Native realms live in `contracts/gno`. They are not on a public network yet. Deploy them under the signer's address namespace.

Mainnet and testnet manifests are separate objects. A quote's chain id must match the wallet and the manifest before a message is built.
