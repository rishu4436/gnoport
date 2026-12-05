export type AttributionKind = "confirmed" | "inferred" | "rejected";

export interface AttributionInput {
  readonly projectId: string;
  readonly intentProjectId: string;
  readonly transactionHash: string;
  readonly chainId: string;
  readonly confirmed: boolean;
  readonly environment: "local" | "demo" | "testnet" | "mainnet";
  readonly referralMatched: boolean;
  readonly alreadyCounted: boolean;
  readonly internalTest: boolean;
}

export interface AttributionDecision {
  readonly kind: AttributionKind;
  readonly countAsAdoption: boolean;
  readonly reason: string;
}

export function attributeTransaction(input: AttributionInput): AttributionDecision {
  if (input.internalTest || input.environment === "local" || input.environment === "demo") {
    return { kind: "rejected", countAsAdoption: false, reason: "Local and demonstration activity is not public adoption." };
  }
  if (!input.confirmed) {
    return { kind: "rejected", countAsAdoption: false, reason: "Only chain-confirmed transactions are counted." };
  }
  if (input.alreadyCounted) {
    return { kind: "rejected", countAsAdoption: false, reason: "This transaction hash was already counted on this chain." };
  }
  if (input.projectId !== input.intentProjectId) {
    return { kind: "rejected", countAsAdoption: false, reason: "The intent belongs to a different project." };
  }
  if (input.referralMatched) {
    return { kind: "confirmed", countAsAdoption: true, reason: "The transaction matches a referral field or prepared intent." };
  }
  return { kind: "inferred", countAsAdoption: true, reason: "The hash was confirmed, but the link is inferred from a preceding intent rather than an on-chain referral." };
}

export function uniqueAddresses(addresses: readonly string[]): number {
  return new Set(addresses.map((item) => item.trim())).size;
}
