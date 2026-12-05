export interface IntentRecord {
  readonly key: string;
  readonly chainId: string;
  readonly hash: string | null;
  readonly status: "prepared" | "awaiting_signature" | "submitted" | "included" | "confirmed" | "failed" | "unknown";
}

const TERMINAL = new Set(["submitted", "included", "confirmed"]);

export function shouldRebroadcast(existing: IntentRecord | null): boolean {
  if (!existing) return true;
  if (existing.hash && TERMINAL.has(existing.status)) return false;
  return existing.status === "prepared" || existing.status === "failed" || existing.status === "unknown";
}
