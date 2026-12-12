import { GNOSWAP, WUGNOT } from "@velport/config";
import type { SwapQuote } from "@velport/transaction-engine";
import { assertQuoteFresh, rejectCrossNetworkConfig } from "@velport/transaction-engine";
import { assertGnoAddress, parseBaseUnits } from "@velport/validation";
import { assertTokenKey, multiHopRoute, packagePathFromTokenKey, singleHopRoute, verifiedTwoHop } from "./routes.js";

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

export function assertDeadline(deadlineUnix: number, nowMs: number): void {
  if (!Number.isInteger(deadlineUnix)) throw new Error("Deadline must be a unix second.");
  const nowSec = Math.floor(nowMs / 1000);
  if (deadlineUnix <= nowSec) throw new Error("Deadline is not in the future.");
  if (deadlineUnix > nowSec + 30 * 60) throw new Error("Deadline is more than 30 minutes ahead.");
}

function assertReferrer(referrer: string): void {
  if (referrer !== "") assertGnoAddress(referrer);
}

function assertPurchaseQuote(input: { caller: string; quote: SwapQuote; fee: number; deadlineUnix: number; referrer: string; nowMs: number }): void {
  assertGnoAddress(input.caller);
  assertQuoteFresh(input.quote, input.nowMs);
  assertDeadline(input.deadlineUnix, input.nowMs);
  assertReferrer(input.referrer);
  rejectCrossNetworkConfig(input.quote.chainId, input.quote.chainId, input.quote.chainId);
  if (input.quote.inputToken === input.quote.outputToken) {
    throw new Error("Refusing to prepare a purchase that starts and ends on the same token.");
  }
  if (!GNOSWAP.feeTiers.includes(input.fee as (typeof GNOSWAP.feeTiers)[number])) {
    throw new Error("Fee tier is not one of 100, 500, 3000, or 10000.");
  }
}

