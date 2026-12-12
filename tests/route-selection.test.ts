import { describe, expect, it } from "vitest";
import { GNOSWAP, ONYX_ASSETS, VPTS_TOKEN, WUGNOT } from "@velport/config";
import { MemoryStore } from "@velport/database";
import { OnyxUnavailable } from "@velport/gno-client";
import { exactInRouteMessage, quoteBestOnyx, quoteExactInSingle } from "@velport/gnoswap-adapter";
import { queryBridgeParameters } from "../apps/api/src/bridge-parameters.js";
import { seedOnyxDemo } from "../apps/api/src/onyx-demo.js";
import { createServer } from "../apps/api/src/server.js";

const caller = "g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae";
const request = { chainId: "onyx-1", tokenIn: GNOSWAP.gnsTokenKey, tokenOut: VPTS_TOKEN, amountIn: "100000", fee: 3000, slippageBps: 50 };
const route = [request.tokenIn + ":" + WUGNOT.tokenKey + ":3000", WUGNOT.tokenKey + ":" + VPTS_TOKEN + ":3000"].join("*POOL*");
const origin = "http://localhost:3000";

function expression(url: RequestInfo | URL) {
  return Buffer.from(new URL(String(url)).searchParams.get("data")!.slice(2), "hex").toString();
}
function qeval(value: string) {
  const Data = Buffer.from(value).toString("base64");
  return Response.json({ result: { response: { ResponseBase: { Data }, Height: "45000" } } });
}
function router(outputs: Record<string,string>): typeof fetch {
  return async url => {
    const expr = expression(url);
    if (!expr.includes(".DrySwapRoute(")) return qeval("");
    const path = expr.split('"EXACT_IN","')[1]!.split('"')[0]!;
    const key = path.includes("*POOL*") ? "multi" : path.split(":").at(-1)!;
    if (outputs[key] === "offline") throw new OnyxUnavailable();
    if (outputs[key] === "partial") return qeval('("99999" string) ("999999" string)');
    if (!outputs[key]) return qeval("[GNOSWAP-POOL-005]");
    return qeval('("100000" string) ("' + outputs[key] + '" string)');
  };
}

