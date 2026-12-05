import { describe, expect, it } from "vitest";
import { gnoEval, gnoStatus } from "@velport/gno-client";
import { quoteExactInSingle } from "@velport/gnoswap-adapter";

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
});
