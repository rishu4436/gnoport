import { GNOSWAP, WUGNOT } from "@velport/config";
import { gnoEval, onyx } from "@velport/gno-client";
import { decimalsExpression, interpretDecimals } from "@velport/gnoswap-adapter";
import { ONYX_RPC, VPTS_TOKEN } from "./onyx-deploy.js";

export async function tokenDecimals(key: string) {
  if ([WUGNOT.tokenKey, GNOSWAP.gnsTokenKey, VPTS_TOKEN].some((value) => value === key)) return 6;
  const result = await gnoEval(ONYX_RPC, decimalsExpression(key), onyx.read);
  const meta = interpretDecimals(result.data);
  if (!result.ok || !("decimals" in meta) || meta.decimals > 18) {
    throw new Error("Could not verify token decimals. Check that the GRC20 token exports GetDecimals on Onyx.");
  }
  return meta.decimals;
}
