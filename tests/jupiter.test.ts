import { describe, expect, it } from "vitest";
import { jupiterQuote, SOLANA_MINTS } from "@velport/solana-client";

describe("Jupiter", () => {
  it("marks a token the API calls untradable as unavailable", async () => {
    const quote = await jupiterQuote(
      { inputMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", outputMint: SOLANA_MINTS.GNOT, amount: "1000000" },
      async () => new Response(JSON.stringify({ error: "The token is not tradable", errorCode: "TOKEN_NOT_TRADABLE" }), { status: 400 }),
    );
    expect(quote.available).toBe(false);
    expect(quote.errorCode).toBe("TOKEN_NOT_TRADABLE");
    expect(quote.outAmount).toBeNull();
  });
});