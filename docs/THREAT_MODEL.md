# Threat model

Assets at risk are the user's tokens and the founder's project record.

Relevant adversaries:

- A host site that tries to change the token or recipient after review.
- A replayed sign-in message.
- A webhook URL aimed at a private network.
- A quoted route on the wrong chain.
- A token with a live mint authority.
- A bridge message sent twice because a request timed out.
- Prompt text inside token metadata that tries to steer the assistant into signing.

Controls that exist: origin allowlists, integer amounts, chain binding, quote expiry, idempotent hashes, SSRF checks, mint disclosure in the generated template, and an assistant that cannot sign.

Controls that are not done: server-side Adena signature verification, a production database with row security, a deployed registry, and an external audit.
