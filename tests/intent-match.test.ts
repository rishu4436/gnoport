import { describe, expect, it, vi } from "vitest";
import { MemoryStore } from "@velport/database";
import { onyx } from "@velport/gno-client";
import { reconcileIntent } from "../apps/api/src/reconcile.js";
import { rewardBoard } from "../apps/api/src/rewards.js";
import { campaigns } from "../apps/api/src/campaigns.js";
import { confirmIntent } from "@velport/analytics-sdk";
import { matchSavedIntent } from "@velport/transaction-engine";
import { candleFromRow, outputPerToken, parseSwapAmounts } from "../apps/api/src/market.js";

const caller = "g1e7539ukyrlqs955v7e4u7wg3tj6whkwarwvdex";
const swap = {
  caller,
  calls: [{
    pkgPath: "gno.land/r/gnoswap/router",
    func: "ExactInSingleSwapRoute",
    args: ["gno.land/r/gnoland/wugnot.wugnot", "gno.land/r/g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54/vpts.VPTS", "200000", "route", "186400", "0", "1796462239", ""],
    send: "",
  }],
};

function field(key: number, input: string | Buffer): Buffer {
  const value = Buffer.from(input);
  const prefix = value.length < 128 ? [value.length] : [128 | (value.length & 127), value.length >> 7];
  return Buffer.concat([Buffer.from([key * 8 + 2, ...prefix]), value]);
}

function frame(args: readonly string[], memo = "review-quote", duplicate = false): Buffer {
  const call = Buffer.concat([
    field(1, caller), field(4, swap.calls[0]!.pkgPath), field(5, swap.calls[0]!.func),
    ...args.map((arg) => field(6, arg)),
  ]);
  const envelope = field(1, Buffer.concat([field(1, "/vm.m_call"), field(2, call)]));
  return Buffer.concat([envelope, ...(duplicate ? [envelope] : []), field(4, memo)]);
}

describe("saved intent matching", () => {
  it("accepts an Amino call with the saved caller, arguments, and memo", () => {
    expect(matchSavedIntent({ ...swap, memo: "review-quote" }, frame(swap.calls[0]!.args)).matched).toBe(true);
  });

  it("rejects different amounts, extra calls, wrong memo, and missing empty arguments", () => {
    const expected = { ...swap, memo: "review-quote" };
    const args = swap.calls[0]!.args;
    const changed = args.map((arg, index) => index === 2 ? "1" : arg);
    for (const bytes of [frame(changed), frame(args, "different"), frame(args, "review-quote", true), frame(args.slice(0, -1))]) {
      expect(matchSavedIntent(expected, bytes).matched).toBe(false);
    }
  });

  it("does not confirm a hash when the intent saved no calls", () => {
    const decision = confirmIntent({
      chainStatus: "confirmed",
      matched: false,
      duplicate: false,
      attribution: {
        projectId: "prj",
        intentProjectId: "prj",
        transactionHash: "ab".repeat(32),
        chainId: "onyx-1",
        confirmed: true,
        environment: "testnet",
        referralMatched: false,
        alreadyCounted: false,
        internalTest: false,
      },
    });
    expect(decision).toMatchObject({ status: "submitted", count: false });
  });

  it("counts one matched testnet purchase and refuses the duplicate", () => {
    const attribution = {
      projectId: "prj",
      intentProjectId: "prj",
      transactionHash: "ab".repeat(32),
      chainId: "onyx-1",
      confirmed: true,
      environment: "testnet" as const,
      referralMatched: false,
      alreadyCounted: false,
      internalTest: false,
    };
    expect(confirmIntent({ chainStatus: "confirmed", matched: true, duplicate: false, attribution }).count).toBe(true);
    expect(confirmIntent({ chainStatus: "confirmed", matched: true, duplicate: true, attribution }).count).toBe(false);
  });
});

describe("indexed candles", () => {
  it("reads the router result strings and does not invent a ratio", () => {
    expect(parseSwapAmounts('("200000" string)\n("196211" string)\n')).toEqual({ amountIn: "200000", amountOut: "196211" });
    expect(outputPerToken("200000", "196211")).toBe("981055");
    const candle = candleFromRow({
      hash: Buffer.from("f166ac74a096a3a24fb1dfb58eb874bb81e09c8601cb20abbcd355e54e28d4f7", "hex").toString("base64"),
      block_height: 1639426,
      messages: [{ value: { func: "ExactInSingleSwapRoute", args: ["gno.land/r/gnoland/wugnot.wugnot", "gno.land/r/g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54/vpts.VPTS"] } }],
      response: { data: '("200000" string)\n("196211" string)\n', error: "" },
    }, "gno.land/r/gnoland/wugnot.wugnot", "gno.land/r/g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54/vpts.VPTS");
    expect(candle).toMatchObject({ blockHeight: 1639426, hash: "f166ac74a096a3a24fb1dfb58eb874bb81e09c8601cb20abbcd355e54e28d4f7", amountOut: "196211" });
  });
});

describe("checkout settlement through rewards", () => {
  it("credits a matched swap and its inviter once, ignoring a successful but unrelated hash", async () => {
    const store = new MemoryStore();
    const inviter = "g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae";
    store.joinRewards(inviter, "abcdef123456", "");
    store.joinRewards(caller, "123456abcdef", "abcdef123456");
    const data = swap.calls[0]!;
    const responses = vi.spyOn(onyx, "read");
    try {
      for (const valid of [false, true]) {
        const quote = store.saveBoundQuote({
          widgetId:"checkout", projectId:"project", chainId:"onyx-1", inputToken:data.args[0]!, outputToken:data.args[1]!,
          amountIn:"200000",expectedOutput:"196211",minimumOutput:"186400",route:"route",fee:3000,slippageBps:50,
          parentOrigin:"https://example.com", wrapNative:false,expiresAt:Date.now()+60000,placement:"hosted",visit:"view"
        });
        const memo = "VELPORT " + quote.id;
        const intent = store.bindQuoteIntent(quote.id, {
          projectId:"project",chainId:"onyx-1",hash:null,status:"awaiting_signature",kind:"widget_purchase",
          environment:"testnet",referral:null,expectation:{...swap,memo}
        })!;
        const submitted = store.submitIntent(intent.id,(valid?"ab":"cd").repeat(32))!;
        const tx=frame(data.args,valid?memo:"unrelated").toString("base64");
        responses.mockImplementation(async()=> Response.json({result:{tx_result:{code:0},tx}}));
        await Promise.all([reconcileIntent(store,submitted),reconcileIntent(store,submitted)]);
        expect(store.getIntent(intent.id)?.status).toBe(valid?"confirmed":"failed");
        expect(store.rewardSnapshot().receipts).toHaveLength(valid?1:0);
      }
      expect(rewardBoard(store.rewardSnapshot(),caller).me?.points).toBe(105);
      expect(rewardBoard(store.rewardSnapshot(),inviter).me?.points).toBe(15);
      expect(campaigns(store.campaignRows("project"))[0]).toMatchObject({opened:1,confirmed:1,purchases:1,buyers:1,volumes:[{amount:"200000"}]});
    } finally { responses.mockRestore(); }
  });
});
