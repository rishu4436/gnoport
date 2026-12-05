# Wallet integration

Gno: Adena, detected as `window.adena`. Connection uses `AddEstablish`. Transactions use `DoContract`. Ownership uses `SignArbitrary` with a server nonce, domain, and chain id. Session accounts cannot sign that proof. The server must not treat a pasted address as authentication. `@adena-wallet/sdk` is not a dependency. `POST /v1/auth/verify` checks the signature with CosmJS before it opens a session. A forged proof is rejected. A genuine Adena extension signature has not been submitted to this process yet.

`POST /v1/auth/verify` checks the proof with `verifyArbitrarySignature` from `@adena-wallet/sdk` 0.1.3 before it sets an httpOnly session cookie. A forged proof is rejected. A genuine extension signature has not been exercised in this environment. `tiny-secp256k1`'s native install script was blocked, so verification uses the library's available JavaScript fallback if the native binding is absent.

Solana: wallet-standard providers are the intended path. No private key import exists.

The embed demo is a different origin so Adena is not required to inject into the host page. The iframe is the VELPORT origin.
