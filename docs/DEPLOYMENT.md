# Deployment

Nothing in this repository has been deployed to a public host.

A cost-conscious layout is:

- Web on a static or Node host.
- API and the worker on a long-lived service. Bridge monitoring must not live only in a short serverless invocation.
- Postgres from the compose file or a managed instance the founder approves.

Do not create paid resources without authorization. Mainnet sending stays off in production until the flag is deliberately enabled.

Health is `GET /v1/health`.
