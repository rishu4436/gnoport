import { readBridgeParameters } from "./bridge-parameters.js";
import { widgetBrand } from "./branding.js";
import { isIP } from "node:net";
import { tokenDecimals } from "./token-units.js";
import { rewardBoard } from "./rewards.js";
import { campaigns } from "./campaigns.js";
import { createHash, randomBytes } from "node:crypto";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import { assistantReply, listTools, runReadOnlyTool } from "@velport/ai-tools";
import { quoteBridge } from "@velport/bridge-adapter";
import { BRIDGE, EXECUTION_FEE_BPS, GNOSWAP, ONYX_ASSETS, WUGNOT, getNetwork, listNetworks } from "@velport/config";
import { executionDisabled, MemoryStore, type ProductStore, type Project, type Role } from "@velport/database";
import { OnyxUnavailable, onyx, readNetworkStatus } from "@velport/gno-client";
import { assertTokenKey, quoteBestOnyx, quoteExactInSingle, type QuoteRequest } from "@velport/gnoswap-adapter";
import type { SwapQuote } from "@velport/transaction-engine";
import { analyzeToken } from "@velport/risk-engine";
import { composeSolanaToGno } from "@velport/routing-engine";
import { generateGrc20, type TokenDraft } from "@velport/token-generator";
import { loaderSource } from "@velport/widget-sdk";
import { assertGnoAddress, assertAllocationsSumTo10000, parseBaseUnits } from "@velport/validation";
import { signInMessage } from "@velport/wallet-adapters";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import { verifyAdenaProof } from "./adena-proof.js";
import { deployManifest, ONYX_DEPLOYER, readOnyxAccount, VPTS_TOKEN } from "./onyx-deploy.js";
import { createPurchaseQuote, createWidgetQuote, prepareWidgetPurchase, type PurchaseClient } from "./purchase.js";
import { cachedDeployments, deploymentSnapshot } from "./discover.js";
import { marketReader, withProjects } from "./markets.js";
import { loadTradeCandles, readSwapResult } from "./market.js";
import { reconcileIntent } from "./reconcile.js";
import { assertPublicWebhookUrl } from "./ssrf.js";
import { builderTransaction, previewDistribution, readPortfolio } from "./builder.js";

export interface ApiOptions {
  readonly store?: ProductStore;
  readonly origin?: string;
  readonly logger?: boolean;
  readonly markets?: ReturnType<typeof marketReader>;
  readonly ready?: () => Promise<{ rpcUrl: string }>;
  readonly gatewayKey?: string;
  readonly quoteSwap?: (request: QuoteRequest) => Promise<SwapQuote>;
}

function parseOrigins(values: string[]) {
  if (!Array.isArray(values) || values.length > 30) throw new Error("Provide up to 30 website origins.");
  return [...new Set(values.map((value) => {
    const url = new URL(value);
    if (url.origin !== value || (url.protocol !== "https:" &&
        !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))) {
      throw new Error("Use HTTPS origins without a trailing slash or path.");
    }
    return url.origin;
  }))];
}

function slugify(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
}

