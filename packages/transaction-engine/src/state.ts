export const ROUTE_STATES = [
  "CREATED",
  "QUOTED",
  "AWAITING_SOURCE_SIGNATURE",
  "SOURCE_SUBMITTED",
  "SOURCE_CONFIRMED",
  "AWAITING_BRIDGE_SIGNATURE",
  "BRIDGE_SUBMITTED",
  "BRIDGE_PENDING",
  "BRIDGE_DELIVERED",
  "AWAITING_DESTINATION_SIGNATURE",
  "DESTINATION_SUBMITTED",
  "COMPLETED",
  "PAUSED",
  "FAILED",
  "RECOVERY_REQUIRED",
] as const;

export type RouteState = (typeof ROUTE_STATES)[number];

const TRANSITIONS: Record<RouteState, readonly RouteState[]> = {
  CREATED: ["QUOTED", "FAILED"],
  QUOTED: ["AWAITING_SOURCE_SIGNATURE", "FAILED"],
  AWAITING_SOURCE_SIGNATURE: ["SOURCE_SUBMITTED", "PAUSED", "FAILED"],
  SOURCE_SUBMITTED: ["SOURCE_CONFIRMED", "FAILED", "RECOVERY_REQUIRED"],
  SOURCE_CONFIRMED: ["AWAITING_BRIDGE_SIGNATURE", "AWAITING_DESTINATION_SIGNATURE", "COMPLETED", "RECOVERY_REQUIRED"],
  AWAITING_BRIDGE_SIGNATURE: ["BRIDGE_SUBMITTED", "PAUSED", "RECOVERY_REQUIRED"],
  BRIDGE_SUBMITTED: ["BRIDGE_PENDING", "FAILED", "RECOVERY_REQUIRED"],
  BRIDGE_PENDING: ["BRIDGE_DELIVERED", "PAUSED", "RECOVERY_REQUIRED"],
  BRIDGE_DELIVERED: ["AWAITING_DESTINATION_SIGNATURE", "COMPLETED", "RECOVERY_REQUIRED"],
  AWAITING_DESTINATION_SIGNATURE: ["DESTINATION_SUBMITTED", "PAUSED", "RECOVERY_REQUIRED"],
  DESTINATION_SUBMITTED: ["COMPLETED", "FAILED", "RECOVERY_REQUIRED"],
  COMPLETED: [],
  PAUSED: ["AWAITING_SOURCE_SIGNATURE", "AWAITING_BRIDGE_SIGNATURE", "AWAITING_DESTINATION_SIGNATURE", "FAILED"],
  FAILED: [],
  RECOVERY_REQUIRED: ["AWAITING_BRIDGE_SIGNATURE", "AWAITING_DESTINATION_SIGNATURE", "PAUSED", "FAILED", "COMPLETED"],
};

export function canTransition(from: RouteState, to: RouteState): boolean {
  return TRANSITIONS[from].includes(to);
}

export function transition(from: RouteState, to: RouteState): RouteState {
  if (!canTransition(from, to)) {
    throw new Error(`Route cannot move from ${from} to ${to}.`);
  }
  return to;
}

export function assetLocation(state: RouteState): string {
  switch (state) {
    case "CREATED":
    case "QUOTED":
    case "AWAITING_SOURCE_SIGNATURE":
    case "FAILED":
    case "PAUSED":
      return "Source wallet. No irreversible transfer has been confirmed.";
    case "SOURCE_SUBMITTED":
      return "Source transaction is submitted and not yet confirmed. Do not send it again.";
    case "SOURCE_CONFIRMED":
    case "AWAITING_BRIDGE_SIGNATURE":
    case "RECOVERY_REQUIRED":
      return "Source leg is confirmed. Assets are on the source chain until the next signed step.";
    case "BRIDGE_SUBMITTED":
    case "BRIDGE_PENDING":
      return "Bridge message is in flight. The transfer is not atomic and cannot be reversed here.";
    case "BRIDGE_DELIVERED":
    case "AWAITING_DESTINATION_SIGNATURE":
      return "Bridged assets are on the destination chain, in the destination wallet.";
    case "DESTINATION_SUBMITTED":
      return "Destination transaction is submitted. Wait for confirmation before retrying.";
    case "COMPLETED":
      return "Route completed. Confirm the destination balance in the wallet.";
  }
}
