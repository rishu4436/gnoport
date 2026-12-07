# Operations

- `VELPORT_DISABLE_EXECUTION=1` pauses new purchase and builder preparation. Mainnet execution remains disabled.
- Fastify requires Postgres in production. The worker uses the same database and reconciles submitted hashes in batches. A wallet can close its review once submission is recorded.
- Confirmation checks chain inclusion and decodes the saved calls, arguments, caller, and intent memo. Terminal state and the project notification are recorded together.
- A signed webhook delivery is attempted when a purchase notification is recorded and `WEBHOOK_SECRET` is configured. The project’s activity feed retains the notification if delivery fails.
- Keep the web and API origins aligned. The browser uses the same-origin `/api/v1` gateway and HTTPS deployments receive secure session cookies.
- Run database backups and check the network status endpoint when the provider becomes unavailable.
