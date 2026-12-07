import { gnoEval } from "@velport/gno-client";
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

function packageMissing(log: string): boolean {
  return /not found|InvalidPkgPath|unknown package/i.test(log);
}

export async function readOnyxDeployments(fetchImpl?: typeof fetch): Promise<{ path: string; live: boolean; detail: string }[]> {
  const rows = await Promise.all(CHECKS.map(async (check) => {
    const result = await gnoEval(ONYX_RPC, check.expression, fetchImpl).catch(() => null);
    if (!result) return { path: check.path, live: false, detail: "Onyx RPC unavailable." };
    const live = result.ok || (result.log.length > 0 && !result.log.startsWith("RPC HTTP") && !packageMissing(result.log));
    return { path: check.path, live, detail: result.ok ? result.data.slice(0, 180) : result.log.slice(0, 180) };
  }));
  return rows;
}
