import { EXECUTION_FEE_BPS, GNOSWAP, getNetwork } from "@velport/config";
import { gnoEval, parseQevalStrings, qevalFailed } from "@velport/gno-client";
import type { SwapQuote } from "@velport/transaction-engine";
import { applyBps, minimumReceived, parseBaseUnits } from "@velport/validation";
import { canonicalPoolPath, sqrtLimitForDirection } from "./routes.js";

export interface QuoteRequest {
  readonly chainId: string;
  readonly tokenIn: string;
  readonly tokenOut: string;
  readonly amountIn: string;
  readonly fee: number;
  readonly slippageBps: number;
  readonly nowMs?: number;
}

function quoteLiteral(value: string): string {
  if (value.includes('"') || value.includes("\\") || value.includes("\n")) {
    throw new Error("Quote arguments cannot contain quotes or newlines.");
  }
  return `"${value}"`;
}

export function drySwapExpression(tokenIn: string, tokenOut: string, fee: number, amountIn: string): string {
  parseBaseUnits(amountIn);
  const pool = canonicalPoolPath(tokenIn, tokenOut, fee);
  const limit = sqrtLimitForDirection(pool.zeroForOne);
  return `${GNOSWAP.poolPackage}.DrySwap(${quoteLiteral(pool.token0)},${quoteLiteral(pool.token1)},${fee},${pool.zeroForOne},${quoteLiteral(amountIn)},${quoteLiteral(limit)})`;
}

export function interpretDrySwap(data: string, zeroForOne: boolean): { grossOut: string } | { error: string } {
  if (qevalFailed(data)) {
    const message = data.match(/\[GNOSWAP[^\]]+\][^"]*/)?.[0] ?? "Pool simulation failed.";
    return { error: message };
  }
  const values = parseQevalStrings(data);
  if (values.length < 2) return { error: "Pool simulation did not return two amounts." };
  const input = zeroForOne ? values[0] : values[1];
  const output = zeroForOne ? values[1] : values[0];
  if (!input || !output || output === "0" || !output.startsWith("-")) {
    return { error: "Pool simulation did not return a spendable output." };
  }
  return { grossOut: output.slice(1) };
}

export async function quoteExactInSingle(
  request: QuoteRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<SwapQuote> {
  const now = request.nowMs ?? Date.now();
  const network = getNetwork(request.chainId);
  const id = `q_${now.toString(36)}_${request.amountIn}`;
  const base = {
    quoteId: id,
    chainId: request.chainId,
    inputToken: request.tokenIn,
    outputToken: request.tokenOut,
    inputAmount: request.amountIn,
    expectedOutput: "0",
    minimumOutput: "0",
    routeSteps: [],
    estimatedFees: [],
    priceImpactBps: null,
    quotedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 60_000).toISOString(),
    blockHeight: null,
    executable: false,
    source: `${GNOSWAP.poolPackage}.DrySwap plus published router fee`,
  };
  if (!network || network.rpc.length === 0) {
    return { ...base, reason: "Unknown network." };
  }
  if (!network.capabilities.gnoswapQuote) {
    return { ...base, reason: `${network.name} has no verified GnoSwap quote path.` };
  }
  let expression: string;
  try {
    expression = drySwapExpression(request.tokenIn, request.tokenOut, request.fee, request.amountIn);
  } catch (error) {
    return { ...base, reason: error instanceof Error ? error.message : "Invalid quote request." };
  }
  const evaluated = await gnoEval(network.rpc[0]!, expression, fetchImpl);
  if (!evaluated.ok) {
    return { ...base, reason: evaluated.log || "Quote simulation did not return data." };
  }
  const pool = canonicalPoolPath(request.tokenIn, request.tokenOut, request.fee);
  const interpreted = interpretDrySwap(evaluated.data, pool.zeroForOne);
  if ("error" in interpreted) return { ...base, reason: interpreted.error };
  const routerFee = applyBps(interpreted.grossOut, GNOSWAP.routerFeeBps);
  const platformFee = applyBps(routerFee.net, EXECUTION_FEE_BPS);
  const minimum = minimumReceived(platformFee.net, request.slippageBps);
  return {
    ...base,
    expectedOutput: platformFee.net,
    minimumOutput: minimum,
    routeSteps: [
      {
        chainId: request.chainId,
        protocol: "gnoswap-pool-dryswap",
        inputToken: request.tokenIn,
        outputToken: request.tokenOut,
        inputAmount: request.amountIn,
        expectedOutput: platformFee.net,
      },
    ],
    estimatedFees: [
      { label: "GnoSwap router fee", amount: routerFee.fee, token: request.tokenOut },
      { label: "VELPORT execution fee", amount: platformFee.fee, token: request.tokenOut },
    ],
    priceImpactBps: null,
    blockHeight: evaluated.height,
    executable: network.capabilities.gnoswapExecution && network.featureFlags.executionEnabled && BigInt(minimum) > 0n,
    reason: network.capabilities.gnoswapExecution
      ? "Single-hop quote from pool DrySwap, then the published 15 bps router fee. Multi-hop stays disabled until router DrySwapRoute is verified."
      : "Quote is read-only on this network.",
  };
}
