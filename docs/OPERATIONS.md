# Operations

- Logs from the API should avoid request bodies that contain signatures.
- `GNOPORT_DISABLE_EXECUTION=1` stops new preparation.
- The worker prints chain status and must not mark a hash confirmed without `tx_result.code === 0`.
- Backups apply once Postgres is connected. The memory store is lost on restart.
- Provider health is the network status route. If it returns 503, the interface should show the outage rather than cached prices.
