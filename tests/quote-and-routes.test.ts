import { describe, expect, it } from "vitest";
import { quoteBridge } from "@velport/bridge-adapter";
import { buildPurchaseMessages, canonicalPoolPath, createPoolMessages, drySwapExpression, drySwapRouteExpression, drySwapRouteExpressionFor, exactInRouteMessage, interpretDecimals, interpretDrySwap, interpretRouterDrySwap, launchpadCreateProjectMessage, mintPositionMessages } from "@velport/gnoswap-adapter";
import { composeSolanaToGno } from "@velport/routing-engine";
import { assetLocation, transition, type SwapQuote } from "@velport/transaction-engine";
import { shouldRebroadcast } from "@velport/transaction-engine";
import { attributeTransaction } from "@velport/analytics-sdk";
import { generateGrc20 } from "@velport/token-generator";
import { assertSameChain } from "@velport/config";

const LIVE_DRYSWAP = `("1000000" string)
("-4288839" string)
(undefined)`;

describe("gnoswap quote interpretation", () => {
  it("reads the live Onyx DrySwap shape", () => {
    const pool = canonicalPoolPath(
      "gno.land/r/gnoland/wugnot.wugnot",
      "gno.land/r/gnoswap/gns.GNS",
      3000,
    );
    expect(pool.zeroForOne).toBe(true);
    expect(pool.poolPath).toBe("gno.land/r/gnoland/wugnot.wugnot:gno.land/r/gnoswap/gns.GNS:3000");
    expect(interpretDrySwap(LIVE_DRYSWAP, true)).toEqual({ grossOut: "4288839" });
  });

  it("reads a router DrySwapRoute result without subtracting the fee again", () => {
    const data = `("1000000" string)\n("4282406" string)\n(undefined)`;
    expect(interpretRouterDrySwap(data)).toEqual({ amountIn: "1000000", amountOut: "4282406" });
    const expression = drySwapRouteExpression(
      "gno.land/r/gnoland/wugnot.wugnot",
      "gno.land/r/gnoswap/gns.GNS",
      3000,
      "1000000",
    );
    expect(expression).toContain("DrySwapRoute(");
    expect(expression).toContain("EXACT_IN");
  });

  it("refuses native ugnot and builds a single expression", () => {
    expect(() => drySwapExpression("ugnot", "gno.land/r/gnoswap/gns.GNS", 3000, "1")).toThrow(/ugnot/);
    const expression = drySwapExpression(
      "gno.land/r/gnoland/wugnot.wugnot",
      "gno.land/r/gnoswap/gns.GNS",
      3000,
      "1000000",
    );
    expect(expression).toContain("DrySwap(");
    expect(expression).toContain("4295128740");
  });

  it("does not treat a missing pool as a quote", () => {
    const failed = `("0" string)\n("0" string)\n(&(struct{("[GNOSWAP-POOL-005] requested data not found" string)}))`;
    expect(interpretDrySwap(failed, true)).toEqual({ error: expect.stringContaining("GNOSWAP-POOL-005") });
  });
});

describe("bridge and routes", () => {
  it("uses the live mainnet limits and refuses Onyx execution", () => {
    const onyx = quoteBridge({
      sourceChainId: "onyx-1",
      asset: "GNOT",
      amount: "20000000",
      recipient: "8wNfCVebn4rB5WDLQNnzpnSiY9v9FrG14rLXzETMAxn3",
    });
    expect(onyx.executable).toBe(false);
    expect(onyx.reason).toMatch(/not found/i);
    const main = quoteBridge({
      sourceChainId: "gnoland-1",
      asset: "GNOT",
      amount: "20000000",
      recipient: "8wNfCVebn4rB5WDLQNnzpnSiY9v9FrG14rLXzETMAxn3",
    });
    expect(main.fee).toBe("5000000");
    expect(main.executable).toBe(false);
    expect(main.destinationDomain).toBe(1399811149);
  });

  it("does not call a partial cross-chain route executable", () => {
    const route = composeSolanaToGno({ hasSolanaSwap: false, bridgeAssetHeld: true, hasGnoSwap: false });
    expect(route.available).toBe(false);
    expect(route.atomic).toBe(false);
  });
});

