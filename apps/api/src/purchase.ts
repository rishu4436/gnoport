import { OnyxUnavailable } from "@velport/gno-client";
import { getNetwork } from "@velport/config";
import type { BoundQuote, ProductStore } from "@velport/database";
import { buildPurchaseMessages, quoteExactInSingle, singleHopRoute, type QuoteRequest, type VmCall } from "@velport/gnoswap-adapter";
import type { SwapQuote } from "@velport/transaction-engine";
import { assertGnoAddress, parseBaseUnits } from "@velport/validation";

export interface PurchaseClient {
  visit?: string;
  chainId?: string;
  tokenIn?: string;
  tokenOut?: string;
  outputToken?: string;
  amountIn?: string;
  minimumOutput?: string;
  recipient?: string;
  caller?: string;
  fee?: number;
  route?: string;
  autoRoute?: boolean;
}

export type QuoteSwap = (request: QuoteRequest) => Promise<SwapQuote>;

export function rejectLockedOverrides(
  locked: { inputToken: string; outputToken: string; amountIn: string; minimumOutput: string; caller: string },
  client: PurchaseClient,
): string | null {
  if (client.tokenIn && client.tokenIn !== locked.inputToken) return "The host cannot change the input token.";
  if ((client.tokenOut && client.tokenOut !== locked.outputToken) || (client.outputToken && client.outputToken !== locked.outputToken)) {
    return "The host cannot change the output token.";
  }
  if (client.amountIn && client.amountIn !== locked.amountIn) return "The host cannot change the quoted amount.";
  if (client.minimumOutput && client.minimumOutput !== locked.minimumOutput) return "The host cannot change the minimum received.";
  if (client.recipient && client.recipient !== locked.caller) return "The output account is the signing wallet.";
  if (client.route || client.autoRoute !== undefined) return "The host cannot replace the route.";
  if (client.fee !== undefined) return "The host cannot change the fee tier.";
  return null;
}

function hostileQuoteField(client: PurchaseClient): string | null {
  if (client.tokenIn || client.tokenOut || client.outputToken || client.recipient || client.minimumOutput || client.route || client.autoRoute !== undefined || client.fee !== undefined) {
    return "The host cannot set token, recipient, fee, or minimum fields. Those come from the saved widget.";
  }
  return null;
}

