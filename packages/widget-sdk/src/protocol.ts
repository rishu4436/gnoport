export const WIDGET_CHANNEL = "velport.widget.v1";
const LEGACY_CHANNEL = "gnoport.widget.v1";

export type WidgetEventName =
  | "open"
  | "close"
  | "review_closed"
  | "quote_error"
  | "loaded"
  | "wallet_error"
  | "wallet_connected"
  | "quote_received"
  | "review_opened"
  | "signature_requested"
  | "submitted"
  | "confirmed"
  | "failed"
  | "bridge_initiated"
  | "bridge_completed"
  | "recovery_required";

export interface WidgetEnvelope<T> {
  readonly channel: typeof WIDGET_CHANNEL;
  readonly type: WidgetEventName | "config" | "resize";
  readonly widgetId: string;
  readonly payload: T;
}

export function isAllowedOrigin(origin: string, allowlist: readonly string[]): boolean {
  return allowlist.some((allowed) => allowed === origin);
}

export function parseEnvelope(data: unknown, origin: string, allowlist: readonly string[]): WidgetEnvelope<unknown> | null {
  if (!isAllowedOrigin(origin, allowlist)) return null;
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  if (record.channel !== WIDGET_CHANNEL && record.channel !== LEGACY_CHANNEL) return null;
  if (typeof record.widgetId !== "string" || typeof record.type !== "string") return null;
  return {
    channel: WIDGET_CHANNEL,
    type: record.type as WidgetEnvelope<unknown>["type"],
    widgetId: record.widgetId,
    payload: record.payload,
  };
}

export function signingSession(input: { widgetId: string; origin: string; nonce: string; expiresAtMs: number; nowMs: number }): { ok: true } | { ok: false; reason: string } {
  if (input.expiresAtMs <= input.nowMs) return { ok: false, reason: "The signing session expired." };
  if (!input.origin.startsWith("https://") && !input.origin.startsWith("http://127.0.0.1") && !input.origin.startsWith("http://localhost")) {
    return { ok: false, reason: "The host origin is not allowed." };
  }
  if (input.nonce.length < 16) return { ok: false, reason: "The signing nonce is invalid." };
  if (!input.widgetId) return { ok: false, reason: "Missing widget id." };
  return { ok: true };
}
