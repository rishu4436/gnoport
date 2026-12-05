# Operations

- Logs from the API should avoid request bodies that contain signatures.
- `VELPORT_DISABLE_EXECUTION=1` stops new preparation.
- The worker reads chain status through `readTransaction`. Onyx often omits a numeric code and reports `success:true` in the log. A hash is counted only when that result succeeds and the transaction body matches the saved calls.
- Backups apply once Postgres is connected. The memory store is lost on restart.
- Provider health is the network status route. If it returns 503, the interface should show the outage rather than cached prices.