export async function createServer(options: ApiOptions = {}): Promise<FastifyInstance> {
  const store = options.store ?? new MemoryStore();
  const origin = options.origin ?? "http://localhost:3000";
  const app = Fastify({ logger: options.logger ?? false });
  await app.register(cors, { origin, credentials: true });
  await app.register(cookie);
  const session = (request: FastifyRequest) => store.getSession(request.cookies.velport_session ?? "");
  const cookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: new URL(origin).protocol === "https:", path: "/" };
  const memberRoles: Role[] = ["owner", "admin", "editor", "analytics", "developer"];

  async function projectRole(request: FastifyRequest, projectId: string, roles: readonly Role[]) {
    const current = await session(request);
    if (!current) throw Object.assign(new Error("Sign in with Adena to continue."), { statusCode: 401 });
    const project = await store.getProject(projectId);
    if (!project || current.chainId !== project.chainId) throw Object.assign(new Error("Project not found for this wallet network."), { statusCode: 404 });
    try {
      await store.assertRole(projectId, current.address, roles);
    } catch {
      throw Object.assign(new Error("This wallet cannot perform that project action."), { statusCode: 403 });
    }
    return { current, project };
  }
  const quoteSwap = options.quoteSwap ?? ((request: QuoteRequest) =>
    request.autoRoute ? quoteBestOnyx(request, onyx.read) : quoteExactInSingle(request, request.chainId === "onyx-1" ? onyx.read : fetch));
  const ready = options.ready ?? onyx.status;
  const hits = new Map<string, { count: number; reset: number }>();
  app.addHook("onRequest", async (request, reply) => {
    const requestOrigin = request.headers.origin;
    if (request.cookies.velport_session && !["GET", "HEAD", "OPTIONS"].includes(request.method) && requestOrigin && requestOrigin !== origin) {
      return reply.code(403).send({ error: "This request came from an unexpected origin." });
    }
    const now = Date.now();
    if (hits.size > 4096) for (const [ip, hit] of hits) if (hit.reset < now) hits.delete(ip);
    if (request.url === "/v1/health") return;
    const client = request.headers["x-velport-client"];
    const trusted = options.gatewayKey && request.headers["x-velport-gateway"] === options.gatewayKey
      && ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(request.ip);
    const key = trusted && typeof client === "string" && isIP(client) ? client : request.ip;
    const current = hits.get(key);
    if (!current || current.reset < now) {
      hits.set(key, { count: 1, reset: now + 60_000 });
      return;
    }
    current.count += 1;
    if (current.count > 180) return reply.code(429).send({ error: "Too many requests. Wait a minute and try again." });
  });

  app.get("/v1/health", async (_, reply) => {
    if (!(store instanceof MemoryStore)) {
      try { await store.checkDatabase(); }
      catch { return reply.code(503).send({ ok: false, error: "Database unavailable." }); }
    }
    return {
      ok: true,
      product: "VELPORT",
      executionFeeBps: EXECUTION_FEE_BPS,
      executionDisabled: executionDisabled(),
      store: store instanceof MemoryStore ? "memory" : "postgres",
    };
  });

  app.get("/v1/networks", async () => ({ networks: listNetworks() }));

  app.get("/v1/onyx/deploy", async () => deployManifest());

  app.get("/v1/onyx/account/:address", async (request, reply) => {
    const { address } = request.params as { address: string };
    if (address !== ONYX_DEPLOYER) return reply.code(400).send({ error: "This balance check is limited to the funded Onyx deployer." });
    const account = await readOnyxAccount(address);
    if (!account) return reply.code(404).send({ error: "The account does not exist on Onyx." });
    return { chainId: "onyx-1", address, ...account, reserveUgnot: "100000000" };
  });

  const markets = options.markets ?? marketReader();
  app.get("/v1/markets/onyx-1/tokens", async () => {
    const [report, projects] = await Promise.all([markets(), store.listPublicProjects({ allCheckouts: true })]);
    return withProjects(report, projects);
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
    return {
      projects,
      ...cachedDeployments(),
      note: "Live means a public qeval reached the package. It is not a volume, holder, or price ranking.",
    };
  });

  app.get("/v1/onyx/deployments", async () => deploymentSnapshot());

  app.get("/v1/notifications", async (request, reply) => {
    const projectId = (request.query as { projectId?: string }).projectId;
    if (!projectId) return reply.code(400).send({ error: "Select a project to see purchase notifications." });
    await projectRole(request, projectId, memberRoles);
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
      const status = id === "onyx-1" ? await onyx.status() : await readNetworkStatus(id);
      return { id, configuredChainId: network.chainId, live: status };
    } catch (error) {
      return reply.code(503).send({ error: error instanceof Error ? error.message : "Status failed." });
    }
  });

  app.get("/v1/tokens", async () => ({
    tokens: ONYX_ASSETS.map(asset => ({
      id: asset.key, chainId: "onyx-1", name: asset.name, decimals: asset.decimals,
      symbol: asset.key === WUGNOT.tokenKey ? WUGNOT.symbol : asset.symbol,
      packagePath: asset.key.slice(0, asset.key.lastIndexOf(".")),
      verified: asset.key === WUGNOT.tokenKey || asset.key === GNOSWAP.gnsTokenKey,
      swap: asset.swap,
    })),
    bridge: BRIDGE.assets,
  }));

  app.get("/v1/projects", async () => ({
    projects: await store.listPublicProjects(),
  }));

  app.get("/v1/projects/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const project = await store.findProject(id);
    if (!project) return reply.code(404).send({ error: "Project not found." });
    const widgets = await store.listProjectWidgets(project.id);
    const requested = (request.query as { widget?: string }).widget;
    const widget = requested ? widgets.find((item) => item.id === requested) : widgets.find((item) => !item.paused);
    return { project, widget: widget ?? null };
  });

  app.get("/v1/me/projects", async (request, reply) => {
    const current = await session(request);
    if (!current) return reply.code(401).send({ error: "Sign in with Adena to see your projects." });
    return { projects: await store.listMemberProjects(current.address, current.chainId) };
  });

  app.get("/v1/projects/:id/widgets", async (request) => {
    const { id } = request.params as { id: string };
    await projectRole(request, id, memberRoles);
    return { widgets: await store.listProjectWidgets(id) };
  });

  app.get("/v1/projects/:id/team", async (request) => {
    const { id } = request.params as { id: string };
    await projectRole(request, id, memberRoles);
    return { members: await store.listMembers(id) };
  });

  app.post("/v1/projects/:id/team", async (request, reply) => {
    const { id } = request.params as { id: string };
    const { project } = await projectRole(request, id, ["owner"]);
    const { address, role, remove } = (request.body ?? {}) as { address?: string; role?: Role; remove?: boolean };
    if (remove === true && address && address !== project.ownerAddress) {
      await store.removeMember(id, address);
      return { members: await store.listMembers(id) };
    }
    if (!address || !role || role === "owner" || !memberRoles.includes(role) || address === project.ownerAddress) {
      return reply.code(400).send({ error: "Provide a different wallet and a valid member role." });
    }
    try { assertGnoAddress(address); } catch { return reply.code(400).send({ error: "Enter a valid Gno wallet address." }); }
    await store.grantRole(id, address, role);
    return { members: await store.listMembers(id) };
  });

  app.post("/v1/projects", async (request, reply) => {
    const current = await session(request);
    if (!current) return reply.code(401).send({ error: "Sign in with Adena to register a project." });
    const body = (request.body ?? {}) as Partial<Project>;
    try {
      if (typeof body.name !== "string" || !body.name.trim() || body.name.length > 80) throw new Error("Enter a project name of 1 to 80 characters.");
      if (body.ownerAddress && body.ownerAddress !== current.address) throw new Error("The owner must be the signed-in wallet.");
      if (body.chainId && body.chainId !== current.chainId) throw new Error("The project must use the signed-in network.");
      const slug = slugify(body.slug || body.name);
      if (!slug) throw new Error("Use at least one letter or number in the project slug.");
      if (body.website && !["https:", "http:"].includes(new URL(body.website).protocol)) throw new Error("Enter a valid website URL.");
      const project = await store.createProject({
        name: body.name,
        slug,
        description: body.description || "",
        category: body.category || "Infrastructure",
        website: body.website || "",
        ownerAddress: current.address,
        chainId: current.chainId,
        visibility: body.visibility === "unlisted" ? "unlisted" : "public",
        verification: "registered",
      });
      return reply.code(201).send({ project, note: "Registered means the record exists. It is not a security review." });
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : "Invalid project." });
    }
  });

  app.post("/v1/quotes/swap", async (request, reply) => {
    const body = (request.body ?? {}) as { chainId?: string; tokenIn?: string; tokenOut?: string; amountIn?: string; fee?: number; autoRoute?: boolean; slippageBps?: number };
    if (!body.chainId || !body.tokenIn || !body.tokenOut || !body.amountIn) {
      return reply.code(400).send({ error: "chainId, tokenIn, tokenOut, and amountIn are required." });
    }
    try {
      const quote = await quoteSwap({
        chainId: body.chainId,
        tokenIn: body.tokenIn,
        tokenOut: body.tokenOut,
        amountIn: body.amountIn,
        fee: body.fee ?? 3000, autoRoute: body.autoRoute === true,
        slippageBps: body.slippageBps ?? 50,
      });
      return { quote };
    } catch (error) {
      return reply.code(error instanceof OnyxUnavailable ? 503 : 400)
        .send({ error: error instanceof Error ? error.message : "Quote unavailable." });
    }
  });

  app.get("/v1/bridge/parameters/:asset", async (request, reply) => {
    const { asset } = request.params as { asset: string };
    if (asset !== "GNOT" && asset !== "BUBBLE") return reply.code(400).send({ error: "Choose GNOT or BUBBLE." });
    try {
      return await readBridgeParameters(asset);
    } catch {
      return reply.code(503).send({ error: "Could not verify mainnet bridge fees and limits. Try again shortly." });
    }
  });

  app.post("/v1/quotes/bridge", async (request, reply) => {
    const body = (request.body ?? {}) as { sourceChainId?: string; asset?: "GNOT" | "BUBBLE"; amount?: string; recipient?: string };
    if (!body.sourceChainId || (body.asset !== "GNOT" && body.asset !== "BUBBLE") || !body.amount || !body.recipient) {
      return reply.code(400).send({ error: "sourceChainId, asset, amount, and recipient are required." });
    }
    return { quote: quoteBridge({ sourceChainId: body.sourceChainId, asset: body.asset, amount: body.amount, recipient: body.recipient }) };
  });

  app.post("/v1/quotes/cross-chain", async () => {
    // A request body is not proof of a wallet balance or a current executable quote.
    return { route: composeSolanaToGno({ hasSolanaSwap: false, bridgeAssetHeld: false, hasGnoSwap: false }) };
  });

  app.post("/v1/tokens/preview", async (request, reply) => {
    try {
      const generated = generateGrc20(request.body as TokenDraft);
      return { generated };
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : "Invalid token draft." });
    }
  });

  app.get("/v1/portfolio/:address", async (request, reply) => {
    const { address } = request.params as { address: string };
    try {
      return { chainId: "onyx-1", assets: await readPortfolio(address) };
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : "Invalid wallet address." });
    }
  });

  app.post("/v1/builder/prepare", async (request, reply) => {
    const current = await session(request);
    if (!current) return reply.code(401).send({ error: "Sign in with Adena to prepare a builder action." });
    if (executionDisabled()) return reply.code(423).send({ error: "New transaction preparation is paused." });
    const body = (request.body ?? {}) as Record<string, unknown>;
    if (body.action === "registry") {
      const { project } = await projectRole(request, String(body.projectId ?? ""), ["owner"]);
      body.id = project.slug;
      body.commitment = createHash("sha256").update(JSON.stringify({
        name: project.name, description: project.description, website: project.website,
      })).digest("hex");
    }
    try {
      return builderTransaction(current, body);
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : "Builder transaction could not be prepared." });
    }
  });

  app.post("/v1/distribution/preview", async (request, reply) => {
    try {
      return previewDistribution((request.body ?? {}) as Record<string, unknown>);
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : "Invalid distribution." });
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

  app.get("/v1/projects/:id/links", async (request) => {
    const { id } = request.params as { id: string };
    await projectRole(request, id, memberRoles);
    return { links: await store.listLinks(id) };
  });

  app.post("/v1/widgets/:id/settings", async (request, reply) => {
    const { id } = request.params as { id: string };
    const widget = await store.getWidget(id);
    if (!widget) return reply.code(404).send({ error: "Widget not found." });
    await projectRole(request, widget.projectId, ["owner", "admin", "editor"]);
    const { origins, paused } = (request.body ?? {}) as { origins?: string[]; paused?: boolean };
    try {
      const sites = origins === undefined ? widget.origins : parseOrigins(origins);
      return { widget: await store.saveWidget({ ...widget, ...widgetBrand((request.body ?? {}) as object), origins: sites, paused: typeof paused === "boolean" ? paused : widget.paused }) };
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : "Check your website origins and images." });
    }
  });

  // Read-only Studio previews never create a bound quote or an intent.
  app.post("/v1/widgets/preview", async (request, reply) => {
    const { tokenIn, tokenOut, amountIn, fee, slippageBps, wrapNative, autoRoute } = (request.body ?? {}) as {
      tokenIn:string; tokenOut:string; amountIn:string; fee:number; autoRoute?:boolean; slippageBps:number; wrapNative:boolean;
    };
    try {
      assertTokenKey(tokenIn);
      assertTokenKey(tokenOut);
      if (tokenIn === tokenOut || ![100,500,3000,10000].includes(fee)) throw new Error("Check the token pair and fee tier.");
      if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps > 1000) throw new Error("Use 0 to 1000 basis points.");
      if (parseBaseUnits(amountIn) < 1n) throw new Error("Enter a positive amount.");
      const [inputDecimals, outputDecimals] = await Promise.all([tokenDecimals(tokenIn),tokenDecimals(tokenOut)]);
      const quote = await quoteSwap({chainId:"onyx-1",tokenIn,tokenOut,amountIn,fee,slippageBps,autoRoute:autoRoute === true});
      if (!quote.executable) return reply.code(409).send({error:quote.reason});
      return {quote:{
        inputToken:tokenIn,outputToken:tokenOut,amountIn,inputDecimals,outputDecimals,slippageBps,wrapNative,
        routing:quote.routing, expectedOutput:quote.expectedOutput,minimumOutput:quote.minimumOutput,priceImpactBps:quote.priceImpactBps,
        expiresAt:Date.parse(quote.expiresAt),routerFee:quote.estimatedFees.find(f=>f.label.includes("router"))?.amount,
      }};
    } catch (error) {
      return reply.code(400).send({error:error instanceof Error ? error.message : "Cannot preview this pool."});
    }
  });

  app.post("/v1/widgets", async (request, reply) => {
    const body = request.body as { projectId?: string; address?: string; name?: string; origins?: string[]; inputToken?: string; outputToken?: string; slippageBps?: number; primaryColor?: string; autoRoute?: boolean; fee?: number; wrapNative?: boolean };
    if (!body?.projectId) return reply.code(400).send({ error: "projectId is required." });
    await projectRole(request, body.projectId, ["owner", "admin", "editor"]);
    const fee = body.fee ?? 3000;
    if (![100, 500, 3000, 10000].includes(fee)) return reply.code(400).send({ error: "Fee tier must be 100, 500, 3000, or 10000." });
    const inputToken = body.inputToken || "gno.land/r/gnoland/wugnot.wugnot";
    if (body.wrapNative && inputToken !== "gno.land/r/gnoland/wugnot.wugnot") {
      return reply.code(400).send({ error: "Native wrapping only applies when the input token is wugnot." });
    }
    try {
      assertTokenKey(inputToken);
      const outputToken = body.outputToken || GNOSWAP.observedPools[0]!.token1;
      assertTokenKey(outputToken);
      if (inputToken === outputToken) throw new Error("Select two different tokens.");
      const slippageBps = body.slippageBps ?? 50;
      if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps > 1000) throw new Error("Slippage must be between 0 and 1000 basis points.");
      const origins = parseOrigins(body.origins ?? []);
      const [inputDecimals, outputDecimals] = await Promise.all([tokenDecimals(inputToken), tokenDecimals(outputToken)]);
      const widget = await store.saveWidget({
        inputDecimals, outputDecimals,
        projectId: body.projectId,
        name: body.name?.trim().slice(0, 80) || "Purchase widget",
        primaryColor: "#bda8ff",
        ...widgetBrand(body),
        backgroundColor: "#080C14",
        textColor: "#F4F7FA",
        theme: "dark",
        radius: 8,
        inputToken,
        outputToken,
        slippageBps,
        origins,
        mode: "swap",
        fee, autoRoute: body.autoRoute === true,
        wrapNative: Boolean(body.wrapNative),
      });
      return reply.code(201).send({ widget });
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : "Invalid widget." });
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
      quoteSwap,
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
      caller: body.caller, ready,
      client: body,
    });
    return reply.code(result.status).send(result.body);
  });

  app.get("/v1/widgets/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const widget = await store.getWidget(id);
    if (!widget) return reply.code(404).send({ error: "Widget not found." });
    const project = await store.getProject(widget.projectId);
    return { widget, project: project && { slug: project.slug, name: project.name } };
  });

  app.post("/v1/links", async (request, reply) => {
    const body = (request.body ?? {}) as { projectId?: string; widgetId?: string; amount?: string; referral?: string };
    if (!body.projectId) return reply.code(400).send({ error: "projectId is required." });
    await projectRole(request, body.projectId, ["owner", "admin", "editor"]);
    const widget = body.widgetId
      ? await store.getWidget(body.widgetId) : (await store.listProjectWidgets(body.projectId))[0];
    if (!widget || widget.paused || widget.projectId !== body.projectId) return reply.code(400).send({ error: "Create or select a widget for this project first." });
    try {
      if (body.amount && parseBaseUnits(body.amount) === 0n) throw new Error("Set a positive amount or leave the amount blank.");
      const link = await store.createLink({
        projectId: body.projectId, widgetId: widget.id, mode: "buy",
        inputToken: widget.inputToken, outputToken: widget.outputToken,
        amount: body.amount ? parseBaseUnits(body.amount).toString() : null,
        referral: body.referral?.trim().slice(0, 100) || "",
      });
      await store.track(link.projectId, "link_created");
      return reply.code(201).send({ link, path: `/l/${link.code}`, autoExecute: false });
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : "Invalid purchase link." });
    }
  });

  app.get("/v1/links/:code", async (request, reply) => {
    const { code } = request.params as { code: string };
    const link = await store.visitLink(code);
    if (!link) return reply.code(404).send({ error: "Link not found." });
    await store.track(link.projectId, "link_visit");
    const project = await store.getProject(link.projectId);
    return { link, project, autoExecute: false };
  });

  app.post("/v1/auth/challenge", async (request, reply) => {
    const body = request.body as { address?: string; chainId?: string };
    try {
      if (!body.address || !body.chainId) throw new Error("Address and chain are required.");
      assertGnoAddress(body.address);
      if (getNetwork(body.chainId)?.family !== "gno") throw new Error("Choose a supported Gno network.");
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
    const message = signInMessage({
      domain: challenge.domain, chainId: challenge.chainId, nonce: challenge.nonce,
      expiresAt: new Date(challenge.expiresAt).toISOString(),
    });
    if (body.message !== message) return reply.code(401).send({ error: "The signed message differs from the issued challenge." });
    const ok = await verifyAdenaProof(body.proof as Parameters<typeof verifyAdenaProof>[0], {
      signer: body.address,
      chainId: body.chainId,
      data: body.message,
    });
    if (!ok) return reply.code(401).send({ error: "The signature does not prove ownership of this address." });
    try {
      await store.consumeChallenge(challenge.nonce);
    } catch {
      return reply.code(401).send({ error: "The challenge expired or was already used." });
    }
    const prior = await session(request);
    if (prior) await store.deleteSession(prior.id);
    const signedIn = await store.openSession({ address: body.address, chainId: body.chainId, expiresAt: Date.now() + 12 * 60 * 60 * 1000 });
    reply.setCookie("velport_session", signedIn.id, { ...cookieOptions, maxAge: 12 * 60 * 60 });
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

  app.get("/v1/auth/session", async (request) => {
    const current = await session(request);
    return { session: current ? { address: current.address, chainId: current.chainId } : null };
  });

  app.post("/v1/auth/logout", async (request, reply) => {
    const current = await session(request);
    if (current) await store.deleteSession(current.id);
    return reply.clearCookie("velport_session", cookieOptions).send({ ok: true });
  });

  app.get("/v1/rewards", async (request, reply) => {
    reply.header("cache-control", "private, no-store");
    const current = await session(request);
    return rewardBoard(await store.rewardSnapshot(), current?.chainId === "onyx-1" ? current.address : undefined);
  });

  app.post("/v1/rewards/join", async (request, reply) => {
    const current = await session(request);
    if (!current || current.chainId !== "onyx-1") return reply.code(401).send({ error: "Sign in with Adena on Onyx first." });
    const raw = (request.body as { invite?: unknown } | undefined)?.invite ?? "";
    if (typeof raw !== "string" || (raw.trim() && !/^[a-f0-9]{12}$/i.test(raw.trim()))) {
      return reply.code(400).send({ error: "Enter the 12-character invitation code or leave it blank." });
    }
    const register = () => store.joinRewards(current.address, randomBytes(6).toString("hex"), raw.trim().toLowerCase());
    let result = await register();
    if (result === "retry") result = await register();
    if (result === "retry") return reply.code(503).send({ error: "Could not allocate an invite code. Please retry." });
    if (result === "invalid") return reply.code(400).send({ error: "This invitation is invalid or belongs to you." });
    if (result === "joined") return reply.code(409).send({ error: "This wallet already joined. Invitations can only be used once at enrollment." });
    return reply.code(201).send({ ok: true });
  });

  app.get("/v1/purchases/mine", async (request, reply) => {
    reply.header("cache-control", "private, no-store");
    const current = await session(request);
    if (!current || current.chainId !== "onyx-1") return reply.code(401).send({ error: "Sign in with Adena to see your activity." });
    return { purchases: await store.purchaseHistory(current.address), address: current.address };
  });

  // Browser loads describe placement only. They can never authorize purchases or award points.
  app.post("/v1/widgets/:id/open", async (request, reply) => {
    const widget = await store.getWidget((request.params as { id: string }).id);
    if (!widget || widget.paused) return reply.code(404).send({ error: "Widget unavailable." });
    const { visit, linkCode } = (request.body ?? {}) as { visit?: string; linkCode?: string };
    if (typeof visit !== "string" || !/^[a-f0-9-]{36}$/.test(visit)) return reply.code(400).send({ error: "Invalid visit." });
    const parent = request.headers["x-velport-parent"];
    if (parent !== undefined && (typeof parent !== "string" || !widget.origins.includes(parent))) {
      return reply.code(403).send({ error: "Website not allowed." });
    }
    if (linkCode && (typeof linkCode !== "string" || parent || (await store.getLink(linkCode))?.widgetId !== widget.id)) {
      return reply.code(400).send({ error: "This link does not match the widget." });
    }
    await store.openCheckout({ visit, widget: widget.id, placement: parent ? "embed:" + parent : linkCode ? "link:" + linkCode : "hosted" });
    return { ok: true };
  });

  app.post("/v1/purchase/quote", async (request, reply) => {
    const body = (request.body ?? {}) as {
      visit?: string; amountIn?: string; widgetId?: string; linkCode?: string; tokenIn?: string; tokenOut?: string;
      chainId?: string; fee?: number; autoRoute?: boolean; slippageBps?: number; wrapNative?: boolean;
    };
    const link = body.linkCode ? await store.getLink(body.linkCode) : null;
    if (body.linkCode && !link) return reply.code(404).send({ error: "Purchase link not found." });
    const widgetId = link ? link.widgetId : body.widgetId;
    const widget = widgetId ? await store.getWidget(widgetId) : link ? (await store.listProjectWidgets(link.projectId))[0] : null;
    if ((link || widgetId) && (!widget || (link && widget.projectId !== link.projectId))) return reply.code(409).send({ error: "This purchase has no configured widget." });
    if (widget?.paused) return reply.code(409).send({ error: "This widget is paused." });
    const project = widget ? await store.getProject(widget.projectId) : null;
    if (widget && !project) return reply.code(404).send({ error: "Project not found." });
    const tokenIn = link?.inputToken || widget?.inputToken || body.tokenIn || WUGNOT.tokenKey;
    const tokenOut = link?.outputToken || widget?.outputToken || body.tokenOut || VPTS_TOKEN;
    const wrapNative = widget ? widget.wrapNative : Boolean(body.wrapNative);
    if (wrapNative && tokenIn !== WUGNOT.tokenKey) return reply.code(400).send({ error: "Wrapping requires wugnot as the input token." });
    const result = await createPurchaseQuote({
      store, widgetId: link ? `link:${link.code}` : widget?.id ?? "trade",
      projectId: project?.id ?? null, chainId: project?.chainId ?? body.chainId ?? "onyx-1",
      tokenIn, tokenOut, fee: widget?.fee ?? body.fee ?? 3000,
      autoRoute: widget ? widget.autoRoute === true : body.autoRoute === true,
      slippageBps: widget?.slippageBps ?? body.slippageBps ?? 50, wrapNative,
      amountIn: link?.amount ?? body.amountIn ?? "", parentOrigin: origin,
      widgetVersion: widget?.version,
      inputDecimals: widget?.inputDecimals ?? ONYX_ASSETS.find(asset => asset.key === tokenIn)?.decimals,
      outputDecimals: widget?.outputDecimals ?? ONYX_ASSETS.find(asset => asset.key === tokenOut)?.decimals,
      referral: link?.referral, quoteSwap, visit: body.visit,
      placement: link ? "link:" + link.code : widget ? "hosted" : undefined,
    });
    return reply.code(result.status).send(result.body);
  });

  app.get("/v1/purchase/:quote/status", async (request, reply) => {
    const { quote } = request.params as { quote: string };
    const bound = await store.getBoundQuote(quote);
    const intent = bound?.intentId ? await store.getIntent(bound.intentId) : null;
    if (!intent?.hash) return reply.code(404).send({ error: "Purchase has not been submitted." });
    const received = bound?.chainId === "onyx-1" && intent.status === "confirmed"
      ? await readSwapResult(intent.hash, bound).catch(() => null) : null;
    return { status: intent.status, hash: intent.hash, received };
  });

  app.post("/v1/purchase/prepare", async (request, reply) => {
    if (executionDisabled()) return reply.code(423).send({ error: "New purchase preparation is paused." });
    const body = (request.body ?? {}) as PurchaseClient & { quoteId?: string };
    if (!body.quoteId || !body.caller) return reply.code(400).send({ error: "A quote and caller are required." });
    const result = await prepareWidgetPurchase({ store, quoteId: body.quoteId, caller: body.caller, client: body, ready });
    return reply.code(result.status).send(result.body);
  });

  app.post("/v1/transactions/:id/refresh", async (request, reply) => {
    const { id } = request.params as { id: string };
    const intent = await store.getIntent(id);
    if (!intent?.hash) return reply.code(409).send({ error: "This intent has no transaction hash yet." });
    return reconcileIntent(store, intent);
  });

  app.post("/v1/transactions/:id/hash", async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = (request.body ?? {}) as { hash?: string; confirmed?: boolean };
    if (typeof body.hash !== "string" || !/^[0-9a-fA-F]{64}$/.test(body.hash)) {
      return reply.code(400).send({ error: "Enter a chain hash as 64 hexadecimal characters." });
    }
    if (!await store.getIntent(id)) return reply.code(404).send({ error: "Intent not found." });
    const intent = await store.submitIntent(id, body.hash.toLowerCase());
    if (!intent) return reply.code(409).send({ error: "This hash conflicts with an existing submission." });
    return { intent, attribution: null, ignoredClientConfirmation: Boolean(body.confirmed) };
  });

  app.get("/v1/analytics/projects/:id", async (request) => {
    const { id } = request.params as { id: string };
    const key = /^Bearer ((?:vlp|gnp)_[0-9a-f]{48})$/.exec(request.headers.authorization ?? "")?.[1];
    const project = key && await store.verifyApiKey(id, key)
      ? await store.getProject(id) : (await projectRole(request, id, memberRoles)).project;
    if (!project) throw Object.assign(new Error("Project not found."), { statusCode: 404 });
    const analytics = await store.projectAnalytics(id);
    return {
      projectId: id,
      verification: project.verification,
      campaigns: campaigns(await store.campaignRows(id)),
      events: analytics.events,
      confirmedAttributed: analytics.confirmedAttributed,
      note: "Wallet addresses are not unique humans. Local and demo activity is excluded.",
    };
  });

  app.get("/v1/projects/:id/developers", async (request) => {
    const { id } = request.params as { id: string };
    await projectRole(request, id, ["owner", "developer"]);
    return { keys: await store.listApiKeys(id), webhooks: await store.listWebhooks(id) };
  });

  app.post("/v1/projects/:id/keys", async (request, reply) => {
    const { id } = request.params as { id: string };
    await projectRole(request, id, ["owner", "developer"]);
    return reply.code(201).send({ key: await store.issueApiKey(id) });
  });

  app.post("/v1/projects/:id/keys/:key/revoke", async (request) => {
    const { id, key } = request.params as { id: string; key: string };
    await projectRole(request, id, ["owner", "developer"]);
    await store.revokeApiKey(id, key);
    return { keys: await store.listApiKeys(id) };
  });

  app.post("/v1/webhooks", async (request, reply) => {
    const body = request.body as { projectId?: string; address?: string; url?: string };
    if (!body?.projectId || !body.url) return reply.code(400).send({ error: "projectId and url are required." });
    await projectRole(request, body.projectId, ["owner", "developer"]);
    try {
      const url = assertPublicWebhookUrl(body.url);
      const row = await store.addWebhook(body.projectId, url.toString());
      return reply.code(201).send({ webhook: row, signing: process.env.WEBHOOK_SECRET ? "Signed deliveries enabled." : "Delivery paused until a signing secret is configured." });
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
