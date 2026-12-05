import { describe, expect, it } from "vitest";
import { quoteBridge } from "@gnoport/bridge-adapter";
import { canonicalPoolPath, drySwapExpression, interpretDrySwap } from "@gnoport/gnoswap-adapter";
import { composeSolanaToGno } from "@gnoport/routing-engine";
import { assetLocation, transition } from "@gnoport/transaction-engine";
import { shouldRebroadcast } from "@gnoport/transaction-engine";
import { attributeTransaction } from "@gnoport/analytics-sdk";
import { generateGrc20 } from "@gnoport/token-generator";
import { assertSameChain } from "@gnoport/config";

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
    expect(source).not.toContain("blacklist");
    expect(generated.disclosures.join(" ")).toMatch(/No further minting/);
  });
});
