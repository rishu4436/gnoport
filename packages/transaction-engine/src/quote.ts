import { getNetwork } from "@velport/config";
import { parseBaseUnits } from "@velport/validation";

export interface QuoteStep {
  readonly chainId: string;
  readonly protocol: string;
  readonly inputToken: string;
  readonly outputToken: string;
  readonly inputAmount: string;
  readonly expectedOutput: string;
}

export interface SwapQuote {
  readonly quoteId: string;
  readonly chainId: string;
  readonly inputToken: string;
  readonly outputToken: string;
  readonly inputAmount: string;
  readonly expectedOutput: string;
  readonly minimumOutput: string;
  readonly routing?: {
    readonly checked: number;
    readonly routes: readonly { route: string; fee: number; expectedOutput: string }[];
  };
  readonly routeSteps: readonly QuoteStep[];
  readonly estimatedFees: readonly { label: string; amount: string; token: string }[];
  readonly priceImpactBps: number | null;
  readonly quotedAt: string;
  readonly expiresAt: string;
  readonly blockHeight: string | null;
  readonly executable: boolean;
  readonly reason: string;
  readonly source: string;
}

export function assertQuoteFresh(quote: SwapQuote, nowMs: number): void {
  if (!quote.executable) {
    throw new Error(quote.reason || "This quote cannot be executed.");
  }
  if (Date.parse(quote.expiresAt) <= nowMs) {
    throw new Error("This quote has expired. Request a new one.");
  }
  parseBaseUnits(quote.inputAmount);
  parseBaseUnits(quote.expectedOutput);
  parseBaseUnits(quote.minimumOutput);
  if (BigInt(quote.minimumOutput) > BigInt(quote.expectedOutput)) {
    throw new Error("Minimum output is above the expected output.");
  }
}

export function assertExecutionNetwork(chainId: string, purpose: "read" | "execute"): void {
  const network = getNetwork(chainId);
  if (!network) throw new Error(`Unknown network ${chainId}.`);
  if (purpose === "execute" && !network.featureFlags.executionEnabled) {
    throw new Error(network.featureFlags.reason);
  }
  if (purpose === "execute" && network.family === "gno" && !network.capabilities.gnoswapExecution && chainId !== "gno-local") {
    throw new Error(`${network.name} does not have swap execution enabled.`);
  }
}

export function rejectCrossNetworkConfig(quoteChainId: string, walletChainId: string, manifestChainId: string): void {
  if (quoteChainId !== walletChainId || quoteChainId !== manifestChainId) {
    throw new Error(
      `Refusing to build a ${walletChainId} transaction from a ${quoteChainId} quote and a ${manifestChainId} manifest.`,
    );
  }
}
