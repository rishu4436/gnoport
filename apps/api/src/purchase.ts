import { getNetwork } from "@velport/config";
import type { BoundQuote, ProductStore } from "@velport/database";
import { buildPurchaseMessages, quoteExactInSingle, singleHopRoute, type QuoteRequest, type VmCall } from "@velport/gnoswap-adapter";
import type { SwapQuote } from "@velport/transaction-engine";
import { assertGnoAddress, parseBaseUnits } from "@velport/validation";

export interface PurchaseClient {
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
  if (client.route) return "The host cannot replace the route.";
  if (client.fee !== undefined) return "The host cannot change the fee tier.";
  return null;
}

function hostileQuoteField(client: PurchaseClient): string | null {
  if (client.tokenIn || client.tokenOut || client.outputToken || client.recipient || client.minimumOutput || client.route || client.fee !== undefined) {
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
  let amount = "";
  try {
    amount = parseBaseUnits(input.amountIn).toString();
  } catch (error) {
    return { status: 400, body: { error: error instanceof Error ? error.message : "Invalid amount." } };
  }
  const quoteSwap = input.quoteSwap ?? quoteExactInSingle;
  const quote = await quoteSwap({
    chainId: project.chainId,
    tokenIn: widget.inputToken,
    tokenOut: widget.outputToken,
    amountIn: amount,
    fee: widget.fee,
    slippageBps: widget.slippageBps,
    nowMs: input.nowMs,
  });
  if (!quote.executable) return { status: 409, body: { error: quote.reason, quote } };
  const bound = await input.store.saveBoundQuote({
    widgetId: widget.id,
    projectId: project.id,
    chainId: project.chainId,
    inputToken: widget.inputToken,
    outputToken: widget.outputToken,
    fee: widget.fee,
    amountIn: amount,
    expectedOutput: quote.expectedOutput,
    minimumOutput: quote.minimumOutput,
    route: singleHopRoute(widget.inputToken, widget.outputToken, widget.fee),
    slippageBps: widget.slippageBps,
    expiresAt: Date.parse(quote.expiresAt),
    parentOrigin: input.parentOrigin,
    wrapNative: widget.wrapNative,
  });
  return {
    status: 201,
    body: {
      quote: bound,
      locked: { inputToken: bound.inputToken, outputToken: bound.outputToken, amountIn: bound.amountIn, minimumOutput: bound.minimumOutput },
    },
  };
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
  widgetId: string;
  quoteId: string;
  caller: string;
  client: PurchaseClient;
  nowMs?: number;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const bound = await input.store.getBoundQuote(input.quoteId);
  if (!bound || bound.widgetId !== input.widgetId) return { status: 404, body: { error: "Quote not found." } };
  if (bound.consumed) return { status: 409, body: { error: "This quote was already submitted." } };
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
  const deadlineUnix = Math.floor(now / 1000) + 10 * 60;
  let messages: VmCall[];
  try {
    messages = buildPurchaseMessages({
      caller,
      quote: asSwapQuote(bound),
      route: bound.route,
      fee: bound.fee,
      deadlineUnix,
      referrer: "",
      nowMs: now,
      wrapNative: bound.wrapNative,
    });
  } catch (error) {
    return { status: 409, body: { error: error instanceof Error ? error.message : "The quote cannot be prepared." } };
  }
  let intentId = bound.intentId;
  if (!intentId) {
    const intent = await input.store.recordIntent({
      projectId: bound.projectId,
      chainId: bound.chainId,
      hash: null,
      status: "awaiting_signature",
      kind: "widget_purchase",
      environment: network.environment === "mainnet" ? "mainnet" : network.environment === "testnet" ? "testnet" : "local",
      referral: null,
      expectation: {
        caller,
        calls: messages.map((message) => ({
          pkgPath: message.value.pkg_path,
          func: message.value.func,
          args: [...message.value.args],
          send: message.value.send,
        })),
      },
    });
    intentId = intent.id;
    bound.intentId = intentId;
    await input.store.saveBoundQuoteRow(bound);
  }
  const intent = await input.store.getIntent(intentId);
  return {
    status: 200,
    body: {
      intent,
      messages,
      deadlineUnix,
      networkInfo: { chainId: network.chainId, rpcUrl: network.rpc[0] ?? "" },
      locked: {
        inputToken: bound.inputToken,
        outputToken: bound.outputToken,
        amountIn: bound.amountIn,
        minimumOutput: bound.minimumOutput,
        caller,
      },
    },
  };
}
