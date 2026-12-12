import { ONYX_ASSETS } from "@velport/config";
import { gnoEval, onyx } from "@velport/gno-client";
import { assertTokenKey, decimalsExpression, interpretDecimals } from "@velport/gnoswap-adapter";
import { ONYX_RPC } from "./onyx-deploy.js";

export async function tokenDecimals(key: string) {
  assertTokenKey(key);
  const asset = ONYX_ASSETS.find(item => item.key === key);
  if (asset) return asset.decimals;
  const result = await gnoEval(ONYX_RPC, decimalsExpression(key), onyx.read);
  const meta = interpretDecimals(result.data);
  if (!result.ok || !("decimals" in meta) || meta.decimals > 18) {
    throw new Error("Could not verify token decimals. Check that the GRC20 token exports GetDecimals on Onyx.");
  }
  return meta.decimals;
}
