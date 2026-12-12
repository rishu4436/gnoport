import { EXECUTION_FEE_BPS, GNOSWAP, getNetwork } from "@velport/config";
import { OnyxUnavailable, gnoEval, parseQevalStrings, qevalFailed } from "@velport/gno-client";
import type { SwapQuote } from "@velport/transaction-engine";
import { applyBps, minimumReceived, parseBaseUnits } from "@velport/validation";
import { canonicalPoolPath, multiHopRoute, singleHopRoute, sqrtLimitForDirection, verifiedTwoHop, type Hop } from "./routes.js";

export interface QuoteRequest {
  readonly chainId: string;
  readonly tokenIn: string;
  readonly tokenOut: string;
  readonly amountIn: string;
  readonly fee: number;
  readonly autoRoute?: boolean;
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

export function drySwapRouteExpressionFor(tokenIn: string, tokenOut: string, amountIn: string, route: string): string {
  parseBaseUnits(amountIn);
  if (!route.includes(":") || route.includes('"') || route.includes("\\") || route.includes("\n")) {
    throw new Error("Route string is not usable.");
  }
  return `${GNOSWAP.routerPackage}.DrySwapRoute(${quoteLiteral(tokenIn)},${quoteLiteral(tokenOut)},${quoteLiteral(amountIn)},"EXACT_IN",${quoteLiteral(route)},"100","0")`;
}

export function drySwapRouteExpression(tokenIn: string, tokenOut: string, fee: number, amountIn: string): string {
  return drySwapRouteExpressionFor(tokenIn, tokenOut, amountIn, singleHopRoute(tokenIn, tokenOut, fee));
}

export function decimalsExpression(tokenKey: string): string {
  const slash = tokenKey.lastIndexOf(".");
  if (slash <= 0) throw new Error("Token key is missing a package path.");
  return `${tokenKey.slice(0, slash)}.GetDecimals()`;
}

export function interpretDecimals(data: string): { decimals: number } | { error: string } {
  if (qevalFailed(data) || data.includes("not declared") || data.includes("Error")) {
    return { error: "GetDecimals is not declared on this token." };
  }
  const match = /\((\d+) int\)/.exec(data);
  if (!match?.[1]) return { error: "GetDecimals did not return an integer." };
  return { decimals: Number(match[1]) };
}

export function interpretRouterDrySwap(data: string): { amountIn: string; amountOut: string } | { error: string } {
  if (qevalFailed(data)) {
    const message = data.match(/\[GNOSWAP[^\]]+\][^"]*/)?.[0] ?? "Router simulation failed.";
    return { error: message };
  }
  const values = parseQevalStrings(data);
  const amountIn = values[0];
  const amountOut = values[1];
  if (!amountIn || !amountOut || !/^[1-9]\d*$/.test(amountOut)) {
    return { error: "Router simulation did not return a positive output." };
  }
  return { amountIn, amountOut };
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

// Compare gross pool output to the pre-swap Q64.96 spot rate after the pool fee.
// Both sides use base units. Invert the ratio for token1 -> token0.
export function poolImpactBps(sqrtPrice: string, zeroForOne: boolean, amountIn: string, grossOut: string, fee: number) {
  if (!/^[1-9]\d{0,48}$/.test(sqrtPrice)) return null;
  const square = BigInt(sqrtPrice) ** 2n;
  const one = 1n << 192n;
  const expected = BigInt(amountIn) * BigInt(1_000_000 - fee) * (zeroForOne ? square : one);
  const actual = BigInt(grossOut) * 1_000_000n * (zeroForOne ? one : square);
  if (expected <= 0n || actual > expected) return null;
  return Number(((expected - actual)*10_000n + expected/2n) / expected);
}

async function quotePath(
  request: QuoteRequest & { hops?: readonly Hop[] },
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
    source: `${GNOSWAP.routerPackage}.DrySwapRoute`,
  };
  if (!network || network.rpc.length === 0) {
    return { ...base, reason: "Unknown network." };
  }
  if (!network.capabilities.gnoswapQuote) {
    return { ...base, reason: `${network.name} has no verified GnoSwap quote path.` };
  }
  let expression: string;
  let route: string;
  const hops = request.hops;
  try {
    if (hops && (hops[0]?.tokenIn !== request.tokenIn || hops.at(-1)?.tokenOut !== request.tokenOut)) {
      return { ...base, reason: "The route does not connect the requested tokens." };
    }
    route = hops ? multiHopRoute(hops) : singleHopRoute(request.tokenIn, request.tokenOut, request.fee);
    expression = drySwapRouteExpressionFor(request.tokenIn, request.tokenOut, request.amountIn, route);
  } catch (error) {
    return { ...base, reason: error instanceof Error ? error.message : "Invalid quote request." };
  }
  const evaluated = await gnoEval(network.rpc[0]!, expression, fetchImpl);
  if (!evaluated.ok) {
    return { ...base, reason: evaluated.log || "Router simulation did not return data." };
  }
  const interpreted = interpretRouterDrySwap(evaluated.data);
  if ("error" in interpreted) return { ...base, reason: interpreted.error };
  if (interpreted.amountIn !== request.amountIn) return { ...base, reason: "This pool cannot fill the full amount. Try a smaller amount." };
  const platformFee = applyBps(interpreted.amountOut, EXECUTION_FEE_BPS);
  const minimum = minimumReceived(platformFee.net, request.slippageBps);
  if (request.tokenIn === request.tokenOut) {
    return { ...base, expectedOutput: platformFee.net, minimumOutput: minimum, reason: "A purchase cannot start and end on the same token." };
  }
  const verified = verifiedTwoHop(request.tokenIn, request.tokenOut);
  if (hops && (request.chainId !== "onyx-1" || !verified || multiHopRoute(verified) !== route)) {
    return { ...base, expectedOutput: platformFee.net, minimumOutput: minimum, reason: "This path is read-only." };
  }
  let observedRouterFee: string | undefined;
  let priceImpactBps: number | null = null;
  if (!hops) {
    try {
      const pool = canonicalPoolPath(request.tokenIn, request.tokenOut, request.fee);
      const [poolEval, spot] = await Promise.all([
        gnoEval(network.rpc[0]!, drySwapExpression(request.tokenIn, request.tokenOut, request.fee, request.amountIn), fetchImpl),
        gnoEval(network.rpc[0]!, GNOSWAP.poolPackage + ".GetSlot0SqrtPriceX96(" + quoteLiteral(pool.poolPath) + ")", fetchImpl).catch(() => null),
      ]);
      if (poolEval.ok) {
        const poolResult = interpretDrySwap(poolEval.data, pool.zeroForOne);
        if (!("error" in poolResult)) {
          const gross = BigInt(poolResult.grossOut);
          const net = BigInt(interpreted.amountOut);
          if (gross >= net) observedRouterFee = (gross - net).toString();
          if (spot?.ok && !qevalFailed(spot.data)) {
            priceImpactBps = poolImpactBps(parseQevalStrings(spot.data)[0] ?? "", pool.zeroForOne, request.amountIn, poolResult.grossOut, request.fee);
          }
        }
      }
    } catch {
      // The router result remains valid when the optional pool comparison is unavailable.
    }
  }
  return {
    ...base,
    expectedOutput: platformFee.net,
    minimumOutput: minimum,
    // Only the end-to-end output is known. Do not invent amounts for intermediate hops.
    routing: { checked: 1, routes: [{ route, fee: hops?.[0]?.fee ?? request.fee, expectedOutput: platformFee.net }] },
    routeSteps: [
      {
        chainId: request.chainId,
        protocol: "gnoswap-router-dryswaproute",
        inputToken: request.tokenIn,
        outputToken: request.tokenOut,
        inputAmount: request.amountIn,
        expectedOutput: platformFee.net,
      },
    ],
    estimatedFees: [
      ...(observedRouterFee === undefined ? [] : [{ label: "GnoSwap router fee observed against pool DrySwap", amount: observedRouterFee, token: request.tokenOut }]),
      { label: "VELPORT execution fee", amount: platformFee.fee, token: request.tokenOut },
    ],
    priceImpactBps,
    blockHeight: evaluated.height,
    executable: network.capabilities.gnoswapExecution && network.featureFlags.executionEnabled && BigInt(minimum) > 0n,
    reason: network.capabilities.gnoswapExecution
      ? "Output comes from GnoSwap router DrySwapRoute."
      : "Quote is read-only on this network.",
  };
}

export function quoteExactInSingle(request: QuoteRequest, fetchImpl: typeof fetch = fetch) {
  return quotePath({ ...request, hops: undefined }, fetchImpl);
}

export function quoteExactInRoute(request: QuoteRequest & { hops: readonly Hop[] }, fetchImpl: typeof fetch = fetch) {
  return quotePath(request, fetchImpl);
}

/** Rank whole-amount Onyx simulations by net token output, before network gas. */
export async function quoteBestOnyx(request: QuoteRequest, fetchImpl: typeof fetch = fetch): Promise<SwapQuote> {
  if (request.chainId !== "onyx-1") throw new Error("Automatic routing is available on Onyx only.");
  if (request.tokenIn === request.tokenOut) throw new Error("Select two different tokens.");
  if (parseBaseUnits(request.amountIn) < 1n) throw new Error("Enter a positive amount.");
  if (!Number.isInteger(request.slippageBps) || request.slippageBps < 0 || request.slippageBps > 1000) {
    throw new Error("Slippage must be between 0 and 1000 basis points.");
  }
  const start = Date.now();
  const shared = { ...request, nowMs: request.nowMs ?? start };
  const candidates = GNOSWAP.feeTiers.map(fee => quoteExactInSingle({ ...shared, fee }, fetchImpl));
  const hops = verifiedTwoHop(request.tokenIn, request.tokenOut);
  if (hops) candidates.push(quoteExactInRoute({ ...shared, hops }, fetchImpl));
  const results = await Promise.allSettled(candidates);
  const now = shared.nowMs + (Date.now() - start);
  // Stable sort gives direct paths priority when token amounts are equal.
  const valid = results.flatMap(result => result.status === "fulfilled" && result.value.executable &&
    Date.parse(result.value.expiresAt) > now ? [result.value] : [])
    .sort((a, b) => {
      const x = BigInt(a.expectedOutput);
      const y = BigInt(b.expectedOutput);
      return x > y ? -1 : x < y ? 1 : 0;
    });
  const best = valid[0];
  if (!best) {
    if (results.some(result => result.status === "rejected" && result.reason instanceof OnyxUnavailable)) throw new OnyxUnavailable();
    const fallback = results.find(result => result.status === "fulfilled");
    if (!fallback) throw new Error("Could not reach the GnoSwap router.");
    const limited = results.some(result => result.status === "fulfilled" &&
      /partial fill|insufficient liquidity|cannot fill the full amount/i.test(result.value.reason));
    return {
      ...fallback.value,
      executable: false,
      reason: limited
        ? "No route has enough liquidity for the full amount. Try a smaller swap."
        : "No available GnoSwap route could fill this amount. Try a different amount or pair.",
    };
  }
  return {
    ...best,
    routing: { checked: candidates.length, routes: valid.flatMap(quote => quote.routing!.routes) },
  };
}
