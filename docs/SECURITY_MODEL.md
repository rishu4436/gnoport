# Security model

Users keep their keys. GNOPORT prepares messages and asks the wallet to sign them.

Chain id, package path, and token key are taken from the server-side manifest and the stored quote, not from an embedded page's postMessage.

Quotes expire after 60 seconds. Minimum output is set before the wallet opens. A known transaction hash is not replaced.

Webhook delivery rejects private hosts. Analytics ignore local and demo environments. Risk findings are individual observations and include a disclaimer that they are not a safety certificate.

The emergency switch stops new preparation. It cannot seize tokens.

Sign-in sets a session only after `@adena-wallet/sdk` accepts the Adena proof. Builder writes that still accept an address field are not yet switched over to that session, so those routes are not proof of ownership.
