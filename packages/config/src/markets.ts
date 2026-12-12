import { GNOSWAP, VPTS_TOKEN, WUGNOT } from "./contracts.js";

// Onyx GRC20 metadata checked against the published packages. A matching
// ticker alone never confers the ability to construct an Approve message.
export const ONYX_ASSETS = [
  { key: WUGNOT.tokenKey, name: "Gno.land", symbol: "GNOT", decimals: 6, swap: true },
  { key: GNOSWAP.gnsTokenKey, name: "GnoSwap", symbol: "GNS", decimals: 6, swap: true },
  { key: VPTS_TOKEN, name: "VELPORT", symbol: "VPTS", decimals: 6, swap: true },
  // AddPackage heights 1422931, 1681323, 1432881 and 1739755 respectively.
  {
    key: "gno.land/r/g14czcnuxrsl9erkuwzh406rc73629rg7swqymqs/tusd.tUSD",
    name: "Test USD",
    symbol: "tUSD",
    decimals: 6,
    swap: true,
  },
  {
    key: "gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astro_token.ASTRO",
    name: "AstroMoon Token",
    symbol: "ASTRO",
    decimals: 6,
    swap: true,
  },
  {
    key: "gno.land/r/g1zascal5l8qyq6a3nsxgh3mms8s39t74yy0fchh/dxv.DXV",
    name: "DexVision Demo",
    symbol: "DXV",
    decimals: 6,
    swap: true,
  },
  // The launchpad hosts multiple symbols and has no standard Approve entry point.
  {
    key: "gno.land/r/g1dcvhx38d80v5zjhhtlx55exnevm4x7ltycgwzj/tapster/launchpad/v2.TAPX",
    name: "Tapster",
    symbol: "TAPX",
    decimals: 6,
    swap: false,
  },
] as const;

export interface TokenMarket {
  key: string;
  firstBlock?: number;
  snapshotBlock?: number;
  pools: number;
  price?: number;
  liquidity?: number;
  supply?: number;
  swaps?: number;
  volume?: number;
  history: number[];
  checkout?: { slug: string; id: string; name: string };
}

export interface MarketReport {
  height?: number;
  stale: boolean;
  tokens: TokenMarket[];
}
