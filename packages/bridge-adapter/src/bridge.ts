import { BRIDGE, getNetwork } from "@velport/config";
import { assertGnoAddress, isSolanaAddress, parseBaseUnits } from "@velport/validation";

export type BridgeAsset = "GNOT" | "BUBBLE";

export interface BridgeQuote {
  readonly chainId: "gnoland-1";
  readonly asset: BridgeAsset;
  readonly amount: string;
  readonly fee: string;
  readonly destinationAmount: string;
  readonly minimum: string;
  readonly maximum: string;
  readonly destinationDomain: number;
  readonly executable: boolean;
  readonly reason: string;
  readonly trust: readonly string[];
}

const TRUST = [
  "Gno.land to Solana is checked by a light client of gno.land headers on Solana.",
  "Solana to gno.land is credited after two of three operator signers agree, until a Solana proof replaces that path.",
  "A burn below the fee is not paid automatically.",
  "The route is not atomic with any swap before or after it.",
  "VELPORT does not operate the bridge and does not custody the locked assets.",
] as const;

export function quoteBridge(input: {
  sourceChainId: string;
  asset: BridgeAsset;
  amount: string;
  recipient: string;
}): BridgeQuote {
  const asset = BRIDGE.assets[input.asset];
  const base = {
    chainId: "gnoland-1" as const,
    asset: input.asset,
    amount: input.amount,
    fee: asset.feeBaseUnits,
    destinationAmount: "0",
    minimum: asset.minimumBaseUnits,
    maximum: asset.maximumBaseUnits,
    destinationDomain: BRIDGE.hyperlaneDomain,
    executable: false,
    trust: TRUST,
  };
  const network = getNetwork(input.sourceChainId);
  if (!network) return { ...base, reason: "Unknown source network." };
  if (input.sourceChainId !== "gnoland-1") {
    return {
      ...base,
      reason: "The official bridge realms were not found on this network. Onyx returned package not found for hlgnot on 2026-12-05.",
    };
  }
  if (!isSolanaAddress(input.recipient)) {
    return { ...base, reason: "The Solana recipient must be a base58 address. Realm addresses are refused by the lock." };
  }
  let amount: bigint;
  try {
    amount = parseBaseUnits(input.amount);
  } catch (error) {
    return { ...base, reason: error instanceof Error ? error.message : "Invalid amount." };
  }
  const minimum = parseBaseUnits(asset.minimumBaseUnits);
  const maximum = parseBaseUnits(asset.maximumBaseUnits);
  const fee = parseBaseUnits(asset.feeBaseUnits);
  if (amount < minimum || amount > maximum) {
    return { ...base, reason: `Amount must be between ${asset.minimumBaseUnits} and ${asset.maximumBaseUnits} base units.` };
  }
  if (amount <= fee) {
    return { ...base, reason: "The amount must be greater than the bridge fee. The fee is taken from the sent coins or allowance." };
  }
  return {
    ...base,
    destinationAmount: amount.toString(),
    executable: network.capabilities.bridgeExecution && network.featureFlags.executionEnabled,
    reason: network.capabilities.bridgeExecution
      ? "Bridge parameters were read from gnoland-1. Execution still requires a wallet signature."
      : "Reference values only. Check current fees and limits on the official mainnet bridge. Sending is disabled.",
  };
}

export function transferRemoteMessage(input: {
  caller: string;
  asset: BridgeAsset;
  amount: string;
  recipient: string;
}): {
  type: "/vm.m_call";
  value: { caller: string; send: string; pkg_path: string; func: "TransferRemote"; args: string[] };
} {
  const quote = quoteBridge({ sourceChainId: "gnoland-1", asset: input.asset, amount: input.amount, recipient: input.recipient });
  if (quote.amount !== input.amount) throw new Error("Bridge amount failed validation.");
  assertGnoAddress(input.caller);
  if (!quote.executable && quote.reason.startsWith("Amount")) throw new Error(quote.reason);
  const amount = parseBaseUnits(input.amount);
  const fee = parseBaseUnits(quote.fee);
  if (amount < parseBaseUnits(quote.minimum) || amount > parseBaseUnits(quote.maximum)) {
    throw new Error(quote.reason);
  }
  const pkg = input.asset === "GNOT" ? BRIDGE.gnotLock : BRIDGE.bubbleLock;
  const send = input.asset === "GNOT" ? `${(amount + fee).toString()}ugnot` : "";
  return {
    type: "/vm.m_call",
    value: {
      caller: input.caller,
      send,
      pkg_path: pkg,
      func: "TransferRemote",
      args: [String(BRIDGE.hyperlaneDomain), input.recipient, input.amount],
    },
  };
}
