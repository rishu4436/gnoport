import { getNetwork } from "@velport/config";
import { onyx } from "@velport/gno-client";
import { ONYX_RPC, VPTS_POOL_HEIGHT, VPTS_TOKEN } from "./onyx-deploy.js";

export interface TradeCandle {
  blockHeight: number;
  hash: string;
  amountIn: string;
  amountOut: string;
  outputPerToken: string;
}

interface IndexedCall {
  func?: string;
  args?: string[] | null;
}

interface IndexedTx {
  hash?: string;
  block_height?: number;
  messages?: { value?: IndexedCall }[];
  response?: { data?: string; error?: string };
}

export function parseSwapAmounts(data: string): { amountIn: string; amountOut: string } | null {
  const amounts = [...data.matchAll(/\("([0-9]+)" string\)/g)].map((match) => match[1] ?? "");
  const amountIn = amounts[0];
  const amountOut = amounts[1];
  if (!amountIn || !amountOut || amountIn === "0") return null;
  return { amountIn, amountOut };
}

export function outputPerToken(amountIn: string, amountOut: string): string {
  return ((BigInt(amountOut) * 1_000_000n) / BigInt(amountIn)).toString();
}

export function candleFromRow(row: IndexedTx, tokenIn: string, tokenOut: string): TradeCandle | null {
  const call = row.messages?.map((message) => message.value).find((value) => (value?.func === "ExactInSingleSwapRoute" || value?.func === "ExactInSwapRoute") && value.args?.[0] === tokenIn && value.args?.[1] === tokenOut);
  if (!call || !row.hash || !row.block_height || row.response?.error) return null;
  const amounts = parseSwapAmounts(row.response?.data ?? "");
  if (!amounts) return null;
  return {
    blockHeight: row.block_height,
    hash: row.hash.includes("=") ? Buffer.from(row.hash, "base64").toString("hex") : row.hash,
    amountIn: amounts.amountIn,
    amountOut: amounts.amountOut,
    outputPerToken: outputPerToken(amounts.amountIn, amounts.amountOut),
  };
}

function indexerQueryUrl(indexer: string): string {
  const base = indexer.replace(/\/$/, "");
  return base.endsWith("/query") ? base : `${base}/query`;
}

export async function loadTradeCandles(input: {
  chainId: string;
  tokenIn: string;
  tokenOut: string;
  fetchImpl?: typeof fetch;
}): Promise<{ candles: TradeCandle[]; available: boolean; partial: boolean; reason: string; source: string }> {
  const network = getNetwork(input.chainId);
  if (!network?.indexer) {
    return { candles: [], available: false, partial: false, reason: "This network has no indexer configured.", source: "" };
  }
  const fetchImpl = input.fetchImpl ?? fetch;
  const source = indexerQueryUrl(network.indexer);
  const query = `query($height: Int!) {
    latestBlockHeight
    getTransactions(where: { _and: [ { block_height: { gt: $height } }, { success: { eq: true } } ] }, limit: 40) {
      hash
      block_height
      messages { value { ... on MsgCall { func args } } }
      response { data error }
    }
  }`;
  if (input.chainId !== "onyx-1" || input.tokenOut !== VPTS_TOKEN || input.tokenIn !== "gno.land/r/gnoland/wugnot.wugnot") {
    return { candles: [], available: false, partial: false, reason: "No indexed window is configured for this pair. An empty series is not a flat price.", source };
  }
  const candles: TradeCandle[] = [];
  let cursor = VPTS_POOL_HEIGHT - 1;
  let latest = 0;
  let partial = false;
  const deadline = AbortSignal.timeout(7500);
  try {
    for (let page = 0; page < 15; page += 1) {
      const response = await fetchImpl(source, {
        method: "POST", signal: deadline,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query, variables: { height: cursor } }),
      });
      if (!response.ok) {
        return { candles, available: false, partial: false, reason: `Indexer HTTP ${response.status}.`, source };
      }
      const body = (await response.json()) as { data?: { latestBlockHeight?: number; getTransactions?: IndexedTx[] | null }; errors?: { message?: string }[] };
      if (body.errors?.length) {
        return { candles, available: false, partial: false, reason: body.errors[0]?.message || "Indexer query failed.", source };
      }
      latest = body.data?.latestBlockHeight ?? latest;
      const rows = body.data?.getTransactions ?? [];
      if (rows.length === 0) break;
      for (const row of rows) {
        const candle = candleFromRow(row, input.tokenIn, input.tokenOut);
        if (candle) candles.push(candle);
      }
      const next = rows.reduce((max, row) => Math.max(max, row.block_height ?? 0), cursor);
      if (next <= cursor) break;
      cursor = next;
      if (latest > 0 && cursor >= latest) break;
      if (page === 14 && latest > cursor) partial = true;
    }
  } catch (error) {
    return { candles, available: false, partial: false, reason: error instanceof Error ? error.message : "Indexer request failed.", source };
  }
  return {
    candles,
    available: candles.length > 0,
    partial,
    reason: candles.length > 0
      ? "Candles are output base units per 1,000,000 input base units, taken from indexed GnoSwap exact-input results. This is not a fiat price."
      : "The indexer window contained no exact-input swap result for this pair.",
    source,
  };
}

// Only used after the intent has matched the submitted transaction on Onyx.
export async function readSwapResult(hash: string, terms: {amountIn:string;minimumOutput:string}, read = onyx.read) {
  if (!/^[0-9a-f]{64}$/i.test(hash)) return null;
  const response = await read(ONYX_RPC + "/tx?hash=0x" + hash);
  if (!response.ok) return null;
  const body = await response.json() as {result?:{tx_result?:{ResponseBase?:{Data?:string; Error?:unknown}}}};
  const base = body.result?.tx_result?.ResponseBase;
  if (!base?.Data || base.Error) return null;
  const data = Buffer.from(base.Data, "base64").toString("utf8");
  const amounts = parseSwapAmounts(data);
  if (amounts?.amountIn !== terms.amountIn || BigInt(amounts.amountOut) < BigInt(terms.minimumOutput)) return null;
  return amounts.amountOut;
}
