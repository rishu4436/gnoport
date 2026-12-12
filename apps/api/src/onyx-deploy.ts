import { onyx } from "@velport/gno-client";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GNOSWAP, WUGNOT } from "@velport/config";

export const ONYX_DEPLOYER = "g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54";
export const ONYX_CUSTOMER = "g1e7539ukyrlqs955v7e4u7wg3tj6whkwarwvdex";
export const ONYX_RPC = "https://rpc.onyx.testnets.gno.land:443";
export const RESERVE_UGNOT = "100000000";
export const VPTS_TOKEN = `gno.land/r/${ONYX_DEPLOYER}/vpts.VPTS`;
/** First block after CreatePool. Candle reads start here and page forward. */
export const VPTS_POOL_HEIGHT = 1639153;
/** 30 GNOT. Live DrySwapRoute on 2026-12-05 returned 128063199 GNS base units, above the 100000000 pool fee. */
export const GNS_SWAP_IN = "30000000";
export const GNS_SWAP_MIN_OUT = "120000000";

const PACKAGES: { dir: string; name: string; kind: "r" | "p" }[] = [
  { dir: "registry", name: "portregistry", kind: "r" },
  { dir: "campaign", name: "portcampaign", kind: "r" },
  { dir: "receipts", name: "portreceipts", kind: "r" },
  { dir: "sampletoken", name: "sampletoken", kind: "r" },
  { dir: "vpts", name: "vpts", kind: "r" },
  { dir: "vesting", name: "vesting_math", kind: "p" },
  { dir: "distribution", name: "distribution", kind: "p" },
];

function repoRoot(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
}

export function deployManifest() {
  const root = path.join(repoRoot(), "contracts", "gno");
  const packages = PACKAGES.map((item) => {
    const dir = path.join(root, item.dir);
    const files = readdirSync(dir)
      .filter((name) => name === "gnomod.toml" || (name.endsWith(".gno") && !name.endsWith("_test.gno")))
      .sort()
      .map((name) => ({ name, body: readFileSync(path.join(dir, name), "utf8") }));
    return {
      name: item.name,
      path: `gno.land/${item.kind}/${ONYX_DEPLOYER}/${item.name}`,
      deposit: "8000000ugnot",
      files,
    };
  });
  const input = WUGNOT.tokenKey;
  const output = GNOSWAP.gnsTokenKey;
  return {
    chainId: "onyx-1",
    rpcUrl: ONYX_RPC,
    creator: ONYX_DEPLOYER,
    reserveUgnot: RESERVE_UGNOT,
    packages,
    gnsSwap: {
      inputToken: input,
      outputToken: output,
      amountIn: GNS_SWAP_IN,
      minimumOutput: GNS_SWAP_MIN_OUT,
      route: `${input}:${output}:3000`,
      reason: "Buys GNS from the existing WUGNOT/GNS 3000 pool. MintGns is emission-contract only.",
    },
    pool: {
      token0: `gno.land/r/${ONYX_DEPLOYER}/vpts.VPTS`,
      token1: WUGNOT.tokenKey,
      fee: 3000,
      sqrtPriceX96: GNOSWAP.sqrtPriceOneX96,
      creationFee: GNOSWAP.poolCreationFeeGns,
      poolAddress: GNOSWAP.poolAddress,
      gnsPackage: GNOSWAP.gnsPackage,
    },
  };
}

export async function readOnyxAccount(address: string): Promise<{ coins: string; sequence: string; accountNumber: string } | null> {
  const response = await onyx.read(`${ONYX_RPC}/abci_query?path=%22auth/accounts/${address}%22`);
  if (!response.ok) return null;
  const body = (await response.json()) as { result?: { response?: { ResponseBase?: { Data?: string } } } };
  const raw = body.result?.response?.ResponseBase?.Data;
  if (!raw) return null;
  const decoded = Buffer.from(raw, "base64").toString("utf8");
  if (decoded === "null") return null;
  const parsed = JSON.parse(decoded) as { BaseAccount?: { coins?: string; sequence?: string; account_number?: string } };
  const account = parsed.BaseAccount;
  if (!account?.coins) return null;
  return { coins: account.coins, sequence: account.sequence ?? "0", accountNumber: account.account_number ?? "" };
}
