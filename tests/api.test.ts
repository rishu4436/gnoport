import { afterAll, describe, expect, it } from "vitest";
import { createServer } from "../apps/api/src/server.js";
import { MemoryStore } from "@velport/database";
import type { QuoteRequest } from "@velport/gnoswap-adapter";
import type { SwapQuote } from "@velport/transaction-engine";

const store = new MemoryStore();
const app = await createServer({ store, origin: "http://localhost:3000" });

describe("API", () => {
  afterAll(async () => {
    await app.close();
  });

  it("reports health without a fabricated fee", async () => {
    const response = await app.inject({ method: "GET", url: "/v1/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ ok: true, executionFeeBps: 0 });
  });

  it("registers a project and isolates widget edits", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/v1/projects",
      payload: {
        name: "Harbor",
        ownerAddress: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5",
        chainId: "onyx-1",
        description: "A test project record.",
        category: "Infrastructure",
      },
    });
    expect(created.statusCode).toBe(201);
    const project = created.json().project;
    expect(project.verification).toBe("registered");
    const denied = await app.inject({
      method: "POST",
      url: "/v1/widgets",
      payload: { projectId: project.id, address: "g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae", origins: ["https://example.com"] },
    });
    expect(denied.statusCode).toBe(403);
    const widget = await app.inject({
      method: "POST",
      url: "/v1/widgets",
      payload: { projectId: project.id, address: project.ownerAddress, origins: ["https://harbor.example"] },
    });
    expect(widget.statusCode).toBe(201);
    const link = await app.inject({
      method: "POST",
      url: "/v1/links",
      payload: { projectId: project.id, address: project.ownerAddress, mode: "buy" },
    });
    expect(link.json().autoExecute).toBe(false);
  });

  it("rejects a sign-in proof that is not a real Adena signature", async () => {
    const challenge = await app.inject({
      method: "POST",
      url: "/v1/auth/challenge",
      payload: { address: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5", chainId: "onyx-1" },
    });
    const issued = challenge.json() as { message: string };
    const verify = await app.inject({
      method: "POST",
      url: "/v1/auth/verify",
      payload: {
        address: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5",
        chainId: "onyx-1",
        message: issued.message,
        proof: { signed: {}, signature: { signature: "not-a-signature" } },
      },
    });
    expect(verify.statusCode).toBe(401);
  });

  it("blocks private webhook destinations", async () => {
    const project = store.createProject({
      name: "Webhook",
      slug: "webhook-lab",
      description: "",
      category: "Infrastructure",
      website: "",
      ownerAddress: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5",
      chainId: "onyx-1",
      visibility: "unlisted",
    });
    store.members.get(project.id)?.set(project.ownerAddress, "developer");
    const response = await app.inject({
      method: "POST",
      url: "/v1/webhooks",
      payload: { projectId: project.id, address: project.ownerAddress, url: "https://127.0.0.1/hook" },
    });
    expect(response.statusCode).toBe(400);
  });
});

const purchaseStore = new MemoryStore();
const seen: QuoteRequest[] = [];
const purchaseApp = await createServer({
    store: purchaseStore,
    origin: "http://localhost:3000",
    quoteSwap: async (request) => {
      seen.push(request);
      const now = Date.now();
      const quote: SwapQuote = {
        quoteId: "ignored",
        chainId: request.chainId,
        inputToken: request.tokenIn,
        outputToken: request.tokenOut,
        inputAmount: request.amountIn,
        expectedOutput: "4282406",
        minimumOutput: "4260993",
        routeSteps: [
          {
            chainId: request.chainId,
            protocol: "gnoswap-router-dryswaproute",
            inputToken: request.tokenIn,
            outputToken: request.tokenOut,
            inputAmount: request.amountIn,
            expectedOutput: "4282406",
          },
        ],
        estimatedFees: [],
        priceImpactBps: null,
        quotedAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 60_000).toISOString(),
        blockHeight: "1",
        executable: true,
        reason: "test quote",
        source: "test",
      };
      return quote;
    },
  });
const caller = "g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae";

