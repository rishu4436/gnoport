import { setTimeout as delay } from "node:timers/promises";
import { getNetwork } from "@velport/config";
import { openStore, PostgresStore } from "@velport/database";
import { readTransaction } from "@velport/gno-client";
import { reconcileIntent } from "../../api/src/reconcile.js";

export interface TrackedTx {
  chainId: string;
  hash: string;
  status: "submitted" | "confirmed" | "failed" | "unknown";
}

export async function refreshTransaction(tx: TrackedTx, fetchImpl: typeof fetch = fetch): Promise<TrackedTx> {
  const rpc = getNetwork(tx.chainId)?.rpc[0];
  if (!rpc) return { ...tx, status: "unknown" };
  return { ...tx, status: await readTransaction(rpc, tx.hash, fetchImpl) };
}

async function main() {
  const store = await openStore();
  if (!(store instanceof PostgresStore)) throw new Error("The reconciliation worker needs the same DATABASE_URL as the API.");
  const stop = new AbortController();
  process.once("SIGTERM", () => stop.abort());
  process.once("SIGINT", () => stop.abort());
  let after = "";
  try {
    while (!stop.signal.aborted) {
      const pending = await store.listSubmittedIntents(25, after);
      await Promise.allSettled(pending.map((intent) => reconcileIntent(store, intent))).then((results) => {
        for (const [index, result] of results.entries()) {
          if (result.status === "rejected") console.error("Reconciliation failed", pending[index]?.id, result.reason);
        }
      });
      after = pending.length === 25 ? pending.at(-1)!.id : "";
      await delay(after ? 1_000 : 12_000, undefined, { signal: stop.signal }).catch(() => {});
    }
  } finally {
    await store.close();
  }
}

if (process.argv[1]?.endsWith("/index.ts")) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
