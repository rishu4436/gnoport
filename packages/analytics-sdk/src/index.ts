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

export function confirmIntent(input: {
  chainStatus: "submitted" | "confirmed" | "failed" | "unknown";
  matched: boolean;
  duplicate: boolean;
  attribution: AttributionInput;
}): { status: "submitted" | "confirmed" | "failed" | "unknown"; count: boolean; reason: string } {
  if (input.chainStatus === "failed") return { status: "failed", count: false, reason: "The chain reports this transaction as failed." };
  if (input.chainStatus !== "confirmed") return { status: input.chainStatus, count: false, reason: "The chain has not confirmed this hash." };
  if (!input.matched) return { status: "submitted", count: false, reason: "The hash succeeded, but it does not match the saved intent." };
  if (input.duplicate || input.attribution.alreadyCounted) {
    return { status: "confirmed", count: false, reason: "This transaction hash was already counted on this chain." };
  }
  const decision = attributeTransaction(input.attribution);
  return { status: "confirmed", count: decision.countAsAdoption, reason: decision.reason };
}

export function uniqueAddresses(addresses: readonly string[]): number {
  return new Set(addresses.map((item) => item.trim())).size;
}