describe("GnoSwap route selection", () => {
  it("compares full fills exactly above Number.MAX_SAFE_INTEGER and ignores partial and failed routes", async () => {
    const q = await quoteBestOnyx(request, router({
      100: "partial", 500: "9007199254740992", 3000: "offline", 10000: "3", multi: "9007199254740993",
    }));
    expect(q.expectedOutput).toBe("9007199254740993");
    expect(q.routing?.checked).toBe(5);
    expect(q.routing?.routes.map(r => r.expectedOutput)).toEqual(["9007199254740993", "9007199254740992", "3"]);
    expect(q.routing?.routes[0]?.route).toBe(route);
    expect(q.priceImpactBps).toBeNull();
    const nowMs = Date.now();
    expect(() => exactInRouteMessage({ quote: q, caller, route: route.replace(":3000", ":500"),
      nowMs, deadlineUnix: Math.floor(nowMs / 1000) + 300, referrer: "" })).toThrow(/verified/);
  });

  it("only tries the known wugnot path for reviewed Onyx quote tokens", async () => {
    const astro = ONYX_ASSETS.find(t => t.symbol === "ASTRO")!.key;
    const usd = ONYX_ASSETS.find(t => t.symbol === "tUSD")!.key;
    const q = await quoteBestOnyx({ ...request, tokenIn: astro, tokenOut: usd }, router({ multi: "33000" }));
    expect(q.routing?.checked).toBe(5);
    expect(q.routing?.routes[0]?.route).toBe(astro + ":" + WUGNOT.tokenKey + ":3000*POOL*" + WUGNOT.tokenKey + ":" + usd + ":3000");
    const unknown = await quoteBestOnyx({ ...request, tokenOut: "gno.land/r/other/asset.ASTRO" }, router({ 500: "2", multi: "33000" }));
    expect(unknown.routing?.checked).toBe(4);
  });

  it("prefers direct fills on ties and never tries intermediates for unverified pairs", async () => {
    const read = router({ 500: "20000", multi: "20000" });
    const q = await quoteBestOnyx(request, read);
    expect(q.routing?.routes[0]?.fee).toBe(500);
    const other = await quoteBestOnyx({ ...request, tokenOut: "gno.land/r/other/token.VPTS" }, read);
    expect(other.routing?.checked).toBe(4);
    expect(other.routing?.routes).toHaveLength(1);
    expect((await quoteBestOnyx(request, router({ 100: "1", 500: "partial", multi: "0" }))).executable).toBe(false);
    await expect(quoteBestOnyx(request, router({ multi: "offline" }))).rejects.toThrow(OnyxUnavailable);
    await expect(quoteBestOnyx({ ...request, chainId: "gnoland-1" }, read)).rejects.toThrow(/Onyx/);
  });

  it("rejects a partial fill on the second pool without changing the input", async () => {
    const quote = await quoteBestOnyx({ ...request, amountIn: "1000000" }, async url =>
      expression(url).includes("*POOL*")
        ? qeval('("0" string) ("0" string) ("[GNOSWAP-ROUTER-020] insufficient liquidity for swap || partial fill on hop(1)" string)')
        : qeval("[GNOSWAP-POOL-005]"));
    expect(quote.inputAmount).toBe("1000000");
    expect(quote.executable).toBe(false);
    expect(quote.reason).toMatch(/smaller swap/);
  });

  it("binds an opted-in embed to its chosen route, minimum and account", async () => {
    const store = new MemoryStore();
    await seedOnyxDemo(store, origin);
    const base = store.listProjectWidgets(store.findProject("vpts-onyx")!.id)[0]!;
    const widget = store.saveWidget({ ...base, inputToken: request.tokenIn, wrapNative: false, autoRoute: true });
    const read = router({ multi: "24155" });
    const app = await createServer({ store, origin, ready: async () => ({ rpcUrl: "https://rpc.onyx.testnets.gno.land" }),
      quoteSwap: q => q.autoRoute ? quoteBestOnyx(q, read) : quoteExactInSingle(q, read) });
    try {
      const submit = (operation: string, payload: Record<string, unknown>) => app.inject({
        method: "POST", url: "/v1/widgets/" + widget.id + "/" + operation, headers: { "x-velport-parent": origin }, payload,
      });
      expect((await submit("quote", { amountIn: "100000", autoRoute: false })).statusCode).toBe(400);
      const quote = (await submit("quote", { amountIn: "100000" })).json().quote;
      expect(quote.route).toBe(route);
      const payload = { caller, quoteId: quote.id };
      expect((await submit("prepare", { ...payload, route: "override" })).statusCode).toBe(400);
      const prepared = (await submit("prepare", payload)).json();
      expect(prepared.quote.routing).toEqual(quote.routing);
      expect(prepared.messages[0].value.func).toBe("Approve");
      expect(prepared.messages[1].value).toMatchObject({
        func: "ExactInSwapRoute", send: "", pkg_path: GNOSWAP.routerPackage,
        args: [request.tokenIn, request.tokenOut, request.amountIn, route, "100", "24034", String(prepared.deadlineUnix), ""],
      });
      const crossChain = await app.inject({ method: "POST", url: "/v1/quotes/cross-chain",
        payload: { hasSolanaSwap: true, hasGnoSwap: true, bridgeAssetHeld: true } });
      expect(crossChain.json().route.available).toBe(false);
    } finally { await app.close(); }
  });
});

describe("Bridge estimates", () => {
  function mainnet(chain: string, domain: string, age = 0): typeof fetch {
    return async url => {
      if (String(url).endsWith("/status")) return Response.json({ result: { node_info: { network: chain },
        sync_info: { latest_block_height: "3500", latest_block_time: new Date(Date.now() - age).toISOString(), catching_up: false } } });
      const params: Record<string,string> = { Fee: "(5000000 int64)", Minimum: "(10000000 int64)", Maximum: "(25000000000 int64)", Domain: "(" + domain + " uint32)" };
      return qeval(params[expression(url).split(".").at(-1)!.slice(0,-2)]!);
    };
  }
  it("reads the verified domain and fails closed on a wrong, stale, or mismatched network", async () => {
    const valid = mainnet("gnoland-1", "1399811149");
    expect(await queryBridgeParameters("GNOT", valid)).toMatchObject({ fee: "5000000", minimum: "10000000", executable: false });
    await expect(queryBridgeParameters("GNOT", mainnet("onyx-1", "1399811149"))).rejects.toThrow(/status/);
    await expect(queryBridgeParameters("GNOT", mainnet("gnoland-1", "1399811149", 180000))).rejects.toThrow(/status/);
    await expect(queryBridgeParameters("GNOT", mainnet("gnoland-1", "13"))).rejects.toThrow(/Unverified/);
  });
});