export function exactInSingleMessage(input: {
  caller: string;
  quote: SwapQuote;
  fee: number;
  deadlineUnix: number;
  referrer: string;
  nowMs: number;
}): VmCall {
  assertPurchaseQuote(input);
  if (input.quote.routeSteps.length !== 1) {
    throw new Error("Only a verified single-hop quote can be prepared.");
  }
  const route = singleHopRoute(input.quote.inputToken, input.quote.outputToken, input.fee);
  const selected = input.quote.routing?.routes[0];
  if (selected && (selected.route !== route || selected.expectedOutput !== input.quote.expectedOutput)) {
    throw new Error("The pool must match the selected quote.");
  }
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

export function exactInRouteMessage(input: {
  caller: string;
  quote: SwapQuote;
  route: string;
  deadlineUnix: number;
  referrer: string;
  nowMs: number;
}): VmCall {
  assertPurchaseQuote({ ...input, fee: 3000 });
  const { quote, route } = input;
  const verified = verifiedTwoHop(quote.inputToken, quote.outputToken);
  const selected = quote.routing?.routes[0];
  if (quote.chainId !== "onyx-1" || !verified || multiHopRoute(verified) !== route ||
      selected?.route !== route || selected.expectedOutput !== quote.expectedOutput || selected.fee !== 3000) {
    throw new Error("Only a verified distinct input-to-output route matching this Onyx quote can be prepared.");
  }
  return {
    type: "/vm.m_call",
    value: {
      caller: input.caller,
      send: "",
      pkg_path: GNOSWAP.routerPackage,
      func: "ExactInSwapRoute",
      args: [quote.inputToken, quote.outputToken, quote.inputAmount, route, "100",
        quote.minimumOutput, String(input.deadlineUnix), input.referrer],
    },
  };
}

export function buildPurchaseMessages(input: {
  caller: string;
  quote: SwapQuote;
  route: string;
  fee: number;
  deadlineUnix: number;
  referrer: string;
  nowMs: number;
  wrapNative: boolean;
}): VmCall[] {
  const calls: VmCall[] = [];
  if (input.wrapNative) {
    if (input.quote.inputToken !== WUGNOT.tokenKey) {
      throw new Error("Native wrapping only applies when the input token is wugnot.");
    }
    calls.push(wrapMessage(input.caller, input.quote.inputAmount));
  }
  calls.push(approveMessage(input.caller, packagePathFromTokenKey(input.quote.inputToken), GNOSWAP.routerAddress, input.quote.inputAmount));
  if (input.route.includes("*POOL*")) calls.push(exactInRouteMessage(input));
  else calls.push(exactInSingleMessage(input));
  return calls;
}

export function createPoolMessages(input: { caller: string; token0: string; token1: string; fee: number; sqrtPriceX96: string }): VmCall[] {
  assertGnoAddress(input.caller);
  assertTokenKey(input.token0);
  assertTokenKey(input.token1);
  if (input.token0 >= input.token1) {
    throw new Error("token0 must sort before token1. sqrtPriceX96 has to match that order.");
  }
  if (!GNOSWAP.feeTiers.includes(input.fee as (typeof GNOSWAP.feeTiers)[number])) {
    throw new Error("Fee tier is not one of 100, 500, 3000, or 10000.");
  }
  if (!/^[1-9][0-9]*$/.test(input.sqrtPriceX96)) throw new Error("sqrtPriceX96 must be a positive integer string.");
  return [
    approveMessage(input.caller, GNOSWAP.gnsPackage, GNOSWAP.poolAddress, GNOSWAP.poolCreationFeeGns),
    {
      type: "/vm.m_call",
      value: {
        caller: input.caller,
        send: "",
        pkg_path: GNOSWAP.poolPackage,
        func: "CreatePool",
        args: [input.token0, input.token1, String(input.fee), input.sqrtPriceX96],
      },
    },
  ];
}

export function mintPositionMessages(input: {
  caller: string;
  token0: string;
  token1: string;
  fee: number;
  tickLower: number;
  tickUpper: number;
  amount0Desired: string;
  amount1Desired: string;
  amount0Min: string;
  amount1Min: string;
  deadlineUnix: number;
  nowMs: number;
  mintTo: string;
  referrer: string;
}): VmCall[] {
  assertGnoAddress(input.caller);
  assertGnoAddress(input.mintTo);
  assertDeadline(input.deadlineUnix, input.nowMs);
  assertReferrer(input.referrer);
  assertTokenKey(input.token0);
  assertTokenKey(input.token1);
  if (input.token0 >= input.token1) throw new Error("token0 must sort before token1.");
  if (!Number.isInteger(input.tickLower) || !Number.isInteger(input.tickUpper) || input.tickLower >= input.tickUpper) {
    throw new Error("Ticks must be integers and tickLower must be below tickUpper.");
  }
  parseBaseUnits(input.amount0Desired);
  parseBaseUnits(input.amount1Desired);
  parseBaseUnits(input.amount0Min);
  parseBaseUnits(input.amount1Min);
  if (BigInt(input.amount0Min) > BigInt(input.amount0Desired) || BigInt(input.amount1Min) > BigInt(input.amount1Desired)) {
    throw new Error("Minimum liquidity is above the desired amount.");
  }
  return [
    approveMessage(input.caller, packagePathFromTokenKey(input.token0), GNOSWAP.poolAddress, input.amount0Desired),
    approveMessage(input.caller, packagePathFromTokenKey(input.token1), GNOSWAP.poolAddress, input.amount1Desired),
    {
      type: "/vm.m_call",
      value: {
        caller: input.caller,
        send: "",
        pkg_path: GNOSWAP.positionPackage,
        func: "Mint",
        args: [
          input.token0,
          input.token1,
          String(input.fee),
          String(input.tickLower),
          String(input.tickUpper),
          input.amount0Desired,
          input.amount1Desired,
          input.amount0Min,
          input.amount1Min,
          String(input.deadlineUnix),
          input.mintTo,
          input.referrer,
        ],
      },
    },
  ];
}

export function launchpadCreateProjectMessage(): never {
  throw new Error("GnoSwap CreateProject is administrator or governance only. VELPORT does not submit it.");
}
