import { getNetwork } from "@velport/config";
import { gnoStatus, readTransaction } from "@velport/gno-client";

export interface TrackedTx {
  chainId: string;
  hash: string;
  status: "submitted" | "confirmed" | "failed" | "unknown";
}

export async function refreshTransaction(tx: TrackedTx, fetchImpl: typeof fetch = fetch): Promise<TrackedTx> {
  const network = getNetwork(tx.chainId);
  if (!network || network.rpc.length === 0) return { ...tx, status: "unknown" };
  const status = await readTransaction(network.rpc[0]!, tx.hash, fetchImpl);
  return { ...tx, status };
}

async function main() {
  const networkId = process.env.VELPORT_NETWORK || process.env.GNOPORT_NETWORK || "onyx-1";
  const network = getNetwork(networkId);
  if (!network) throw new Error(`Unknown network ${networkId}.`);
  const status = await gnoStatus(network.rpc[0]!);
  console.log(JSON.stringify({ worker: "velport", chainId: status.chainId, height: status.height, note: "Submitted hashes stay submitted until the tx endpoint returns code 0." }));
}

if (process.argv[1]?.includes("index.ts")) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
