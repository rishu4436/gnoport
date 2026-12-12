import { confirmIntent } from "@velport/analytics-sdk";
import { getNetwork } from "@velport/config";
import type { Intent, ProductStore } from "@velport/database";
import { onyx, readTransaction, readTransactionBody } from "@velport/gno-client";
import { matchSavedIntent } from "@velport/transaction-engine";
import { deliverWebhooks } from "./notify.js";

export async function reconcileIntent(store: ProductStore, intent: Intent) {
  const rpc = getNetwork(intent.chainId)?.rpc[0];
  if (!intent.hash || !rpc) throw new Error("This intent has no trackable transaction hash.");
  if (intent.status === "confirmed" || intent.status === "failed") {
    return { intent, chainStatus: intent.status, matched: intent.status === "confirmed", matchReason: "Final result recorded." };
  }

  const fetchWithTimeout: typeof fetch = (url, init) => (intent.chainId === "onyx-1" ? onyx.read : fetch)(url, { ...init, signal: AbortSignal.timeout(12_000) });
  const chainStatus = await readTransaction(rpc, intent.hash, fetchWithTimeout).catch(() => "unknown" as const);
  const bytes = chainStatus === "confirmed" && intent.expectation
    ? await readTransactionBody(rpc, intent.hash, fetchWithTimeout).catch(() => null)
    : null;
  const match = matchSavedIntent(intent.expectation, bytes);
  const decision = confirmIntent({
    chainStatus,
    matched: match.matched,
    duplicate: await store.hashAlreadyCounted(intent.chainId, intent.hash, intent.id),
    attribution: {
      projectId: intent.projectId ?? "", intentProjectId: intent.projectId ?? "",
      transactionHash: intent.hash, chainId: intent.chainId, confirmed: chainStatus === "confirmed",
      environment: intent.environment, referralMatched: false, alreadyCounted: intent.counted,
      internalTest: intent.environment === "local",
    },
  });
  const definitiveMismatch = chainStatus === "confirmed" && bytes !== null && !match.matched;
  if (decision.status === "confirmed" || decision.status === "failed" || definitiveMismatch) {
    const updated: Intent = {
      ...intent,
      status: definitiveMismatch ? "failed" : decision.status,
      counted: intent.counted || Boolean(decision.count && intent.projectId),
    };
    const body = decision.count && intent.projectId
      ? JSON.stringify({ hash: intent.hash, chainId: intent.chainId, kind: intent.kind, referral: intent.referral }) : null;
    const notice = await store.settleIntent(updated, body);
    if (notice && process.env.WEBHOOK_SECRET) {
      const hooks = await store.listWebhooks(notice.projectId);
      const delivery = await deliverWebhooks({ secret: process.env.WEBHOOK_SECRET, hooks, body: notice.body });
      if (delivery.delivered > 0) await store.markNotificationDelivered(notice.id);
    }
  }
  return {
    intent: await store.getIntent(intent.id) ?? intent,
    chainStatus,
    matched: match.matched,
    matchReason: definitiveMismatch ? match.reason : decision.reason,
  };
}