describe("locked widget purchase", () => {
  afterAll(async () => {
    await purchaseApp.close();
  });

  it("keeps the saved tokens and rejects host overrides", async () => {
    const project = purchaseStore.createProject({
      name: "Harbor",
      slug: "harbor-widget",
      description: "",
      category: "Infrastructure",
      website: "",
      ownerAddress: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5",
      chainId: "onyx-1",
      visibility: "public",
    });
    const widget = purchaseStore.saveWidget({
      projectId: project.id,
      name: "Buy",
      primaryColor: "#39E8B4",
      backgroundColor: "#080C14",
      textColor: "#F4F7FA",
      theme: "dark",
      radius: 8,
      inputToken: "gno.land/r/gnoland/wugnot.wugnot",
      outputToken: "gno.land/r/gnoswap/gns.GNS",
      slippageBps: 50,
      origins: ["https://harbor.example"],
      mode: "swap",
      fee: 3000,
      wrapNative: true,
    });
    const denied = await purchaseApp.inject({ method: "POST", url: `/v1/widgets/${widget.id}/quote`, payload: { amountIn: "1000000" } });
    expect(denied.statusCode).toBe(403);
    const hostile = await purchaseApp.inject({
      method: "POST",
      url: `/v1/widgets/${widget.id}/quote`,
      headers: { "x-velport-parent": "https://harbor.example" },
      payload: { amountIn: "1000000", tokenIn: "gno.land/r/demo/evil.EVIL" },
    });
    expect(hostile.statusCode).toBe(400);
    const quoted = await purchaseApp.inject({
      method: "POST",
      url: `/v1/widgets/${widget.id}/quote`,
      headers: { "x-velport-parent": "https://harbor.example" },
      payload: { amountIn: "1000000" },
    });
    expect(quoted.statusCode).toBe(201);
    expect(seen[0]?.tokenIn).toBe(widget.inputToken);
    expect(seen[0]?.tokenOut).toBe(widget.outputToken);
    const quoteId = quoted.json().quote.id as string;
    const changed = await purchaseApp.inject({
      method: "POST",
      url: `/v1/widgets/${widget.id}/prepare`,
      payload: { quoteId, caller, recipient: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5", amountIn: "1" },
    });
    expect(changed.statusCode).toBe(400);
    const prepared = await purchaseApp.inject({
      method: "POST",
      url: `/v1/widgets/${widget.id}/prepare`,
      payload: { quoteId, caller },
    });
    expect(prepared.statusCode).toBe(200);
    const body = prepared.json() as { intent: { id: string }; messages: { value: { func: string; args: string[] } }[]; locked: { caller: string; outputToken: string } };
    expect(body.messages.map((message) => message.value.func)).toEqual(["Deposit", "Approve", "ExactInSingleSwapRoute"]);
    expect(body.locked.caller).toBe(caller);
    expect(body.locked.outputToken).toBe(widget.outputToken);
    expect(JSON.stringify(body.messages)).not.toContain("evil");
    const again = await purchaseApp.inject({
      method: "POST",
      url: `/v1/widgets/${widget.id}/prepare`,
      payload: { quoteId, caller },
    });
    expect(again.json().intent.id).toBe(body.intent.id);
    const submitted = await purchaseApp.inject({
      method: "POST",
      url: `/v1/transactions/${body.intent.id}/hash`,
      payload: { hash: "ab".repeat(32) },
    });
    expect(submitted.statusCode).toBe(200);
    expect(submitted.json().intent.status).toBe("submitted");
    expect(submitted.json().attribution).toBeNull();
    const claimed = await purchaseApp.inject({
      method: "POST",
      url: `/v1/transactions/${body.intent.id}/hash`,
      payload: { hash: "ab".repeat(32), confirmed: true },
    });
    expect(claimed.json().intent.status).toBe("submitted");
    expect(claimed.json().ignoredClientConfirmation).toBe(true);
    const replay = await purchaseApp.inject({
      method: "POST",
      url: `/v1/widgets/${widget.id}/prepare`,
      payload: { quoteId, caller },
    });
    expect(replay.statusCode).toBe(409);
    const duplicate = await purchaseApp.inject({
      method: "POST",
      url: `/v1/transactions/${body.intent.id}/hash`,
      payload: { hash: "cd".repeat(32) },
    });
    expect(duplicate.statusCode).toBe(409);
    const stored = purchaseStore.getBoundQuote(quoteId);
    if (!stored) throw new Error("missing quote");
    stored.consumed = false;
    stored.expiresAt = 1;
    purchaseStore.saveBoundQuoteRow(stored);
    const stale = await purchaseApp.inject({
      method: "POST",
      url: `/v1/widgets/${widget.id}/prepare`,
      payload: { quoteId, caller },
    });
    expect(stale.statusCode).toBe(409);
  });
});
