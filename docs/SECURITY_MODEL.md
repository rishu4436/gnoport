# Security model

Users keep their keys. VELPORT prepares messages and asks the wallet to sign them.

Chain id, package path, and token key are taken from the server-side manifest and the stored quote, not from an embedded page's postMessage.

Quotes expire after 60 seconds. Minimum output is set before the wallet opens. A known transaction hash is not replaced.

Webhook delivery rejects private hosts. Analytics ignore local and demo environments. Risk findings are individual observations and include a disclaimer that they are not a safety certificate.

The emergency switch stops new preparation. It cannot seize tokens.

Builder permissions use the wallet address and network from an expiring, server-verified Adena session. Challenges are one-time and the verifier expects the exact server-issued message.
