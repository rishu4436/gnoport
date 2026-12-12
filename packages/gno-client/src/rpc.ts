import { getNetwork } from "@velport/config";

export interface EvalResult {
  readonly ok: boolean;
  readonly data: string;
  readonly log: string;
  readonly height: string | null;
}

export interface StatusResult {
  readonly chainId: string;
  readonly height: string;
  readonly catchingUp: boolean;
  readonly blockTime?: string;
}

interface AbciResponse {
  result?: {
    response?: {
      ResponseBase?: {
        Error?: { value?: string } | null;
        Data?: string | null;
        Log?: string;
      };
      Height?: string;
    };
  };
}

export async function gnoEval(rpc: string, expression: string, fetchImpl: typeof fetch = fetch): Promise<EvalResult> {
  const data = Buffer.from(expression, "utf8").toString("hex");
  const url = `${rpc.replace(/\/$/, "")}/abci_query?path=%22vm/qeval%22&data=0x${data}`;
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(11_000) });
  if (!response.ok) {
    return { ok: false, data: "", log: `RPC HTTP ${response.status}`, height: null };
  }
  const body = (await response.json()) as AbciResponse;
  const base = body.result?.response?.ResponseBase;
  const decoded = base?.Data ? Buffer.from(base.Data, "base64").toString("utf8") : "";
  const errorValue = base?.Error?.value ?? "";
  const log = base?.Log ?? "";
  const failed = Boolean(errorValue) || log.includes("Error =");
  return {
    ok: !failed && decoded.length > 0,
    data: decoded,
    log: errorValue || log,
    height: body.result?.response?.Height ?? null,
  };
}

export function parseQevalStrings(data: string): string[] {
  return [...data.matchAll(/\("([^"]*)" string\)/g)].map((match) => match[1] ?? "");
}

export function qevalFailed(data: string): boolean {
  return data.includes("errMsg") || data.includes("[GNOSWAP-");
}

export async function gnoStatus(rpc: string, fetchImpl: typeof fetch = fetch): Promise<StatusResult> {
  const response = await fetchImpl(`${rpc.replace(/\/$/, "")}/status`, { signal: AbortSignal.timeout(3200), redirect: "error" });
  if (!response.ok) throw new Error(`Status request failed with HTTP ${response.status}.`);
  const body = (await response.json()) as {
    result?: { node_info?: { network?: string }; sync_info?: { latest_block_height?: string; latest_block_time?: string; catching_up?: boolean } };
  };
  const chainId = body.result?.node_info?.network;
  const height = body.result?.sync_info?.latest_block_height;
  if (!chainId || !height) throw new Error("Status response did not include a chain id and height.");
  return { chainId, height, blockTime: body.result?.sync_info?.latest_block_time, catchingUp: body.result?.sync_info?.catching_up !== false };
}

export async function readTransaction(rpc: string, hash: string, fetchImpl: typeof fetch = fetch): Promise<"submitted" | "confirmed" | "failed" | "unknown"> {
  const bare = hash.startsWith("0x") ? hash.slice(2) : hash;
  if (!/^[0-9a-fA-F]{64}$/.test(bare)) return "unknown";
  const response = await fetchImpl(`${rpc.replace(/\/$/, "")}/tx?hash=0x${bare}`);
  if (response.status === 404) return "submitted";
  if (!response.ok) return "unknown";
  const body = (await response.json()) as {
    result?: { tx_result?: { code?: number; ResponseBase?: { Error?: unknown; Log?: string } } };
    error?: { message?: string };
  };
  if (body.error) return "unknown";
  const result = body.result?.tx_result;
  if (!result) return "unknown";
  if (result.code === 0) return "confirmed";
  if (typeof result.code === "number") return "failed";
  const log = result.ResponseBase?.Log ?? "";
  if (result.ResponseBase?.Error) return "failed";
  if (log.includes("success:false")) return "failed";
  if (log.includes("success:true")) return "confirmed";
  return "unknown";
}

export async function readTransactionBody(rpc: string, hash: string, fetchImpl: typeof fetch = fetch): Promise<Uint8Array | null> {
  const bare = hash.startsWith("0x") ? hash.slice(2) : hash;
  if (!/^[0-9a-fA-F]{64}$/.test(bare)) return null;
  const response = await fetchImpl(`${rpc.replace(/\/$/, "")}/tx?hash=0x${bare}`);
  if (!response.ok) return null;
  const body = (await response.json()) as { result?: { tx?: string } };
  if (!body.result?.tx) return null;
  return Buffer.from(body.result.tx, "base64");
}

export async function readNetworkStatus(networkId: string, fetchImpl: typeof fetch = fetch): Promise<StatusResult> {
  const network = getNetwork(networkId);
  if (!network || network.rpc.length === 0) throw new Error(`No RPC configured for ${networkId}.`);
  const status = await gnoStatus(network.rpc[0]!, fetchImpl);
  if (status.chainId !== network.chainId) {
    throw new Error(`RPC ${network.rpc[0]} reported ${status.chainId}, not ${network.chainId}.`);
  }
  return status;
}
