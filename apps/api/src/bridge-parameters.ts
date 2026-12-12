import { BRIDGE, NETWORKS } from "@velport/config";
import { gnoEval, gnoStatus } from "@velport/gno-client";

type Asset = keyof typeof BRIDGE.assets;

export async function queryBridgeParameters(asset: Asset, read: typeof fetch = fetch) {
  const rpc = NETWORKS[BRIDGE.chainId].rpc[0];
  const status = await gnoStatus(rpc, read);
  const age = Date.now() - Date.parse(status.blockTime ?? "");
  if (status.chainId !== BRIDGE.chainId || status.catchingUp || !Number.isFinite(age) ||
      age > 120_000 || age < -60_000 || !/^[1-9]\d*$/.test(status.height)) {
    throw new Error("Mainnet status unavailable.");
  }
  const lock = asset === "GNOT" ? BRIDGE.gnotLock : BRIDGE.bubbleLock;
  async function parameter(name: "Fee" | "Minimum" | "Maximum" | "Domain") {
    const result = await gnoEval(rpc, lock + "." + name + "()", read);
    const match = /^\((\d+) (int64|uint32)\)$/.exec(result.data.trim());
    if (!result.ok || !match?.[1] || match[2] !== (name === "Domain" ? "uint32" : "int64")) {
      throw new Error("Unexpected bridge parameter.");
    }
    return match[1];
  }
  const [fee, minimum, maximum, domain] = await Promise.all([
    parameter("Fee"), parameter("Minimum"), parameter("Maximum"), parameter("Domain"),
  ]);
  if (Number(domain) !== BRIDGE.hyperlaneDomain || BigInt(minimum) < 1n || BigInt(minimum) > BigInt(maximum)) {
    throw new Error("Unverified Solana bridge route.");
  }
  return { asset, chainId: BRIDGE.chainId, decimals: BRIDGE.assets[asset].decimals, fee, minimum, maximum,
    checkedAt: Date.now(), executable: false };
}

// Coalesce concurrent reads, never serve stale fees after an RPC failure.
const cache = new Map<Asset, { expires: number; result: ReturnType<typeof queryBridgeParameters> }>();
export function readBridgeParameters(asset: Asset) {
  const cached = cache.get(asset);
  if (cached && cached.expires > Date.now()) return cached.result;
  const result = queryBridgeParameters(asset).catch(error => {
    cache.delete(asset);
    throw error;
  });
  cache.set(asset, { expires: Date.now() + 20_000, result });
  return result;
}
