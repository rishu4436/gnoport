import { gnoEval, onyx } from "@velport/gno-client";
import { ONYX_DEPLOYER, ONYX_RPC } from "./onyx-deploy.js";

const CHECKS: { path: string; expression: string }[] = [
  { path: `gno.land/r/${ONYX_DEPLOYER}/vpts`, expression: `gno.land/r/${ONYX_DEPLOYER}/vpts.Render("")` },
  { path: `gno.land/r/${ONYX_DEPLOYER}/portregistry`, expression: `gno.land/r/${ONYX_DEPLOYER}/portregistry.Render("")` },
  { path: `gno.land/r/${ONYX_DEPLOYER}/portcampaign`, expression: `gno.land/r/${ONYX_DEPLOYER}/portcampaign.Render("")` },
  { path: `gno.land/r/${ONYX_DEPLOYER}/portreceipts`, expression: `gno.land/r/${ONYX_DEPLOYER}/portreceipts.Render("")` },
  { path: `gno.land/r/${ONYX_DEPLOYER}/sampletoken`, expression: `gno.land/r/${ONYX_DEPLOYER}/sampletoken.Render("")` },
  { path: `gno.land/p/${ONYX_DEPLOYER}/vesting_math`, expression: `gno.land/p/${ONYX_DEPLOYER}/vesting_math.Vested(100,0,0,10,10)` },
  { path: `gno.land/p/${ONYX_DEPLOYER}/distribution`, expression: `gno.land/p/${ONYX_DEPLOYER}/distribution.MarkClaimed` },
];

export async function readOnyxDeployments(fetchImpl: typeof fetch = onyx.read) {
  return Promise.all(CHECKS.map(async (check) => {
    const result = await gnoEval(ONYX_RPC, check.expression, fetchImpl).catch(() => null);
    return { path: check.path, live: result?.ok ?? false,
      detail: result?.ok ? result.data.slice(0, 180) : "Unable to verify this package on Onyx." };
  }));
}

// Only cache informational package checks, never an executable price.
let snapshot: ReturnType<typeof readOnyxDeployments> | undefined;
let checkedAt = 0;
let last: { deployments: Awaited<ReturnType<typeof readOnyxDeployments>>; checkedAt: number } | undefined;
export function cachedDeployments() {
  void deploymentSnapshot();
  return { deployments: last?.deployments ?? [], checkedAt: last?.checkedAt ?? null, checking: last?.checkedAt !== checkedAt };
}
export function deploymentSnapshot() {
  if (!snapshot || Date.now() - checkedAt > 30_000) {
    checkedAt = Date.now();
    const started = checkedAt;
    snapshot = readOnyxDeployments().then((deployments) => {
      if (started === checkedAt) last = { deployments, checkedAt: started };
      return deployments;
    });
  }
  const at = checkedAt;
  return snapshot.then((deployments) => ({ deployments, checkedAt: at }));
}
