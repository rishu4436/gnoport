import { describe, expect, it, vi } from "vitest";
import { GNOSWAP, ONYX_ASSETS, VPTS_TOKEN, WUGNOT } from "@velport/config";
import { MemoryStore } from "@velport/database";
import { marketReader, summarizeMarkets, withProjects } from "../apps/api/src/markets.js";
import { createServer } from "../apps/api/src/server.js";
import { seedOnyxDemo } from "../apps/api/src/onyx-demo.js";

const native = WUGNOT.tokenKey;
const pool = GNOSWAP.poolPackage + "/v1";
const position = GNOSWAP.positionPackage + "/v1";
const gnsPath = native + ":" + GNOSWAP.gnsTokenKey + ":3000";
const vptsPath = VPTS_TOKEN + ":" + native + ":3000";
const two = (2n << 96n).toString();
function tx(
  block_height: number,
  type: string,
  poolPath: string,
  attrs: Record<string, string> = {},
  pkg_path = pool,
  index = 0,
) {
  return {
    block_height,
    index,
    response: {
      events: [
        { type, pkg_path, attrs: Object.entries({ poolPath, ...attrs }).map(([key, value]) => ({ key, value })) },
      ],
    },
  };
}
function chain() {
  return {
    getBlocks: [{ chain_id: "onyx-1", height: 100, time: new Date().toISOString() }],
    getSupply: { denom: "ugnot", total: "90000000000000000" },
    pools: [tx(7, "CreatePool", vptsPath), tx(5, "CreatePool", gnsPath)],
    swaps: [
      tx(20, "Swap", gnsPath, { sqrtPriceX96: two, balanceToken0: "9000000", token0Amount: "-1300000" }),
      tx(15, "Swap", gnsPath, {
        sqrtPriceX96: (1n << 96n).toString(),
        balanceToken0: "8500000",
        token0Amount: "2000000",
      }),
      tx(14, "Swap", vptsPath, { sqrtPriceX96: two, balanceToken1: "1300000", token1Amount: "100000" }),
    ],
    positions: [tx(14, "Mint", vptsPath, { sqrtPriceX96: two, token1Balance: "1200000" }, position, 1)],
  };
}
describe("Onyx token discovery", () => {
  it("orients Q96 prices, reconciles newer positions, and measures GNOT on either side", () => {
    const report = summarizeMarkets(chain());
    expect(report.stale).toBe(false);
    expect(report.tokens.find((t) => t.key === native)).toMatchObject({
      swaps: 3,
      pools: 2,
      liquidity: 10.2,
      price: 1,
      supply: 90_000_000_000,
    });
    expect(report.tokens.find((t) => t.key === GNOSWAP.gnsTokenKey)).toMatchObject({
      price: 0.25,
      history: [1, 0.25],
      liquidity: 9,
      volume: 3.3,
      swaps: 2,
      firstBlock: 5,
      snapshotBlock: 20,
    });
    expect(report.tokens.find((t) => t.key === VPTS_TOKEN)).toMatchObject({
      price: 4,
      liquidity: 1.2,
      volume: 0.1,
      swaps: 1,
      firstBlock: 7,
      snapshotBlock: 14,
    });
  });
  it("uses full token keys and never infers decimals or approval rights from a symbol", () => {
    const data = chain();
    const duplicate = "gno.land/r/another/token.VPTS";
    const path = duplicate + ":" + native + ":500";
    data.pools.push(tx(8, "CreatePool", path), tx(10, "CreatePool", gnsPath.replace(":3000", ":100")));
    data.swaps.push(tx(19, "Swap", path, { balanceToken1: "4000000", sqrtPriceX96: two, token1Amount: "123" }));
    const { tokens } = summarizeMarkets(data);
    expect(tokens).toHaveLength(4);
    expect(tokens.find((t) => t.key === GNOSWAP.gnsTokenKey)).toMatchObject({
      firstBlock: 5,
      pools: 2,
      price: 0.25,
    });
    expect(tokens.find((t) => t.key === duplicate)?.liquidity).toBe(4);
    expect(tokens.find((t) => t.key === duplicate)?.price).toBeUndefined();
    expect(ONYX_ASSETS.some((a) => a.key === String(duplicate) && a.swap)).toBe(false);
  });
  it("rejects wrong networks, spoofed events, invalid pools and unsupported tiers", () => {
    const data = chain();
    data.getBlocks[0]!.chain_id = "gnoland-1";
    expect(() => summarizeMarkets(data)).toThrow();
    data.getBlocks[0]!.chain_id = "onyx-1";
    data.pools.push(
      tx(1, "CreatePool", vptsPath, {}, "gno.land/r/fake/pool/v1"),
      tx(2, "CreatePool", vptsPath.replace("3000", "800")),
      tx(3, "CreatePool", native + ":" + VPTS_TOKEN + ":100"),
    );
    data.swaps.push(
      tx(33, "Swap", vptsPath, { balanceToken1: "10000000", token1Amount: "2000" }, "gno.land/r/fake/pool/v1"),
    );
    expect(summarizeMarkets(data).tokens.find((t) => t.key === VPTS_TOKEN)).toMatchObject({
      pools: 1,
      firstBlock: 7,
      swaps: 1,
      liquidity: 1.2,
    });
  });
  it("shares in-flight reads, retains a stale snapshot, and recovers after an outage", async () => {
    vi.useFakeTimers();
    try {
      const load = vi.fn(async () => summarizeMarkets(chain()));
      const get = marketReader(load, async () => new Map());
      await Promise.all([get(), get()]);
      expect(load).toHaveBeenCalledTimes(1);
      load.mockRejectedValueOnce(new Error("offline"));
      vi.advanceTimersByTime(61_000);
      expect(await get()).toMatchObject({ stale: true, height: 100 });
      vi.advanceTimersByTime(16_000);
      expect((await get()).stale).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
  it("keeps public active checkouts available without publishing paused or unlisted projects", async () => {
    const store = new MemoryStore();
    const origin = "http://localhost:3000";
    await seedOnyxDemo(store, origin);
    const down = marketReader(
      async () => {
        throw new Error("offline");
      },
      async () => new Map(),
    );
    const app = await createServer({ store, origin, markets: down });
    try {
      const result = await app.inject({ method: "GET", url: "/v1/markets/onyx-1/tokens" });
      const report = result.json<ReturnType<typeof withProjects>>();
      expect(report.stale).toBe(true);
      expect(report.tokens).toHaveLength(7);
      expect(report.tokens.find((t) => t.key === VPTS_TOKEN)?.checkout?.slug).toBe("vpts-onyx");
      const project = store.listPublicProjects()[0]!;
      const hidden = withProjects(await down(), [
        { ...project, visibility: "unlisted" },
        { ...project, chainId: "gnoland-1" },
      ]);
      expect(hidden.tokens.some((t) => t.checkout)).toBe(false);
      for (const widget of store.listProjectWidgets(project.id)) store.saveWidget({ ...widget, paused: true });
      expect(withProjects(await down(), store.listPublicProjects()).tokens.some((t) => t.checkout)).toBe(false);
    } finally {
      await app.close();
    }
  });
});
