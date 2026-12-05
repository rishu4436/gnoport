export type LegKind = "solana-swap" | "bridge" | "gno-swap";

export interface RouteLeg {
  readonly kind: LegKind;
  readonly available: boolean;
  readonly detail: string;
}

export interface ComposedRoute {
  readonly available: boolean;
  readonly atomic: false;
  readonly legs: readonly RouteLeg[];
  readonly summary: string;
}

export function composeSolanaToGno(input: {
  hasSolanaSwap: boolean;
  bridgeAssetHeld: boolean;
  hasGnoSwap: boolean;
}): ComposedRoute {
  const legs: RouteLeg[] = [
    {
      kind: "solana-swap",
      available: input.hasSolanaSwap,
      detail: input.hasSolanaSwap
        ? "A Solana quote was returned for the verified mint."
        : "No executable Solana route was verified. The wallet must already hold the bridge asset.",
    },
    {
      kind: "bridge",
      available: input.bridgeAssetHeld || input.hasSolanaSwap,
      detail: "Bridge only GNOT or BUBBLE. Arbitrary GRC-20 tokens are not bridged.",
    },
    {
      kind: "gno-swap",
      available: input.hasGnoSwap,
      detail: input.hasGnoSwap
        ? "A GnoSwap quote exists for the destination token."
        : "No executable GnoSwap quote. The route stops when the bridged asset arrives.",
    },
  ];
  const available = legs.every((leg) => leg.available);
  return {
    available,
    atomic: false,
    legs,
    summary: available
      ? "All three legs have a current quote. Each leg still needs its own signature, and a later failure does not unwind an earlier one."
      : "The full purchase route is not executable. GNOPORT will not invent the missing leg.",
  };
}
