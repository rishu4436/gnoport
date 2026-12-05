# Networks

See `packages/config/src/networks.ts`.

| ID | Chain ID | Execution |
| --- | --- | --- |
| gnoland-1 | gnoland-1 | Read-only. Sending flag off. |
| onyx-1 | onyx-1 | Quote and testnet signing allowed. No bridge package. |
| gno-local | dev | Local only. |
| solana-mainnet | solana-mainnet | Reads and Jupiter quotes. Sending flag off. |
| solana-devnet | solana-devnet | No official bridge deployment was found. |

A wallet on one chain cannot be given a transaction built from another chain's manifest.
