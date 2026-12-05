import { GNOSWAP, WUGNOT } from "@velport/config";
import type { SwapQuote } from "@velport/transaction-engine";
import { assertQuoteFresh, rejectCrossNetworkConfig } from "@velport/transaction-engine";
import { assertGnoAddress } from "@velport/validation";
import { singleHopRoute } from "./routes.js";

export interface VmCall {
  readonly type: "/vm.m_call";
  readonly value: {
    readonly caller: string;
    readonly send: string;
    readonly pkg_path: string;
    readonly func: string;
    readonly args: readonly string[];
  };
}

export function wrapMessage(caller: string, amountUgnot: string): VmCall {
  assertGnoAddress(caller);
  return {
    type: "/vm.m_call",
    value: {
      caller,
      send: `${amountUgnot}ugnot`,
      pkg_path: WUGNOT.packagePath,
      func: "Deposit",
      args: [],
    },
  };
}

export function unwrapMessage(caller: string, amount: string): VmCall {
  assertGnoAddress(caller);
  return {
    type: "/vm.m_call",
    value: {
      caller,
      send: "",
      pkg_path: WUGNOT.packagePath,
      func: "Withdraw",
      args: [amount],
    },
  };
}

export function approveMessage(caller: string, tokenPackage: string, spender: string, amount: string): VmCall {
  assertGnoAddress(caller);
  assertGnoAddress(spender);
  return {
    type: "/vm.m_call",
    value: {
      caller,
      send: "",
      pkg_path: tokenPackage,
      func: "Approve",
      args: [spender, amount],
    },
  };
}

export function exactInSingleMessage(input: {
  caller: string;
  quote: SwapQuote;
  fee: number;
  deadlineUnix: number;
  referrer: string;
  nowMs: number;
}): VmCall {
  assertGnoAddress(input.caller);
  assertQuoteFresh(input.quote, input.nowMs);
  rejectCrossNetworkConfig(input.quote.chainId, input.quote.chainId, input.quote.chainId);
  if (input.quote.routeSteps.length !== 1) {
    throw new Error("Only a verified single-hop quote can be prepared.");
  }
  const route = singleHopRoute(input.quote.inputToken, input.quote.outputToken, input.fee);
  return {
    type: "/vm.m_call",
    value: {
      caller: input.caller,
      send: "",
      pkg_path: GNOSWAP.routerPackage,
      func: "ExactInSingleSwapRoute",
      args: [
        input.quote.inputToken,
        input.quote.outputToken,
        input.quote.inputAmount,
        route,
        input.quote.minimumOutput,
        "0",
        String(input.deadlineUnix),
        input.referrer,
      ],
    },
  };
}
