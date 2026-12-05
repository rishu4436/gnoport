import { BRIDGE } from "@velport/config";

export const SOLANA_MINTS = {
  GNOT: BRIDGE.solana.gnotMint,
  BUBBLE: BRIDGE.solana.bubbleMint,
} as const;

export interface SolanaQuote {
  readonly available: boolean;
  readonly reason: string;
  readonly outAmount: string | null;
  readonly errorCode: string | null;
}

/** Asks Jupiter for a quote. A network or empty response is unavailable, not a zero-output swap. */
export async function jupiterQuote(input: { inputMint: string; outputMint: string; amount: string }, fetchImpl: typeof fetch = fetch): Promise<SolanaQuote> {
  const url = new URL("https://lite-api.jup.ag/swap/v1/quote");
  url.searchParams.set("inputMint", input.inputMint);
  url.searchParams.set("outputMint", input.outputMint);
  url.searchParams.set("amount", input.amount);
  url.searchParams.set("slippageBps", "50");
  try {
    const response = await fetchImpl(url);
    const body = (await response.json()) as { outAmount?: string; error?: string; errorCode?: string };
    if (!response.ok || body.error) {
      return { available: false, reason: body.error || `Jupiter returned HTTP ${response.status}.`, outAmount: null, errorCode: body.errorCode ?? null };
    }
    if (!body.outAmount || body.outAmount === "0") {
      return { available: false, reason: "Jupiter did not return an output amount for these mints.", outAmount: null, errorCode: body.errorCode ?? null };
    }
    return { available: true, reason: "Jupiter returned an output amount. Execution is still a separate signed transaction.", outAmount: body.outAmount, errorCode: null };
  } catch (error) {
    return { available: false, reason: error instanceof Error ? error.message : "Jupiter could not be reached.", outAmount: null, errorCode: null };
  }
}
