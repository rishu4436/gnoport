import { describe, expect, it } from "vitest";
import { readTransaction } from "@velport/gno-client";

describe("Onyx transaction results", () => {
  it("confirms a successful result that has no numeric code", async () => {
    const status = await readTransaction("https://rpc.example", "ab".repeat(32), async () => new Response(JSON.stringify({
      result: { tx_result: { ResponseBase: { Error: null, Log: "msg:0,success:true,log:,events:[]" } } },
    })));
    expect(status).toBe("confirmed");
  });

  it("rejects a result that contains a failed message", async () => {
    const status = await readTransaction("https://rpc.example", "cd".repeat(32), async () => new Response(JSON.stringify({
      result: { tx_result: { ResponseBase: { Error: null, Log: "msg:0,success:true msg:1,success:false" } } },
    })));
    expect(status).toBe("failed");
  });
});