export async function createWidgetQuote(input: {
  store: ProductStore;
  widgetId: string;
  parentOrigin: string;
  amountIn: string;
  client: PurchaseClient;
  quoteSwap?: QuoteSwap;
  nowMs?: number;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const widget = await input.store.getWidget(input.widgetId);
  if (!widget) return { status: 404, body: { error: "Widget not found." } };
  if (widget.paused) return { status: 409, body: { error: "This widget is paused." } };
  if (!input.parentOrigin || !widget.origins.includes(input.parentOrigin)) {
    return { status: 403, body: { error: "This origin is not allowed to use the widget." } };
  }
  const hostile = hostileQuoteField(input.client);
  if (hostile) return { status: 400, body: { error: hostile } };
  const project = await input.store.getProject(widget.projectId);
  if (!project) return { status: 404, body: { error: "Project not found." } };
  if (input.client.chainId && input.client.chainId !== project.chainId) {
    return { status: 400, body: { error: "The host cannot change the project chain." } };
  }
  return createPurchaseQuote({
    store: input.store, widgetId: widget.id, projectId: project.id, chainId: project.chainId,
    tokenIn: widget.inputToken, tokenOut: widget.outputToken, fee: widget.fee, autoRoute: widget.autoRoute,
    slippageBps: widget.slippageBps, wrapNative: widget.wrapNative, amountIn: input.amountIn,
    widgetVersion: widget.version, inputDecimals: widget.inputDecimals, outputDecimals: widget.outputDecimals,
    placement: "embed:" + input.parentOrigin, visit: input.client.visit,
    parentOrigin: input.parentOrigin, quoteSwap: input.quoteSwap, nowMs: input.nowMs,
  });
}

export async function createPurchaseQuote(input: QuoteRequest & {
  store: ProductStore;
  widgetId: string;
  projectId: string | null;
  wrapNative: boolean;
  parentOrigin: string;
  referral?: string;
  placement?: string;
  visit?: string;
  widgetVersion?: number;
  inputDecimals?: number;
  outputDecimals?: number;
  quoteSwap?: QuoteSwap;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  try {
    const amount = parseBaseUnits(input.amountIn).toString();
    if (amount === "0") throw new Error("Enter an amount greater than zero.");
    const quoteSwap = input.quoteSwap ?? quoteExactInSingle;
    const quote = await quoteSwap({
      chainId: input.chainId, tokenIn: input.tokenIn, tokenOut: input.tokenOut,
      amountIn: amount, fee: input.fee, autoRoute: input.autoRoute, slippageBps: input.slippageBps, nowMs: input.nowMs,
    });
    if (!quote.executable) return { status: 409, body: { error: quote.reason, quote } };
    const selected = quote.routing?.routes[0];
    const bound = await input.store.saveBoundQuote({
      placement: input.placement,
      visit: typeof input.visit === "string" && /^[a-f0-9-]{36}$/.test(input.visit) ? input.visit : undefined,
      widgetId: input.widgetId, projectId: input.projectId, chainId: input.chainId,
      inputToken: input.tokenIn, outputToken: input.tokenOut, fee: selected?.fee ?? input.fee,
      amountIn: amount, expectedOutput: quote.expectedOutput, minimumOutput: quote.minimumOutput,
      priceImpactBps: quote.priceImpactBps,
      routerFee: quote.estimatedFees.find((fee) => fee.label.includes("router"))?.amount,
      inputDecimals: input.inputDecimals, outputDecimals: input.outputDecimals, widgetVersion: input.widgetVersion,
      route: selected?.route ?? singleHopRoute(input.tokenIn, input.tokenOut, input.fee), routing: quote.routing,
      slippageBps: input.slippageBps, expiresAt: Date.parse(quote.expiresAt),
      parentOrigin: input.parentOrigin, wrapNative: input.wrapNative, referral: input.referral,
    });
    return { status: 201, body: { quote: bound } };
  } catch (error) {
    return { status: error instanceof OnyxUnavailable ? 503 : 400, body: { error: error instanceof Error ? error.message : "Quote unavailable." } };
  }
}

function asSwapQuote(bound: BoundQuote): SwapQuote {
  return {
    quoteId: bound.id,
    chainId: bound.chainId,
    inputToken: bound.inputToken,
    outputToken: bound.outputToken,
    inputAmount: bound.amountIn,
    expectedOutput: bound.expectedOutput,
    minimumOutput: bound.minimumOutput,
    routing: bound.routing,
    routeSteps: [
      {
        chainId: bound.chainId,
        protocol: "gnoswap-router-dryswaproute",
        inputToken: bound.inputToken,
        outputToken: bound.outputToken,
        inputAmount: bound.amountIn,
        expectedOutput: bound.expectedOutput,
      },
    ],
    estimatedFees: [],
    priceImpactBps: null,
    quotedAt: new Date(bound.expiresAt - 60_000).toISOString(),
    expiresAt: new Date(bound.expiresAt).toISOString(),
    blockHeight: null,
    executable: true,
    reason: "Locked widget quote.",
    source: "widget",
  };
}

export async function prepareWidgetPurchase(input: {
  store: ProductStore;
  widgetId?: string;
  quoteId: string;
  caller: string;
  ready?: () => Promise<{ rpcUrl: string }>;
  client: PurchaseClient;
  nowMs?: number;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const bound = await input.store.getBoundQuote(input.quoteId);
  if (!bound || (input.widgetId !== undefined && bound.widgetId !== input.widgetId)) return { status: 404, body: { error: "Quote not found." } };
  if (bound.consumed) return { status: 409, body: { error: "This quote was already submitted." } };
  if (bound.projectId) {
    const widgetId = bound.widgetId.startsWith("link:") ? (await input.store.getLink(bound.widgetId.slice(5)))?.widgetId : bound.widgetId;
    const widget = widgetId && await input.store.getWidget(widgetId);
    if (!widget || widget.paused || (bound.widgetVersion !== undefined && bound.widgetVersion !== widget.version)) {
      return { status: 409, body: { error: "This widget has changed or paused. Open a fresh purchase." } };
    }
  }
  const now = input.nowMs ?? Date.now();
  if (bound.expiresAt <= now) return { status: 409, body: { error: "This quote has expired. Request a new one." } };
  try {
    assertGnoAddress(input.caller);
  } catch (error) {
    return { status: 400, body: { error: error instanceof Error ? error.message : "Invalid caller." } };
  }
  const caller = input.caller;
  const rejected = rejectLockedOverrides(
    { inputToken: bound.inputToken, outputToken: bound.outputToken, amountIn: bound.amountIn, minimumOutput: bound.minimumOutput, caller },
    input.client,
  );
  if (rejected) return { status: 400, body: { error: rejected } };
  const network = getNetwork(bound.chainId);
  if (!network?.featureFlags.executionEnabled) {
    return { status: 409, body: { error: network?.featureFlags.reason ?? "Execution is disabled." } };
  }
  const rpcUrl = input.ready ? (await input.ready()).rpcUrl : network.rpc[0] ?? "";
  if (input.ready && bound.expiresAt <= Date.now()) return { status: 409, body: { error: "This quote expired. Request a new one." } };
  const deadlineUnix = Math.floor(now / 1000) + 10 * 60;
  let messages: VmCall[] = [];
  if (!bound.intentId) {
    try {
      messages = buildPurchaseMessages({
        caller, quote: asSwapQuote(bound), route: bound.route, fee: bound.fee,
        deadlineUnix, referrer: "", nowMs: now, wrapNative: bound.wrapNative,
      });
    } catch (error) {
      return { status: 409, body: { error: error instanceof Error ? error.message : "The quote cannot be prepared." } };
    }
  }
  const intent = bound.intentId ? await input.store.getIntent(bound.intentId) : await input.store.bindQuoteIntent(bound.id, {
    projectId: bound.projectId,
    chainId: bound.chainId,
    hash: null,
    status: "awaiting_signature",
    kind: bound.widgetId === "trade" ? "trade" : bound.widgetId.startsWith("link:") ? "link_purchase" : "widget_purchase",
    environment: network.environment === "mainnet" ? "mainnet" : network.environment === "testnet" ? "testnet" : "local",
    referral: bound.referral ?? null,
    expectation: {
      caller,
      deadlineUnix,
      memo: `VELPORT ${bound.id}`,
      calls: messages.map(({ value }) => ({ pkgPath: value.pkg_path, func: value.func, args: [...value.args], send: value.send })),
    },
  });
  const saved = intent?.expectation;
  if (!intent || !saved || intent.hash || saved.caller !== caller) {
    return { status: 409, body: { error: "This quote is already bound to another purchase. Request a new quote." } };
  }
  const savedDeadline = saved.deadlineUnix ?? Number(saved.calls.at(-1)?.args[6]);
  if (!savedDeadline || savedDeadline * 1000 <= now) return { status: 409, body: { error: "The saved transaction expired. Request a new quote." } };
  return {
    status: 200,
    body: {
      intent,
      messages: saved.calls.map((call) => ({
        type: "/vm.m_call", value: { caller: saved.caller, send: call.send, pkg_path: call.pkgPath, func: call.func, args: call.args },
      })),
      memo: saved.memo ?? `VELPORT ${intent.id}`,
      deadlineUnix: savedDeadline,
      networkInfo: { chainId: network.chainId, rpcUrl },
      quote: { routing: bound.routing, route: bound.route, expectedOutput: bound.expectedOutput, expiresAt: bound.expiresAt, wrapNative: bound.wrapNative,
        slippageBps: bound.slippageBps, priceImpactBps: bound.priceImpactBps, routerFee: bound.routerFee, inputDecimals: bound.inputDecimals, outputDecimals: bound.outputDecimals },
      locked: { inputToken: bound.inputToken, outputToken: bound.outputToken, amountIn: bound.amountIn, minimumOutput: bound.minimumOutput, caller },
    },
  };
}