describe("state, attribution, and tokens", () => {
  it("stops a confirmed source transaction from being rebuilt as a new send", () => {
    expect(transition("SOURCE_SUBMITTED", "SOURCE_CONFIRMED")).toBe("SOURCE_CONFIRMED");
    expect(() => transition("COMPLETED", "SOURCE_SUBMITTED")).toThrow(/cannot move/);
    expect(assetLocation("BRIDGE_PENDING")).toMatch(/not atomic/);
    expect(shouldRebroadcast({ key: "a", chainId: "onyx-1", hash: "abc", status: "submitted" })).toBe(false);
  });

  it("refuses a testnet manifest for a mainnet wallet", () => {
    expect(() => assertSameChain("onyx-1", "gnoland-1")).toThrow(/Chain mismatch/);
  });

  it("excludes local activity and duplicate hashes", () => {
    expect(
      attributeTransaction({
        projectId: "p",
        intentProjectId: "p",
        transactionHash: "h",
        chainId: "onyx-1",
        confirmed: true,
        environment: "local",
        referralMatched: true,
        alreadyCounted: false,
        internalTest: false,
      }).countAsAdoption,
    ).toBe(false);
    expect(
      attributeTransaction({
        projectId: "p",
        intentProjectId: "other",
        transactionHash: "h",
        chainId: "onyx-1",
        confirmed: true,
        environment: "testnet",
        referralMatched: true,
        alreadyCounted: false,
        internalTest: false,
      }).kind,
    ).toBe("rejected");
  });

  it("generates a reviewed template under the caller address namespace", () => {
    const generated = generateGrc20({
      name: "Harbor",
      symbol: "HBR",
      decimals: 6,
      description: "A project token.",
      initialSupply: "1000000",
      maxSupply: "1000000",
      mintable: false,
      burnable: true,
      owner: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5",
      mintAuthority: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5",
      recipient: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5",
      renounceMint: true,
      packageName: "harbor",
    });
    expect(generated.packagePath).toBe("gno.land/r/g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5/harbor");
    const source = generated.files[0]?.body ?? "";
    expect(source).toContain("gno.land/p/nt/grc20/v0");
    expect(source).toContain("privateLedger.Mint");
    expect(source).toContain("supply overflow");
    expect(source).not.toContain("blacklist");
    expect(generated.disclosures.join(" ")).toMatch(/No further minting/);
  });
});

function sampleQuote(): SwapQuote {
  const now = Date.now();
  return {
    quoteId: "q1",
    chainId: "onyx-1",
    inputToken: "gno.land/r/gnoland/wugnot.wugnot",
    outputToken: "gno.land/r/gnoswap/gns.GNS",
    inputAmount: "1000000",
    expectedOutput: "4282406",
    minimumOutput: "4260993",
    routeSteps: [
      {
        chainId: "onyx-1",
        protocol: "gnoswap-router-dryswaproute",
        inputToken: "gno.land/r/gnoland/wugnot.wugnot",
        outputToken: "gno.land/r/gnoswap/gns.GNS",
        inputAmount: "1000000",
        expectedOutput: "4282406",
      },
    ],
    estimatedFees: [],
    priceImpactBps: null,
    quotedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 60_000).toISOString(),
    blockHeight: "1",
    executable: true,
    reason: "test",
    source: "test",
  };
}

