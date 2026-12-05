import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import { assistantReply, listTools, runReadOnlyTool } from "@velport/ai-tools";
import { confirmIntent } from "@velport/analytics-sdk";
import { quoteBridge } from "@velport/bridge-adapter";
import { BRIDGE, EXECUTION_FEE_BPS, GNOSWAP, WUGNOT, getNetwork, listNetworks } from "@velport/config";
import { executionDisabled, MemoryStore, type ProductStore, type Project } from "@velport/database";
import { readNetworkStatus, readTransaction, readTransactionBody } from "@velport/gno-client";
import { quoteExactInSingle, type QuoteRequest } from "@velport/gnoswap-adapter";
import { matchSavedIntent, type SwapQuote } from "@velport/transaction-engine";
import { analyzeToken } from "@velport/risk-engine";
import { composeSolanaToGno } from "@velport/routing-engine";
import { generateGrc20, type TokenDraft } from "@velport/token-generator";
import { loaderSource } from "@velport/widget-sdk";
import { assertGnoAddress, assertAllocationsSumTo10000 } from "@velport/validation";
import { signInMessage } from "@velport/wallet-adapters";
import Fastify, { type FastifyInstance } from "fastify";
import { verifyAdenaProof } from "./adena-proof.js";
import { deployManifest, ONYX_DEPLOYER, readOnyxAccount, VPTS_TOKEN } from "./onyx-deploy.js";
import { createWidgetQuote, prepareWidgetPurchase, type PurchaseClient } from "./purchase.js";
import { readOnyxDeployments } from "./discover.js";
import { loadTradeCandles } from "./market.js";
import { deliverWebhooks } from "./notify.js";
import { assertPublicWebhookUrl } from "./ssrf.js";

export interface ApiOptions {
  readonly store?: ProductStore;
  readonly origin?: string;
  readonly logger?: boolean;
  readonly quoteSwap?: (request: QuoteRequest) => Promise<SwapQuote>;
}

function slugify(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
}

