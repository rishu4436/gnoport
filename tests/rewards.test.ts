import { randomUUID } from "node:crypto";
import { describe, it, expect } from "vitest";
import { MemoryStore, type RewardReceipt } from "@velport/database";
import { rewardBoard } from "../apps/api/src/rewards.js";
import { createServer } from "../apps/api/src/server.js";
import { seedOnyxDemo } from "../apps/api/src/onyx-demo.js";
import { campaigns } from "../apps/api/src/campaigns.js";

const a = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";
const b = "g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae";
const members = [
  { address: a, code: "123456abc123", inviter: null },
  { address: b, code: "ab45ec12a000", inviter: a },
];
const swaps = (address: string, n: number, date = "2026-12-12"): RewardReceipt[] =>
  Array.from({ length: n }, (_, i) => ({ address, hash: String(i).padStart(64, "0"), at: date + "T12:00:00Z" }));

describe("Onyx rewards", () => {
  it("caps trades by UTC settlement day and only boosts the next swap", () => {
    const receipts = [...swaps(b, 7), ...swaps(b, 1, "2026-12-13")];
    const state = { members, receipts };
    expect(rewardBoard(state, b, "2026-12-13").me).toMatchObject({ points: 632, swaps: 6, tier: 1, today: 1 });
    const inviter = rewardBoard(state, a);
    expect(inviter.me).toMatchObject({ points: 90, invited: 1, active: 1, referralPoints: 90, rank: 2 });
    expect(inviter.me?.history[0]).not.toHaveProperty("hash");
    const publicBoard = JSON.stringify(rewardBoard(state));
    for (const secret of [a, b, members[0]!.code, receipts[0]!.hash]) expect(publicBoard).not.toContain(secret);
  });

  it("caps direct referral awards and shares tied ranks", () => {
    const friends = Array.from({ length: 25 }, (_, i) => ({ address: "friend" + i, code: "code" + i, inviter: a }));
    const state = {
      members: [members[0]!, ...friends],
      receipts: friends.map(({ address }, i) => ({ ...swaps(address, 1)[0]!, hash: "hash" + i })),
    };
    const board = rewardBoard(state, a);
    expect(board.me).toMatchObject({ points: 300, active: 25 });
    expect(board.leaderboard[25]?.rank).toBe(2);
  });

  it("requires a session, locks the inviter, and ignores client-supplied scores and settlement", async () => {
    const store = new MemoryStore();
    const app = await createServer({ store });
    const cookie = (address: string) => ({
      cookie:
        "velport_session=" + store.openSession({ address, chainId: "onyx-1", expiresAt: Date.now() + 60000 }).id,
    });
    const join = (address?: string, invite?: string) =>
      app.inject({
        method: "POST",
        url: "/v1/rewards/join",
        headers: address ? cookie(address) : {},
        payload: { invite, points: 9000, address: "spoofed" },
      });
    try {
      expect((await join()).statusCode).toBe(401);
      expect((await join(a)).statusCode).toBe(201);
      const code = store.rewardSnapshot().members[0]!.code;
      expect((await join(a, code)).statusCode).toBe(409);
      expect((await join(b, "000000000000")).statusCode).toBe(400);
      expect((await join(b, code)).statusCode).toBe(201);
      expect((await join(b)).statusCode).toBe(409);
      expect(store.rewardSnapshot().members[1]?.inviter).toBe(a);
      const quote = store.saveBoundQuote({
        widgetId: "trade",
        projectId: null,
        chainId: "onyx-1",
        inputToken: "gnot",
        outputToken: "vpts",
        fee: 3000,
        amountIn: "1",
        expectedOutput: "2",
        minimumOutput: "1",
        route: "test",
        slippageBps: 50,
        expiresAt: Date.now() + 60000,
        parentOrigin: "",
        wrapNative: true,
      });
      const intent = store.bindQuoteIntent(quote.id, {
        projectId: null,
        chainId: "onyx-1",
        status: "awaiting_signature",
        kind: "trade",
        environment: "testnet",
        hash: null,
        referral: "ignored",
        expectation: { caller: b, calls: [] },
      })!;
      const submitted = await app.inject({
        method: "POST",
        url: "/v1/transactions/" + intent.id + "/hash",
        payload: { hash: "ab".repeat(32), confirmed: true },
      });
      expect(submitted.statusCode).toBe(200);
      const personal = async () =>
        (await app.inject({ method: "GET", url: "/v1/rewards", headers: cookie(b) })).json().me;
      expect((await personal()).points).toBe(0);
      const settled = { ...store.getIntent(intent.id)!, status: "confirmed" as const };
      store.settleIntent(settled, null);
      store.settleIntent(settled, null);
      expect((await personal()).points).toBe(105);
      expect(store.purchaseHistory(a)).toHaveLength(0);
      expect(store.purchaseHistory(b)[0]?.status).toBe("confirmed");
      expect((await app.inject({ method: "GET", url: "/v1/purchases/mine" })).statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });
});

describe("Campaign accounting", () => {
  it("isolates approved origins, deduplicates refreshes, and sums matched inputs exactly", async () => {
    const store = new MemoryStore();
    await seedOnyxDemo(store, "http://localhost:3000");
    const project = store.findProject("vpts-onyx")!;
    const widget = store.listProjectWidgets(project.id)[0]!;
    const visit = randomUUID();
    const app = await createServer({ store });
    const open = (parent: string) =>
      app.inject({
        method: "POST",
        url: "/v1/widgets/" + widget.id + "/open",
        headers: { "x-velport-parent": parent },
        payload: { visit },
      });
    try {
      expect((await open("https://wrong.example")).statusCode).toBe(403);
      for (let i = 0; i < 2; i++) expect((await open(widget.origins[0]!)).statusCode).toBe(200);
      const rows = store.campaignRows(project.id);
      expect(rows).toHaveLength(1);
      const row = {
        ...rows[0]!,
        quoted: true,
        reviewed: true,
        submitted: true,
        token: "GNOT",
        amount: "999999999999999999",
      };
      expect(campaigns([...rows, row, { ...row, buyer: a }, { ...row, buyer: a }])[0]).toMatchObject({
        opened: 1,
        quoted: 1,
        reviewed: 1,
        submitted: 1,
        confirmed: 1,
        purchases: 2,
        buyers: 1,
        volumes: [{ amount: "1999999999999999998" }],
      });
      expect((await app.inject({ method: "GET", url: "/v1/analytics/projects/" + project.id })).statusCode).toBe(
        401,
      );
    } finally {
      await app.close();
    }
  });
});