describe("swap construction", () => {
  const caller = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";
  const now = Date.now();
  const deadline = Math.floor(now / 1000) + 600;

  it("wraps, approves the router, and keeps the quoted minimum", () => {
    const messages = buildPurchaseMessages({
      caller,
      quote: sampleQuote(),
      route: "gno.land/r/gnoland/wugnot.wugnot:gno.land/r/gnoswap/gns.GNS:3000",
      fee: 3000,
      deadlineUnix: deadline,
      referrer: "",
      nowMs: now,
      wrapNative: true,
    });
    expect(messages.map((message) => message.value.func)).toEqual(["Deposit", "Approve", "ExactInSingleSwapRoute"]);
    expect(messages[1]?.value.args).toEqual(["g1vc883gshu5z7ytk5cdynhc8c2dh67pdp4cszkp", "1000000"]);
    expect(messages[2]?.value.args[4]).toBe("4260993");
    expect(messages[0]?.value.send).toBe("1000000ugnot");
  });

  it("rejects unverified multi-hop paths even when they are continuous", () => {
    const route = "gno.land/r/gnoswap/gns.GNS:gno.land/r/gnoland/wugnot.wugnot:3000*POOL*gno.land/r/gnoland/wugnot.wugnot:gno.land/r/demo/token.TOK:3000";
    const quote = sampleQuote();
    expect(() =>
      exactInRouteMessage({
        caller,
        quote: { ...quote, inputToken: "gno.land/r/gnoswap/gns.GNS", outputToken: "gno.land/r/demo/token.TOK", routeSteps: [...quote.routeSteps, ...quote.routeSteps] },
        route,
        deadlineUnix: deadline,
        referrer: "",
        nowMs: now,
      }),
    ).toThrow(/distinct input-to-output/);
    expect(drySwapRouteExpressionFor("gno.land/r/gnoswap/gns.GNS", "gno.land/r/demo/token.TOK", "1000000", route)).toContain("*POOL*");
  });

  it("separates pool creation from position mint and refuses launchpad creation", () => {
    const created = createPoolMessages({
      caller,
      token0: "gno.land/r/gnoland/wugnot.wugnot",
      token1: "gno.land/r/gnoswap/gns.GNS",
      fee: 3000,
      sqrtPriceX96: "79228162514264337593543950336",
    });
    expect(created.map((message) => message.value.func)).toEqual(["Approve", "CreatePool"]);
    expect(created[0]?.value.args).toEqual(["g1dexaf6aqkkyr9yfy9d5up69lsn7ra80af34g5v", "100000000"]);
    expect(created[1]?.value.pkg_path).toBe("gno.land/r/gnoswap/pool");
    const minted = mintPositionMessages({
      caller,
      token0: "gno.land/r/gnoland/wugnot.wugnot",
      token1: "gno.land/r/gnoswap/gns.GNS",
      fee: 3000,
      tickLower: -600,
      tickUpper: 600,
      amount0Desired: "1000000",
      amount1Desired: "1000000",
      amount0Min: "900000",
      amount1Min: "900000",
      deadlineUnix: deadline,
      nowMs: now,
      mintTo: caller,
      referrer: "",
    });
    expect(minted[2]?.value.func).toBe("Mint");
    expect(minted[2]?.value.pkg_path).toBe("gno.land/r/gnoswap/position");
    expect(() => launchpadCreateProjectMessage()).toThrow(/administrator/);
    expect(interpretDecimals("(6 int)")).toEqual({ decimals: 6 });
    expect(interpretDecimals("name GetDecimals not declared")).toEqual({ error: expect.stringContaining("not declared") });
  });

  it("rejects an expired deadline and a round trip", () => {
    expect(() =>
      buildPurchaseMessages({
        caller,
        quote: sampleQuote(),
        route: "gno.land/r/gnoland/wugnot.wugnot:gno.land/r/gnoswap/gns.GNS:3000",
        fee: 3000,
        deadlineUnix: Math.floor(now / 1000) - 1,
        referrer: "",
        nowMs: now,
        wrapNative: false,
      }),
    ).toThrow(/Deadline/);
    const round = sampleQuote();
    expect(() =>
      buildPurchaseMessages({
        caller,
        quote: { ...round, outputToken: round.inputToken },
        route: "gno.land/r/gnoland/wugnot.wugnot:gno.land/r/gnoland/wugnot.wugnot:3000",
        fee: 3000,
        deadlineUnix: deadline,
        referrer: "",
        nowMs: now,
        wrapNative: false,
      }),
    ).toThrow(/same token/);
  });
});

describe("Onyx price and receipt", () => {
  it("compares gross fills to spot in both directions without charging fees twice", async () => {
    const {poolImpactBps} = await import("../packages/gnoswap-adapter/src/quote.js");
    const sqrt = (2n << 96n).toString();
    expect(poolImpactBps(sqrt,true,"1000000","3988000",3000)).toBe(0);
    expect(poolImpactBps(sqrt,false,"4000000","987030",3000)).toBe(100);
    expect(poolImpactBps("0",true,"1000000","3988000",3000)).toBeNull();
  });
  it("reads only a delivered amount consistent with the matched intent", async () => {
    const {readSwapResult} = await import("../apps/api/src/market.js");
    const Data = Buffer.from('("200000" string)\n("196211" string)\n').toString("base64");
    const read = async () => Response.json({result:{tx_result:{ResponseBase:{Data}}}});
    expect(await readSwapResult("ab".repeat(32),{amountIn:"200000",minimumOutput:"195000"},read)).toBe("196211");
    expect(await readSwapResult("ab".repeat(32),{amountIn:"200000",minimumOutput:"197000"},read)).toBeNull();
  });
});