export async function createServer(options: ApiOptions = {}): Promise<FastifyInstance> {
  const store = options.store ?? new MemoryStore();
  const origin = options.origin ?? "http://localhost:3000";
  const app = Fastify({ logger: options.logger ?? false });
  await app.register(cors, { origin: true, credentials: true });
  await app.register(cookie);
  const hits = new Map<string, { count: number; reset: number }>();
  app.addHook("onRequest", async (request, reply) => {
    const now = Date.now();
    const key = request.ip;
    const current = hits.get(key);
    if (!current || current.reset < now) {
      hits.set(key, { count: 1, reset: now + 60_000 });
      return;
    }
    current.count += 1;
    if (current.count > 180) return reply.code(429).send({ error: "Too many requests. Wait a minute and try again." });
  });

  app.get("/v1/health", async () => ({
    ok: true,
    product: "VELPORT",
    executionFeeBps: EXECUTION_FEE_BPS,
    executionDisabled: executionDisabled(),
    store: store instanceof MemoryStore ? "memory" : "postgres",
  }));

  app.get("/v1/networks", async () => ({ networks: listNetworks() }));

  app.get("/v1/onyx/deploy", async () => deployManifest());

  app.get("/v1/onyx/account/:address", async (request, reply) => {
    const { address } = request.params as { address: string };
    if (address !== ONYX_DEPLOYER) return reply.code(400).send({ error: "This balance check is limited to the funded Onyx deployer." });
    const account = await readOnyxAccount(address);
    if (!account) return reply.code(404).send({ error: "The account does not exist on Onyx." });
    return { chainId: "onyx-1", address, ...account, reserveUgnot: "100000000" };
  });

  app.get("/v1/markets/:id/candles", async (request, reply) => {
    const { id } = request.params as { id: string };
    const network = getNetwork(id);
    if (!network) return reply.code(404).send({ error: "Unknown network." });
    const query = request.query as { tokenIn?: string; tokenOut?: string };
    const tokenIn = query.tokenIn || WUGNOT.tokenKey;
    const tokenOut = query.tokenOut || (id === "onyx-1" ? VPTS_TOKEN : "");
    if (!tokenOut) {
      return { chainId: network.chainId, candles: [], available: false, partial: false, source: network.indexer, reason: "Name tokenIn and tokenOut. No default pair is configured for this network." };
    }
    const series = await loadTradeCandles({ chainId: id, tokenIn, tokenOut });
    return { chainId: network.chainId, tokenIn, tokenOut, ...series };
  });

  app.get("/v1/discover", async () => {
    const projects = await store.listPublicProjects();
    const deployments = await readOnyxDeployments();
    return {
      projects,
      deployments,
      note: "Live means a public qeval reached the package. It is not a volume, holder, or price ranking.",
    };
  });

  app.get("/v1/notifications", async (request) => {
    const projectId = (request.query as { projectId?: string }).projectId;
    return { notifications: await store.listNotifications(projectId) };
  });

  app.get("/v1/networks/:id/status", async (request, reply) => {
    const { id } = request.params as { id: string };
    const network = getNetwork(id);
    if (!network) return reply.code(404).send({ error: "Unknown network." });
    if (network.family !== "gno" || network.environment === "local") {
      return { id, configuredChainId: network.chainId, live: null, note: "No public status check for this network in this process." };
    }
    try {
      const status = await readNetworkStatus(id);
      return { id, configuredChainId: network.chainId, live: status };
    } catch (error) {
      return reply.code(503).send({ error: error instanceof Error ? error.message : "Status failed." });
    }
  });

  app.get("/v1/tokens", async () => ({
    tokens: [
      {
        id: GNOSWAP.observedPools[0]?.token0,
        chainId: "onyx-1",
        symbol: "wugnot",
        decimals: 6,
        packagePath: "gno.land/r/gnoland/wugnot",
        verified: true,
      },
      {
        id: GNOSWAP.observedPools[0]?.token1,
        chainId: "onyx-1",
        symbol: "GNS",
        decimals: null,
        packagePath: "gno.land/r/gnoswap/gns",
        verified: true,
        decimalsNote: "GetDecimals() is not exported. Amounts stay in base units.",
      },
    ],
    bridge: BRIDGE.assets,
  }));

  app.get("/v1/projects", async () => ({
    projects: await store.listPublicProjects(),
  }));

  app.get("/v1/projects/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const project = await store.findProject(id);
    if (!project) return reply.code(404).send({ error: "Project not found." });
    return { project };
  });

  app.post("/v1/projects", async (request, reply) => {
    const body = request.body as Partial<Project> & { ownerAddress?: string };
    try {
      if (!body.name || !body.ownerAddress || !body.chainId) throw new Error("Name, owner address, and chain are required.");
      assertGnoAddress(body.ownerAddress);
      if (!getNetwork(body.chainId)) throw new Error("Unknown chain.");
      const project = await store.createProject({
        name: body.name,
        slug: slugify(body.slug || body.name),
        description: body.description || "",
        category: body.category || "Infrastructure",
        website: body.website || "",
        ownerAddress: body.ownerAddress,
        chainId: body.chainId,
        visibility: body.visibility === "unlisted" ? "unlisted" : "public",
        verification: "registered",
      });
      return reply.code(201).send({ project, note: "Registered means the record exists. It is not a security review." });
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : "Invalid project." });
    }
  });

  app.post("/v1/quotes/swap", async (request, reply) => {
    const body = request.body as { chainId?: string; tokenIn?: string; tokenOut?: string; amountIn?: string; fee?: number; slippageBps?: number };
    if (!body.chainId || !body.tokenIn || !body.tokenOut || !body.amountIn) {
      return reply.code(400).send({ error: "chainId, tokenIn, tokenOut, and amountIn are required." });
    }
    const quote = await quoteExactInSingle({
      chainId: body.chainId,
      tokenIn: body.tokenIn,
      tokenOut: body.tokenOut,
      amountIn: body.amountIn,
      fee: body.fee ?? 3000,
      slippageBps: body.slippageBps ?? 50,
    });
    return { quote };
  });

  app.post("/v1/quotes/bridge", async (request, reply) => {
    const body = request.body as { sourceChainId?: string; asset?: "GNOT" | "BUBBLE"; amount?: string; recipient?: string };
    if (!body.sourceChainId || !body.asset || !body.amount || !body.recipient) {
      return reply.code(400).send({ error: "sourceChainId, asset, amount, and recipient are required." });
    }
    return { quote: quoteBridge({ sourceChainId: body.sourceChainId, asset: body.asset, amount: body.amount, recipient: body.recipient }) };
  });

  app.post("/v1/quotes/cross-chain", async (request) => {
    const body = request.body as { hasSolanaSwap?: boolean; bridgeAssetHeld?: boolean; hasGnoSwap?: boolean };
    return { route: composeSolanaToGno({ hasSolanaSwap: Boolean(body.hasSolanaSwap), bridgeAssetHeld: Boolean(body.bridgeAssetHeld), hasGnoSwap: Boolean(body.hasGnoSwap) }) };
  });

  app.post("/v1/tokens/preview", async (request, reply) => {
    try {
      const generated = generateGrc20(request.body as TokenDraft);
      return { generated };
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : "Invalid token draft." });
    }
  });

  app.post("/v1/tokenomics/validate", async (request, reply) => {
    const body = request.body as { parts?: { bps: number; label: string }[] };
    try {
      assertAllocationsSumTo10000(body.parts ?? []);
      return { ok: true };
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : "Invalid allocations." });
    }
  });

  app.post("/v1/widgets", async (request, reply) => {
    const body = request.body as { projectId?: string; address?: string; name?: string; origins?: string[]; inputToken?: string; outputToken?: string; slippageBps?: number; primaryColor?: string; fee?: number; wrapNative?: boolean };
    if (!body.projectId || !body.address) return reply.code(400).send({ error: "projectId and address are required." });
    const fee = body.fee ?? 3000;
    if (![100, 500, 3000, 10000].includes(fee)) return reply.code(400).send({ error: "Fee tier must be 100, 500, 3000, or 10000." });
    const inputToken = body.inputToken || "gno.land/r/gnoland/wugnot.wugnot";
    if (body.wrapNative && inputToken !== "gno.land/r/gnoland/wugnot.wugnot") {
      return reply.code(400).send({ error: "Native wrapping only applies when the input token is wugnot." });
    }
    try {
      await store.assertRole(body.projectId, body.address, ["owner", "admin", "editor"]);
      const widget = await store.saveWidget({
        projectId: body.projectId,
        name: body.name || "Purchase widget",
        primaryColor: body.primaryColor || "#39E8B4",
        backgroundColor: "#080C14",
        textColor: "#F4F7FA",
        theme: "dark",
        radius: 8,
        inputToken,
        outputToken: body.outputToken || "gno.land/r/gnoswap/gns.GNS",
        slippageBps: Math.min(body.slippageBps ?? 50, 1000),
        origins: body.origins ?? [],
        mode: "swap",
        fee,
        wrapNative: Boolean(body.wrapNative),
      });
      return reply.code(201).send({ widget });
    } catch (error) {
      return reply.code(403).send({ error: error instanceof Error ? error.message : "Forbidden." });
    }
  });

  app.post("/v1/widgets/:id/quote", async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = (request.body ?? {}) as PurchaseClient;
    const parent = request.headers["x-velport-parent"];
    const result = await createWidgetQuote({
      store,
      widgetId: id,
      parentOrigin: typeof parent === "string" ? parent : "",
      amountIn: body.amountIn ?? "",
      client: body,
      quoteSwap: options.quoteSwap,
    });
    return reply.code(result.status).send(result.body);
  });

  app.post("/v1/widgets/:id/prepare", async (request, reply) => {
    if (executionDisabled()) {
      return reply.code(423).send({ error: "New transaction preparation is disabled by the operator switch. Existing assets are not frozen." });
    }
    const { id } = request.params as { id: string };
    const body = (request.body ?? {}) as PurchaseClient & { quoteId?: string };
    if (!body.quoteId || !body.caller) return reply.code(400).send({ error: "quoteId and caller are required." });
    const result = await prepareWidgetPurchase({
      store,
      widgetId: id,
      quoteId: body.quoteId,
      caller: body.caller,
      client: body,
    });
    return reply.code(result.status).send(result.body);
  });

  app.get("/v1/widgets/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const widget = await store.getWidget(id);
    if (!widget) return reply.code(404).send({ error: "Widget not found." });
    return { widget };
  });

  app.post("/v1/links", async (request, reply) => {
    const body = request.body as { projectId?: string; address?: string; mode?: string; inputToken?: string; outputToken?: string; amount?: string; referral?: string };
    if (!body.projectId || !body.address) return reply.code(400).send({ error: "projectId and address are required." });
    try {
      await store.assertRole(body.projectId, body.address, ["owner", "admin", "editor"]);
      const link = await store.createLink({
        projectId: body.projectId,
        mode: body.mode || "buy",
        inputToken: body.inputToken || "",
        outputToken: body.outputToken || "",
        amount: body.amount || null,
        referral: body.referral || "",
      });
      await store.track(body.projectId, "link_created");
      return reply.code(201).send({ link, path: `/l/${link.code}`, autoExecute: false });
    } catch (error) {
      return reply.code(403).send({ error: error instanceof Error ? error.message : "Forbidden." });
    }
  });

  app.get("/v1/links/:code", async (request, reply) => {
    const { code } = request.params as { code: string };
    const link = await store.visitLink(code);
    if (!link) return reply.code(404).send({ error: "Link not found." });
    await store.track(link.projectId, "link_visit");
    return { link, autoExecute: false };
  });

  app.post("/v1/auth/challenge", async (request, reply) => {
    const body = request.body as { address?: string; chainId?: string };
    try {
      if (!body.address || !body.chainId) throw new Error("Address and chain are required.");
      assertGnoAddress(body.address);
      const challenge = await store.issueChallenge({
        address: body.address,
        chainId: body.chainId,
        domain: new URL(origin).host,
        expiresAt: Date.now() + 5 * 60_000,
      });
      return {
        nonce: challenge.nonce,
        message: signInMessage({ domain: challenge.domain, chainId: challenge.chainId, nonce: challenge.nonce, expiresAt: new Date(challenge.expiresAt).toISOString() }),
        method: "adena.SignArbitrary",
        sessionAccounts: "Session accounts return UNSUPPORTED_TYPE and cannot prove ownership.",
      };
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : "Invalid challenge." });
    }
  });

  app.post("/v1/auth/verify", async (request, reply) => {
    const body = request.body as { address?: string; chainId?: string; message?: string; proof?: unknown };
    if (!body.address || !body.chainId || !body.message || !body.proof) {
      return reply.code(400).send({ error: "Address, chain, message, and proof are required." });
    }
    const nonce = /Nonce: ([a-f0-9]{32})/.exec(body.message)?.[1];
    const challenge = nonce ? await store.getChallenge(nonce) : null;
    if (!challenge || challenge.used || challenge.expiresAt <= Date.now() || challenge.address !== body.address || challenge.chainId !== body.chainId) {
      return reply.code(401).send({ error: "The sign-in challenge does not match this address, chain, or message." });
    }
    const ok = await verifyAdenaProof(body.proof as Parameters<typeof verifyAdenaProof>[0], {
      signer: body.address,
      chainId: body.chainId,
      data: body.message,
    });
    if (!ok) return reply.code(401).send({ error: "The signature does not prove ownership of this address." });
    await store.consumeChallenge(nonce!);
    const session = await store.openSession({ address: body.address, chainId: body.chainId, expiresAt: Date.now() + 12 * 60 * 60 * 1000 });
    reply.setCookie("velport_session", session.id, { httpOnly: true, sameSite: "lax", path: "/" });
    return { authenticated: true, address: body.address, chainId: body.chainId };
  });

  app.post("/v1/transactions/prepare", async (request, reply) => {
    if (executionDisabled()) {
      return reply.code(423).send({ error: "New transaction preparation is disabled by the operator switch. Existing assets are not frozen." });
    }
    const body = request.body as { chainId?: string; kind?: string; projectId?: string };
    if (!body.chainId || !body.kind) return reply.code(400).send({ error: "chainId and kind are required." });
    const network = getNetwork(body.chainId);
    if (!network?.featureFlags.executionEnabled) {
      return reply.code(409).send({ error: network?.featureFlags.reason ?? "Execution is disabled." });
    }
    const intent = await store.recordIntent({
      projectId: body.projectId ?? null,
      chainId: body.chainId,
      hash: null,
      status: "prepared",
      kind: body.kind,
      environment: network.environment === "mainnet" ? "mainnet" : network.environment === "testnet" ? "testnet" : "local",
      referral: null,
      expectation: null,
    });
    return { intent, note: "Preparation does not sign or broadcast." };
  });

  app.post("/v1/transactions/:id/refresh", async (request, reply) => {
    const { id } = request.params as { id: string };
    const intent = await store.getIntent(id);
    if (!intent?.hash) return reply.code(409).send({ error: "This intent has no transaction hash yet." });
    const network = getNetwork(intent.chainId);
    if (!network || network.rpc.length === 0) return reply.code(409).send({ error: "This chain has no RPC configured." });
    const chainStatus = await readTransaction(network.rpc[0]!, intent.hash);
    const bodyBytes = intent.expectation ? await readTransactionBody(network.rpc[0]!, intent.hash) : null;
    const match = matchSavedIntent(intent.expectation, bodyBytes);
    const duplicate = await store.hashAlreadyCounted(intent.chainId, intent.hash, intent.id);
    const decision = confirmIntent({
      chainStatus,
      matched: match.matched,
      duplicate,
      attribution: {
        projectId: intent.projectId ?? "",
        intentProjectId: intent.projectId ?? "",
        transactionHash: intent.hash,
        chainId: intent.chainId,
        confirmed: chainStatus === "confirmed",
        environment: intent.environment,
        referralMatched: Boolean(intent.referral),
        alreadyCounted: intent.counted,
        internalTest: intent.environment === "local",
      },
    });
    intent.status = decision.status === "unknown" ? intent.status : decision.status;
    if (decision.count && intent.projectId) {
      intent.counted = true;
      const notice = await store.addNotification({
        projectId: intent.projectId,
        kind: "purchase_confirmed",
        body: JSON.stringify({ hash: intent.hash, chainId: intent.chainId, kind: intent.kind, reason: decision.reason }),
      });
      const hooks = await store.listWebhooks(intent.projectId);
      const delivery = await deliverWebhooks({ secret: process.env.WEBHOOK_SECRET, hooks, body: notice.body });
      if (delivery.delivered > 0) await store.markNotificationDelivered(notice.id);
    }
    await store.saveIntent(intent);
    return { intent, chainStatus, matched: match.matched, matchReason: match.matched ? match.reason : decision.reason };
  });

  app.post("/v1/transactions/:id/hash", async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = request.body as { hash?: string; confirmed?: boolean };
    const intent = await store.getIntent(id);
    if (!intent) return reply.code(404).send({ error: "Intent not found." });
    if (body.hash && !/^[0-9a-fA-F]{64}$/.test(body.hash)) {
      return reply.code(400).send({ error: "A chain hash is 64 hex characters. A receipt reference is not confirmation." });
    }
    if (intent.hash && body.hash && intent.hash !== body.hash) {
      return reply.code(409).send({ error: "This intent already has a different hash. It will not be replaced." });
    }
    if (body.hash) {
      const owner = await store.intentByHash(intent.chainId, body.hash);
      if (owner && owner.id !== intent.id) {
        return reply.code(409).send({ error: "This transaction hash is already stored on another intent." });
      }
    }
    intent.hash = body.hash ?? intent.hash;
    if (intent.status !== "confirmed" && intent.status !== "failed") intent.status = "submitted";
    if (body.hash) await store.consumeQuoteForIntent(intent.id);
    await store.saveIntent(intent);
    return {
      intent,
      attribution: null,
      ignoredClientConfirmation: Boolean(body.confirmed),
      note: "Submission records the hash only. Confirmation reads the chain result and requires the transaction body to match the saved calls.",
    };
  });

  app.get("/v1/analytics/projects/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const project = await store.getProject(id);
    if (!project) return reply.code(404).send({ error: "Project not found." });
    const analytics = await store.projectAnalytics(id);
    return {
      projectId: id,
      verification: project.verification,
      events: analytics.events,
      confirmedAttributed: analytics.confirmedAttributed,
      note: "Wallet addresses are not unique humans. Local and demo activity is excluded.",
    };
  });

  app.post("/v1/webhooks", async (request, reply) => {
    const body = request.body as { projectId?: string; address?: string; url?: string };
    if (!body.projectId || !body.address || !body.url) return reply.code(400).send({ error: "projectId, address, and url are required." });
    try {
      await store.assertRole(body.projectId, body.address, ["owner", "developer"]);
      const url = assertPublicWebhookUrl(body.url);
      const row = await store.addWebhook(body.projectId, url.toString());
      return reply.code(201).send({ webhook: row, signing: "Payloads are signed when a delivery worker and secret are configured. None are configured in this process." });
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : "Invalid webhook." });
    }
  });

  app.post("/v1/ai/ask", async (request) => {
    const body = request.body as { question?: string; facts?: string[] };
    return {
      reply: assistantReply(body.question || "", body.facts ?? []),
      tools: listTools(),
      sample: runReadOnlyTool("get_network_status", {}),
      paidProvider: false,
    };
  });

  app.post("/v1/risk/token", async (request) => {
    const body = request.body as Parameters<typeof analyzeToken>[0];
    return { findings: analyzeToken(body) };
  });

  app.get("/sdk/v1/velport.js", async (_, reply) => {
    reply.header("content-type", "text/javascript; charset=utf-8");
    reply.header("cache-control", "public, max-age=300");
    return loaderSource(origin);
  });

  return app;
}
