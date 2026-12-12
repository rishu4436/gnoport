import { NETWORKS } from "@velport/config";
import { gnoStatus, type StatusResult } from "./rpc.js";

export class OnyxUnavailable extends Error {
  readonly statusCode = 503;
  constructor() {
    super("Onyx is currently unavailable or syncing. Please retry in a moment.");
  }
}

type NodeStatus = StatusResult & { rpcUrl: string };

// The official "latest" alias may eventually point at a different chain.
// Validate every endpoint before using it, never forward a caller-provided URL.
export function createOnyxReader(fetchImpl: typeof fetch = fetch, now = Date.now) {
  let cache: Promise<NodeStatus[]> | undefined;
  let expires = 0;
  let highest = 0;
  async function probe(): Promise<NodeStatus[]> {
    const results = await Promise.all(NETWORKS["onyx-1"].rpc.map(async (rpcUrl) => {
      try {
        const status = await gnoStatus(rpcUrl, fetchImpl);
        const time = Date.parse(status.blockTime ?? "");
        const height = Number(status.height);
        if (status.chainId !== "onyx-1" || status.catchingUp || !Number.isSafeInteger(height) || height < 1 ||
            !Number.isFinite(time) || time < now() - 120_000 || time > now() + 60_000) return null;
        return { ...status, rpcUrl };
      } catch { return null; }
    }));
    const nodes = results.filter((node) => node !== null)
      .sort((a, b) => Number(b.height) - Number(a.height));
    highest = Math.max(highest, Number(nodes[0]?.height ?? 0));
    return nodes.filter((node) => Number(node.height) >= highest - 3);
  }

  async function ready(): Promise<NodeStatus[]> {
    if (!cache || expires <= now()) {
      expires = now() + 6_000;
      cache = probe();
    }
    const nodes = await cache;
    if (!nodes.length) throw new OnyxUnavailable();
    return nodes;
  }

  const read: typeof fetch = async (url, init) => {
    const target = new URL(String(url));
    if (target.origin !== new URL(NETWORKS["onyx-1"].rpc[0]).origin || (init?.method ?? "GET") !== "GET") {
      throw new Error("Expected an Onyx read.");
    }
    for (const { rpcUrl } of await ready()) {
      try {
        const timer = AbortSignal.timeout(3500);
        const response = await fetchImpl(new URL(target.pathname + target.search, rpcUrl), {
          ...init, redirect: "error", signal: init?.signal ? AbortSignal.any([timer, init.signal]) : timer,
        });
        if (response.status < 500 && response.status !== 429) return response;
        await response.body?.cancel();
      } catch {
        if (init?.signal?.aborted) break;
      }
    }
    throw new OnyxUnavailable();
  };
  return { read, status: async () => (await ready())[0]! };
}
export const onyx = createOnyxReader();
