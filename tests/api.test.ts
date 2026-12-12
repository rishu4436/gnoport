import { GNOSWAP } from "@velport/config";
import { afterAll, describe, expect, it } from "vitest";
import { encodeSecp256k1Pubkey, pubkeyToAddress } from "@cosmjs/amino";
import { Secp256k1, sha256 } from "@cosmjs/crypto";
import { toBase64, toUtf8 } from "@cosmjs/encoding";
import { prepareWidgetPurchase } from "../apps/api/src/purchase.js";
import { createServer } from "../apps/api/src/server.js";
import { MemoryStore } from "@velport/database";
import type { QuoteRequest } from "@velport/gnoswap-adapter";
import type { SwapQuote } from "@velport/transaction-engine";

const store = new MemoryStore();
const app = await createServer({ store, origin: "http://localhost:3000" });
const owner = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";
const other = "g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae";
const asWallet = (address: string) => ({
  cookie: `velport_session=${store.openSession({ address, chainId: "onyx-1", expiresAt: Date.now() + 60_000 }).id}`,
});

describe("API", () => {
  afterAll(async () => {
    await app.close();
  });

  it("reports health without a fabricated fee", async () => {
    const response = await app.inject({ method: "GET", url: "/v1/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ ok: true, executionFeeBps: 0 });
  });

  it("registers a project and authorizes widget writes using the verified session", async () => {
    const unauthenticated = await app.inject({
      method: "POST", url: "/v1/projects", payload: { name: "Denied", ownerAddress: owner, chainId: "onyx-1" },
    });
    expect(unauthenticated.statusCode).toBe(401);
    const created = await app.inject({
      method: "POST",
      url: "/v1/projects",
      headers: asWallet(owner),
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
      headers: asWallet(other),
      payload: { projectId: project.id, address: owner, origins: ["https://example.com"] },
    });
    expect(denied.statusCode).toBe(403);
    const widget = await app.inject({
      method: "POST",
      url: "/v1/widgets",
      headers: asWallet(owner),
      payload: { projectId: project.id, origins: ["https://harbor.example"] },
    });
    expect(widget.statusCode).toBe(201);
    const link = await app.inject({
      method: "POST",
      url: "/v1/links",
      headers: asWallet(owner),
      payload: { projectId: project.id, address: project.ownerAddress, mode: "buy" },
    });
    expect(link.json().autoExecute).toBe(false);

    const registry = await app.inject({
      method: "POST", url: "/v1/builder/prepare", headers: asWallet(owner),
      payload: { action: "registry", projectId: project.id, tokenPath: "gno.land/r/harbor/token" },
    });
    expect(registry.statusCode).toBe(200);
    expect(registry.json().messages.map((item: { value: { func: string } }) => item.value.func)).toEqual(["Create", "RegisterToken"]);

    const distribution = await app.inject({
      method: "POST", url: "/v1/builder/prepare", headers: asWallet(owner),
      payload: { action: "distribution", supply: "100", days: 30, cliff: 0, elapsed: 0,
        allocations: `${other},100`, token: "gno.land/r/harbor/token.HBR" },
    });
    expect(distribution.statusCode).toBe(200);
    expect(distribution.json().messages[0].value).toMatchObject({ caller: owner, func: "Transfer", args: [other, "100"] });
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

  it("accepts a canonical wallet proof once and uses its session on builder writes", async () => {
    const privateKey = new Uint8Array(32).fill(7);
    const publicKey = Secp256k1.compressPubkey((await Secp256k1.makeKeypair(privateKey)).pubkey);
    const address = pubkeyToAddress(encodeSecp256k1Pubkey(publicKey), "g");
    const challenge = await app.inject({ method: "POST", url: "/v1/auth/challenge", payload: { address, chainId: "onyx-1" } });
    const { message } = challenge.json();
    const signed = {
      account_number: "0", chain_id: "onyx-1", fee: { amount: [], gas: "0" }, memo: "",
      msgs: [{ type: "sign/MsgSignData", value: { data: toBase64(toUtf8(message)), signer: address } }], sequence: "0",
    };
    const signature = await Secp256k1.createSignature(sha256(toUtf8(JSON.stringify(signed))), privateKey);
    const proof = { signed, signature: { pubKey: { typeUrl: "/tm.PubKeySecp256k1", value: toBase64(publicKey) }, signature: toBase64(signature.toFixedLength().slice(0, 64)) } };
    const payload = { address, chainId: "onyx-1", message, proof };
    const verified = await app.inject({ method: "POST", url: "/v1/auth/verify", payload });
    expect(verified.statusCode).toBe(200);
    expect(verified.cookies[0]?.name).toBe("velport_session");
    const reused = await app.inject({ method: "POST", url: "/v1/auth/verify", payload });
    expect(reused.statusCode).toBe(401);
    const cookie = `velport_session=${verified.cookies[0]?.value}`;
    const saved = await app.inject({ method: "POST", url: "/v1/projects", headers: { cookie }, payload: { name: "Session project" } });
    expect(saved.json().project.ownerAddress).toBe(address);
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
      headers: asWallet(owner),
      payload: { projectId: project.id, address: project.ownerAddress, url: "https://127.0.0.1/hook" },
    });
    expect(response.statusCode).toBe(400);
  });
});

const purchaseStore = new MemoryStore();
const seen: QuoteRequest[] = [];
const purchaseApp = await createServer({
    store: purchaseStore,
    ready: async () => ({ rpcUrl: "https://rpc.onyx.testnets.gno.land" }),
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
    const afterDelay = await prepareWidgetPurchase({
      store: purchaseStore, widgetId: widget.id, quoteId, caller, client: {}, nowMs: Date.now() + 3_000,
    });
    expect(afterDelay.status).toBe(200);
    expect(afterDelay.body.messages).toEqual(body.messages);
    const secondCaller = await prepareWidgetPurchase({
      store: purchaseStore, widgetId: widget.id, quoteId, caller: owner, client: {},
    });
    expect(secondCaller.status).toBe(409);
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

describe("saved widget settings", () => {
  it("invalidates prepared quotes and locks links across pause and resume", async () => {
    const local = new MemoryStore();
    const app = await createServer({
      store: local, ready: async () => ({rpcUrl:"https://rpc.onyx.testnets.gno.land"}),
      quoteSwap: async () => ({ executable:true, minimumOutput:"80", expectedOutput:"81", estimatedFees:[],
        expiresAt:new Date(Date.now()+60_000).toISOString() } as unknown as SwapQuote),
    });
    try {
      const headers = {cookie:"velport_session=" + local.openSession({address:owner,chainId:"onyx-1",expiresAt:Date.now()+60000}).id};
      const send = (url: string, payload: object) => app.inject({method:"POST",url,headers,payload});
      const projectId = (await send("/v1/projects",{name:"Studio"})).json().project.id;
      const id = (await send("/v1/widgets",{projectId,wrapNative:true,origins:["https://sample.com"]})).json().widget.id;
      const settings = "/v1/widgets/" + id + "/settings";
      expect((await app.inject({ method:"POST", url:settings,payload:{paused:true} })).statusCode).toBe(401);
      expect((await send(settings,{origins:["https://sample.com/path"]})).statusCode).toBe(400);
      expect((await send("/v1/links",{projectId,widgetId:id,amount:"0"})).statusCode).toBe(400);
      for (const payload of [{primaryColor:"red"},{logo:"data:image/svg+xml;base64,QQ=="},{banner:"https://sample.com/image"},{launcher:"html"},{placement:"hidden"}]) {
        expect((await send(settings,payload)).statusCode).toBe(400);
      }
      const styled = (await send(settings,{launcher:"icon",placement:"left",primaryColor:"#09FaCc",outputToken:"ignored"})).json().widget;
      expect(styled).toMatchObject({launcher:"icon",placement:"left",primaryColor:"#09FaCc",outputToken:GNOSWAP.gnsTokenKey});
      const preview = (await send("/v1/widgets/preview",{tokenIn:styled.inputToken,tokenOut:styled.outputToken,
        amountIn:"100000",fee:3000,slippageBps:50,wrapNative:true})).json().quote;
      expect(preview).toMatchObject({expectedOutput:"81",outputDecimals:6});
      expect(preview.id).toBeUndefined();
      const linkCode = (await send("/v1/links",{projectId,widgetId:id,amount:"100000"})).json().link.code;
      const quote = (await send("/v1/purchase/quote",{linkCode,amountIn:"250000"})).json().quote;
      expect(quote.amountIn).toBe("100000");
      const prepare = () => send("/v1/purchase/prepare",{quoteId:quote.id,caller:owner});
      expect((await prepare()).json().quote.outputDecimals).toBe(6);
      expect((await send(settings,{paused:true})).statusCode).toBe(200);
      expect((await prepare()).statusCode).toBe(409);
      for (const payload of [{linkCode},{widgetId:id,amountIn:"100000"}]) {
        expect((await send("/v1/purchase/quote",payload)).statusCode).toBe(409);
      }
      await send(settings,{paused:false,origins:["https://another.example"]});
      expect((await prepare()).statusCode).toBe(409);
      expect((await send("/v1/purchase/quote",{linkCode})).statusCode).toBe(201);
      expect((await app.inject({method:"GET",url:"/v1/projects/"+projectId+"/links",headers})).json().links).toHaveLength(1);
      const team = "/v1/projects/"+projectId+"/team";
      await send(team,{address:other,role:"developer"});
      expect(local.role(projectId,other)).toBe("developer");
      await send(team,{address:other,remove:true});
      expect(local.role(projectId,other)).toBeNull();
      expect((await send(team,{address:owner,remove:true})).statusCode).toBe(400);
    } finally { await app.close(); }
  });
});
