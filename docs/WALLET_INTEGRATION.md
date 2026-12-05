# Wallet integration

Gno: Adena, detected as `window.adena`. Connection uses `AddEstablish`. Transactions use `DoContract`. Ownership uses `SignArbitrary` with a server nonce, domain, and chain id. Session accounts cannot sign that proof. The server must not treat a pasted address as authentication. The verify route is not finished against `@adena-wallet/sdk` in this tree. The challenge is issued. Signature verification still has to call `verifyArbitrarySignature` before a session cookie is set. Until that check exists, builder routes that take an address are explicitly not proof of ownership. See the status document.

`POST /v1/auth/verify` checks the proof with `verifyArbitrarySignature` from `@adena-wallet/sdk` 0.1.3 before it sets an httpOnly session cookie. A forged proof is rejected. A genuine extension signature has not been exercised in this environment. `tiny-secp256k1`'s native install script was blocked, so verification uses the library's available JavaScript fallback if the native binding is absent.

Solana: wallet-standard providers are the intended path. No private key import exists.

The embed demo is a different origin so Adena is not required to inject into the host page. The iframe is the VELPORT origin.
