import { GNOSWAP, ONYX_ASSETS, WUGNOT } from "@velport/config";

export interface Hop {
  readonly tokenIn: string;
  readonly tokenOut: string;
  readonly fee: number;
}

const TOKEN_KEY = /^gno\.land\/r\/[a-z0-9][a-z0-9_/-]*\.[A-Za-z0-9_-]{1,11}$/;

export function packagePathFromTokenKey(tokenKey: string): string {
  assertTokenKey(tokenKey);
  return tokenKey.slice(0, tokenKey.lastIndexOf("."));
}

export function assertTokenKey(value: string): void {
  if (value === "ugnot" || value.endsWith(".ugnot")) {
    throw new Error("Router swaps do not accept native ugnot. Wrap it to wugnot first.");
  }
  if (!TOKEN_KEY.test(value)) {
    throw new Error("GnoSwap token keys look like gno.land/r/<namespace>/<pkg>.<SYMBOL>.");
  }
}

export function singleHopRoute(tokenIn: string, tokenOut: string, fee: number): string {
  assertTokenKey(tokenIn);
  assertTokenKey(tokenOut);
  if (!Number.isInteger(fee) || fee <= 0 || fee > 1_000_000) {
    throw new Error("Fee tier must be a positive integer.");
  }
  return `${tokenIn}:${tokenOut}:${fee}`;
}

export function multiHopRoute(hops: readonly Hop[]): string {
  if (hops.length < 1 || hops.length > GNOSWAP.maxHops) {
    throw new Error(`A route must contain 1 to ${GNOSWAP.maxHops} hops.`);
  }
  return hops
    .map((hop, index) => {
      if (index > 0 && hop.tokenIn !== hops[index - 1]?.tokenOut) {
        throw new Error("Multi-hop routes must be continuous.");
      }
      return singleHopRoute(hop.tokenIn, hop.tokenOut, hop.fee);
    })
    .join("*POOL*");
}

// Reviewed Onyx assets with indexed 0.3% wugnot pools. DrySwapRoute must
// confirm the complete route for the current amount before it can be used.
// Never accept a client-provided path or infer a pool from a token symbol.
export function verifiedTwoHop(tokenIn: string, tokenOut: string): Hop[] | null {
  const paired = (key: string) => key !== WUGNOT.tokenKey && ONYX_ASSETS.some(asset => asset.swap && asset.key === key);
  if (tokenIn === tokenOut || !paired(tokenIn) || !paired(tokenOut)) return null;
  return [
    { tokenIn, tokenOut: WUGNOT.tokenKey, fee: 3000 },
    { tokenIn: WUGNOT.tokenKey, tokenOut, fee: 3000 },
  ];
}

export function canonicalPoolPath(tokenA: string, tokenB: string, fee: number): { token0: string; token1: string; zeroForOne: boolean; poolPath: string } {
  assertTokenKey(tokenA);
  assertTokenKey(tokenB);
  const zeroForOne = tokenA < tokenB;
  const token0 = zeroForOne ? tokenA : tokenB;
  const token1 = zeroForOne ? tokenB : tokenA;
  return {
    token0,
    token1,
    zeroForOne,
    poolPath: `${token0}:${token1}:${fee}`,
  };
}

export function sqrtLimitForDirection(zeroForOne: boolean): string {
  const min = BigInt(GNOSWAP.minSqrtRatioX96);
  const max = BigInt(GNOSWAP.maxSqrtRatioX96);
  return zeroForOne ? (min + 1n).toString() : (max - 1n).toString();
}
