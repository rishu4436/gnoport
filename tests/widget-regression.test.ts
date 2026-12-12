import { describe, it, expect } from "vitest";
import { createOnyxReader, OnyxUnavailable } from "@velport/gno-client";
import { NETWORKS, GNOSWAP, WUGNOT } from "@velport/config";
import { quoteExactInSingle } from "@velport/gnoswap-adapter";
import { createServer } from "../apps/api/src/server.js";
import { candleFromRow } from "../apps/api/src/market.js";

const now = Date.now();
const [rpc, alias] = NETWORKS["onyx-1"].rpc;
const status = (network = "onyx-1", height = 500, catching = false, at = now) =>
  Response.json({ result: { node_info: { network }, sync_info: { latest_block_height: String(height), catching_up: catching, latest_block_time: new Date(at).toISOString() } } });

describe("Onyx availability", () => {
  it("checks identity and freshness, shares probes and fails over only for reads", async () => {
    let hits = 0;
    const reader = createOnyxReader(async (url) => {
      hits++;
      if (String(url).endsWith("/status")) return status();
      return new Response("result", { status: String(url).includes("latest.") ? 200 : 503 });
    }, () => now);
    await Promise.all([reader.status(),reader.status(),reader.status()]);
    expect(hits).toBe(2);
    expect((await reader.read(rpc + "/abci_query")).status).toBe(200);
    expect(hits).toBe(4);
    await expect(reader.read(rpc + "/query", {method:"POST"})).rejects.toThrow();
    await expect(reader.read(alias + "/query")).rejects.toThrow();
    expect(hits).toBe(4);
  });
  it("blocks stale, wrong, catching-up and regressed heads", async () => {
    for (const invalid of [() => status("gnoland-1"), () => status("onyx-1", 20, true), () => status("onyx-1",20,false,now-150000)]) {
      const reader = createOnyxReader(async () => invalid(), () => now);
      await expect(reader.status()).rejects.toThrow(OnyxUnavailable);
    }
    let elapsed = 0;
    const reader = createOnyxReader(async () => status("onyx-1", elapsed ? 50 : 500), () => now + elapsed);
    expect((await reader.status()).height).toBe("500");
    elapsed = 7000;
    await expect(reader.status()).rejects.toThrow(OnyxUnavailable);
  });
  it("rejects a partial router fill and mismatched historical pairs", async () => {
    const tokenIn = WUGNOT.tokenKey;
    const tokenOut = GNOSWAP.gnsTokenKey;
    const result = await quoteExactInSingle({chainId:"onyx-1", tokenIn, tokenOut, amountIn:"100", fee:3000, slippageBps:50},
      async () => Response.json({result:{response:{ResponseBase:{Data:Buffer.from('("80" string) ("13" string)').toString("base64")}}}}));
    expect(result.executable).toBe(false);
    expect(result.reason).toMatch(/full amount/);
    const row = { hash: "abc", block_height: 3, messages: [{ value: { func:"ExactInSingleSwapRoute", args:[tokenIn,tokenOut] } }], response: {data:'("80" string) ("13" string)'} };
    expect(candleFromRow(row,tokenIn,tokenOut)?.amountOut).toBe("13");
    expect(candleFromRow(row,tokenOut,tokenIn)).toBeNull();
  });
  it("keeps per-browser quotas and ignores unauthenticated forwarding", async () => {
    const app = await createServer({gatewayKey:"internal-test"});
    try {
      const get = (client: string, key = "internal-test") => app.inject({ method:"GET", url:"/v1/projects",
        headers: { "x-velport-client": client, "x-velport-gateway": key } });
      for (let i = 0; i < 180; i++) expect((await get("192.0.2.1")).statusCode).toBe(200);
      expect((await get("192.0.2.1")).statusCode).toBe(429);
      expect((await get("192.0.2.2")).statusCode).toBe(200);
      for (let i = 0; i < 180; i++) await get("192.0.2.5", "bad");
      expect((await get("192.0.2.6","bad")).statusCode).toBe(429);
      expect((await app.inject({method:"GET",url:"/v1/health"})).statusCode).toBe(200);
    } finally { await app.close(); }
  });
});
