# Dependency audit

2026-12-05.

`npm audit` reports 0 vulnerabilities.

What changed:

- Removed `@adena-wallet/sdk`. It pulled Web3Auth, viem, and ws findings into the runtime tree. Sign-in verification now uses `@cosmjs/amino`, `@cosmjs/crypto`, and `@cosmjs/encoding` and checks the same Adena document: chain id, signer, data, compressed secp256k1 key, low-S, and the sorted JSON sign bytes.
- Upgraded `vitest` to 5.1.2, which clears the Vitest and Tinypool critical advisories. Those were development-only.
- Upgraded `drizzle-orm` to 0.45.4 for the identifier-escaping advisory. Application SQL uses parameterized `pg` queries.
- Upgraded `next` to 16.5.0 so the bundled PostCSS is no longer the vulnerable 8.4.31 copy. `postcss` is also overridden to 8.5.34.

`esbuild`'s install script was blocked by the local install-script policy. The test runner still executed.

This is a dependency audit, not an independent security review of the realms or the wallet flow.
