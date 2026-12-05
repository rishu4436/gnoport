import { describe, expect, it } from "vitest";
import { gnoEval, gnoStatus } from "@velport/gno-client";
import { decimalsExpression, drySwapRouteExpressionFor, interpretDecimals, interpretRouterDrySwap, quoteExactInRoute, quoteExactInSingle } from "@velport/gnoswap-adapter";

const onyx = "https://rpc.onyx.testnets.gno.land:443";
const mainnet = "https://rpc.gno.land:443";

describe("live chain reads", () => {
  it("sees Onyx as onyx-1", async () => {
    const status = await gnoStatus(onyx);
    expect(status.chainId).toBe("onyx-1");
    expect(Number(status.height)).toBeGreaterThan(0);
  });

  it("quotes the observed WUGNOT/GNS 3000 pool on Onyx", async () => {
    const quote = await quoteExactInSingle({
      chainId: "onyx-1",
      tokenIn: "gno.land/r/gnoland/wugnot.wugnot",
      tokenOut: "gno.land/r/gnoswap/gns.GNS",
      amountIn: "1000000",
      fee: 3000,
      slippageBps: 50,
    });
    expect(quote.executable).toBe(true);
    expect(BigInt(quote.expectedOutput)).toBeGreaterThan(0n);
    expect(BigInt(quote.minimumOutput)).toBeLessThanOrEqual(BigInt(quote.expectedOutput));
    expect(quote.estimatedFees[0]?.amount).not.toBe("0");
  });

  it("reads mainnet bridge parameters and confirms the Onyx package is absent", async () => {
    const fee = await gnoEval(mainnet, "gno.land/r/g1zdaz6sypk5tdsjc2fzsqrrn4ttn8qzmnl4waqp/hlgnot.Fee()");
    expect(fee.data).toContain("5000000");
    const missing = await gnoEval(onyx, "gno.land/r/g1zdaz6sypk5tdsjc2fzsqrrn4ttn8qzmnl4waqp/hlgnot.Fee()");
    expect(missing.ok).toBe(false);
    expect(missing.log).toMatch(/not found|InvalidPkgPath/i);
  });

  it("reads a two-hop router simulation and does not treat it as a purchase", async () => {
    const wugnot = "gno.land/r/gnoland/wugnot.wugnot";
    const gns = "gno.land/r/gnoswap/gns.GNS";
    const route = `${wugnot}:${gns}:3000*POOL*${gns}:${wugnot}:3000`;
    const evaluated = await gnoEval(onyx, drySwapRouteExpressionFor(wugnot, wugnot, "1000000", route));
    expect(evaluated.ok).toBe(true);
    const interpreted = interpretRouterDrySwap(evaluated.data);
    expect("amountOut" in interpreted).toBe(true);
    if ("amountOut" in interpreted) expect(BigInt(interpreted.amountOut)).toBeGreaterThan(0n);
    const quote = await quoteExactInRoute({
      chainId: "onyx-1",
      tokenIn: wugnot,
      tokenOut: wugnot,
      amountIn: "1000000",
      fee: 3000,
      slippageBps: 50,
      hops: [
        { tokenIn: wugnot, tokenOut: gns, fee: 3000 },
        { tokenIn: gns, tokenOut: wugnot, fee: 3000 },
      ],
    });
    expect(quote.executable).toBe(false);
    expect(BigInt(quote.expectedOutput)).toBeGreaterThan(0n);
    expect(quote.reason).toMatch(/same token/);
  });

  it("reads GNS Decimals() as 6 and the pool creation fee in base units", async () => {
    const decimals = await gnoEval(onyx, "gno.land/r/gnoswap/gns.Decimals()");
    const fee = await gnoEval(onyx, "gno.land/r/gnoswap/pool.GetPoolCreationFee()");
    expect(decimals.data).toContain("(6 int)");
    expect(fee.data).toContain("(100000000 int64)");
  });

  it("records that wugnot and GNS do not export GetDecimals", async () => {
    const wugnot = await gnoEval(onyx, decimalsExpression("gno.land/r/gnoland/wugnot.wugnot"));
    const gns = await gnoEval(onyx, decimalsExpression("gno.land/r/gnoswap/gns.GNS"));
    expect(interpretDecimals(`${wugnot.data}\n${wugnot.log}`)).toEqual({ error: expect.stringContaining("not declared") });
    expect(interpretDecimals(`${gns.data}\n${gns.log}`)).toEqual({ error: expect.stringContaining("not declared") });
  });
});
