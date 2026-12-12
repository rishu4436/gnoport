import { createHash } from "node:crypto";
import { GNOSWAP, ONYX_ASSETS, WUGNOT, getNetwork } from "@velport/config";
import type { Session } from "@velport/database";
import { gnoEval, onyx } from "@velport/gno-client";
import { createPoolMessages, mintPositionMessages, packagePathFromTokenKey } from "@velport/gnoswap-adapter";
import { addPackageMessage, generateGrc20, type TokenDraft } from "@velport/token-generator";
import { assertGnoAddress, isPackagePath, parseBaseUnits } from "@velport/validation";
import { ONYX_DEPLOYER, ONYX_RPC, readOnyxAccount } from "./onyx-deploy.js";

export function buildToken(session: Session, draft: TokenDraft) {
  const generated = generateGrc20({
    ...draft, owner: session.address, mintAuthority: session.address, recipient: session.address,
  });
  return { generated, messages: [addPackageMessage(session.address, generated)] };
}

export function builderTransaction(session: Session, body: Record<string, unknown>) {
  const network = getNetwork(session.chainId);
  if (!network?.featureFlags.executionEnabled || !network.capabilities.packageDeploy || session.chainId !== "onyx-1") {
    throw new Error("Builder execution is available on Onyx testnet.");
  }
  const caller = session.address;
  const start = Date.now();
  const string = (key: string) => String(body[key] ?? "").trim();
  const pair = { caller, token0: string("token0"), token1: string("token1"), fee: Number(body.fee) };
  const networkInfo = { chainId: network.chainId, rpcUrl: network.rpc[0] };
  switch (body.action) {
    case "token":
      return { ...buildToken(session, body.draft as TokenDraft), networkInfo };
    case "pool":
      return { messages: createPoolMessages({ ...pair, sqrtPriceX96: string("sqrtPriceX96") }), networkInfo };
    case "position":
      if (!GNOSWAP.feeTiers.some((fee) => fee === pair.fee)) throw new Error("Choose a supported fee tier.");
      return {
        messages: mintPositionMessages({
          ...pair, tickLower: Number(body.tickLower), tickUpper: Number(body.tickUpper),
          amount0Desired: string("amount0"), amount1Desired: string("amount1"),
          amount0Min: string("minimum0"), amount1Min: string("minimum1"),
          nowMs: start, deadlineUnix: Math.floor(start / 1000) + 10 * 60, mintTo: caller, referrer: "",
        }), networkInfo,
      };
    case "distribution": {
      const tokenPath = packagePathFromTokenKey(string("token"));
      const { rows } = previewDistribution(body);
      if (rows.length > 20) throw new Error("An immediate transfer batch supports up to 20 recipients.");
      return {
        messages: rows.map(({ address, amount }) => ({
          type: "/vm.m_call",
          value: { caller, send: "", pkg_path: tokenPath, func: "Transfer", args: [address, amount] },
        })), networkInfo,
      };
    }
    case "registry": {
      const id = string("id");
      const commitment = string("commitment");
      const tokenPath = string("tokenPath");
      if (!/^[a-z0-9][a-z0-9-]{0,46}[a-z0-9]$/.test(id) || !/^[a-f0-9]{64}$/.test(commitment)) {
        throw new Error("The project needs a valid Onyx registry ID and metadata commitment.");
      }
      if (tokenPath && (!isPackagePath(tokenPath) || !tokenPath.startsWith("gno.land/r/"))) throw new Error("Enter a Gno token realm path.");
      const pkg_path = `gno.land/r/${ONYX_DEPLOYER}/portregistry`;
      const messages = [{
        type: "/vm.m_call",
        value: { caller, send: "", pkg_path, func: body.update === true ? "SetMetadata" : "Create", args: [id, commitment] },
      }];
      if (tokenPath) messages.push({ type: "/vm.m_call", value: { caller, send: "", pkg_path, func: "RegisterToken", args: [id, tokenPath] } });
      return { messages, commitment, networkInfo };
    }
    case "campaign": {
      const id = string("id");
      const configuration = string("configuration");
      if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id) || configuration.length < 2 || configuration.length > 4000) {
        throw new Error("Enter a campaign ID of 2 to 64 characters and a configuration of up to 4,000 characters.");
      }
      const commitment = createHash("sha256").update(configuration).digest("hex");
      return {
        commitment, messages: [{
          type: "/vm.m_call",
          value: { caller, send: "", pkg_path: `gno.land/r/${ONYX_DEPLOYER}/portcampaign`,
            func: body.update === true ? "UpdateCommitment" : "Create", args: [id, commitment] },
        }], networkInfo,
      };
    }
    default: throw new Error("Choose a supported builder transaction.");
  }
}

export function previewDistribution(body: Record<string, unknown>) {
  const supply = parseBaseUnits(String(body.supply ?? ""));
  const days = Number(body.days);
  const cliff = Number(body.cliff);
  const elapsed = Number(body.elapsed);
  if (![days, cliff, elapsed].every(Number.isSafeInteger) || days <= 0 || cliff < 0 || cliff > days || elapsed < 0) {
    throw new Error("Enter a valid duration, cliff, and elapsed time in whole days.");
  }
  const entries = String(body.allocations ?? "").trim().split(/\r?\n/);
  if (entries.length > 200) throw new Error("Enter no more than 200 recipients.");
  const recipients = new Set<string>();
  let total = 0n;
  const rows = entries.map((line) => {
    const [address, baseUnits, ...extra] = line.split(",").map((part) => part.trim());
    if (!address || !baseUnits || extra.length || recipients.has(address)) {
      throw new Error("Enter each recipient once as wallet address,base units.");
    }
    assertGnoAddress(address);
    recipients.add(address);
    const amount = parseBaseUnits(baseUnits);
    if (amount <= 0n || amount > 9_223_372_036_854_775_807n) throw new Error("Each allocation must be positive and fit a Gno int64.");
    total += amount;
    const vested = elapsed < cliff ? 0n : amount * BigInt(Math.min(elapsed, days)) / BigInt(days);
    return { address, amount: amount.toString(), vested: vested.toString() };
  });
  if (total !== supply) throw new Error("Recipient allocations must add up to the total supply entered.");
  return { rows, total: supply.toString(), days, cliff, elapsed };
}

export async function readPortfolio(address: string) {
  assertGnoAddress(address);
  const bank = readOnyxAccount(address).catch(() => null);
  const tokens = ONYX_ASSETS.filter(asset => asset.swap).map(asset => ({
    symbol: asset.key === WUGNOT.tokenKey ? WUGNOT.symbol : asset.symbol,
    path: packagePathFromTokenKey(asset.key),
    decimals: asset.decimals,
  }));
  const balances = await Promise.all(tokens.map(async ({ symbol, path, decimals }) => {
    const result = await gnoEval(ONYX_RPC, `${path}.BalanceOf(address(${JSON.stringify(address)}))`, onyx.read).catch(() => null);
    return { symbol, balance: result?.ok ? /\("?([0-9]+)"? (?:u?int\d*|string)\)/.exec(result.data)?.[1] ?? null : null, decimals };
  }));
  const account = await bank;
  return [{ symbol: "GNOT", balance: account?.coins.match(/(?:^|,)(\d+)ugnot(?:,|$)/)?.[1] ?? null, decimals: 6 }, ...balances];
}
