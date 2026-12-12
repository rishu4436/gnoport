/**
 * Contract manifest verified on 2026-12-05.
 * Do not copy these paths onto a network where the package was not observed.
 */

export interface VerifiedRef {
  readonly sourceUrl: string;
  readonly observedOn: "2026-12-05";
  readonly evidence: string;
}

export const VERIFICATION: VerifiedRef = {
  sourceUrl: "https://docs.gno.land/resources/gnoland-networks/",
  observedOn: "2026-12-05",
  evidence: "Live RPC status, gnoweb help pages, and vm/qeval calls recorded in docs/RESEARCH.md.",
};

export const ONYX_DEPLOYER = "g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54";
export const VPTS_TOKEN = `gno.land/r/${ONYX_DEPLOYER}/vpts.VPTS`;

export const GNOSWAP = {
  routerPackage: "gno.land/r/gnoswap/router",
  routerImplementation: "gno.land/r/gnoswap/router/v2",
  routerAddress: "g1vc883gshu5z7ytk5cdynhc8c2dh67pdp4cszkp",
  poolPackage: "gno.land/r/gnoswap/pool",
  positionPackage: "gno.land/r/gnoswap/position",
  launchpadPackage: "gno.land/r/gnoswap/launchpad",
  routerFeeBps: 15,
  routerFeeMaxBps: 1000,
  maxHops: 3,
  /** Router form treats 0 as no price limit. Pool DrySwap does not. */
  routerZeroMeansNoLimit: true,
  minSqrtRatioX96: "4295128739",
  maxSqrtRatioX96: "1461446703485210103287273052203988822378723970342",
  /** vm/qfuncs and gnoweb on Onyx, 2026-12-05. */
  poolAddress: "g1dexaf6aqkkyr9yfy9d5up69lsn7ra80af34g5v",
  positionAddress: "g1y3uyaa63sjxvah2cx3c2usavwvx97kl8m2v7ye",
  /** pool.GetPoolCreationFee() returned (100000000 int64). Charged in GNS, not ugnot. */
  poolCreationFeeGns: "100000000",
  gnsPackage: "gno.land/r/gnoswap/gns",
  gnsTokenKey: "gno.land/r/gnoswap/gns.GNS",
  /** Live `gno.land/r/gnoswap/gns.Decimals()` returned `(6 int)` on onyx-1, 2026-12-05. GetDecimals() is not declared. */
  gnsDecimals: 6,
  feeTiers: [100, 500, 3000, 10000],
  /** Q64.96 encoding of price 1. Callers must pass the price they intend. */
  sqrtPriceOneX96: "79228162514264337593543950336",
  observedPools: [
    {
      chainId: "onyx-1",
      poolPath: "gno.land/r/gnoland/wugnot.wugnot:gno.land/r/gnoswap/gns.GNS:3000",
      token0: "gno.land/r/gnoland/wugnot.wugnot",
      token1: "gno.land/r/gnoswap/gns.GNS",
      fee: 3000,
      evidence:
        "vm/qeval DrySwap on 2026-12-05 returned amount0=1000000 amount1=-4288839 for 1000000 exact input, zeroForOne, sqrt limit 4295128740.",
    },
  ],
  absentPools: [
    {
      chainId: "onyx-1",
      poolPath: "gno.land/r/gnoland/wugnot.wugnot:gno.land/r/gnoswap/gns.GNS:500",
      evidence: "DrySwap returned GNOSWAP-POOL-005 requested data not found.",
    },
  ],
} as const;

export const WUGNOT = {
  packagePath: "gno.land/r/gnoland/wugnot",
  tokenKey: "gno.land/r/gnoland/wugnot.wugnot",
  symbol: "wugnot",
  decimals: 6,
  decimalsEvidence: "Native ugnot uses 6 decimals (1 GNOT = 1000000 ugnot, Adena docs). Deposit wraps the coins sent with the call.",
} as const;

export const BRIDGE = {
  chainId: "gnoland-1",
  site: "https://bridge.gno.world",
  help: "https://bridge.gno.world/help",
  repository: "https://github.com/gnolang/bridges",
  namespace: "gno.land/r/g1zdaz6sypk5tdsjc2fzsqrrn4ttn8qzmnl4waqp",
  mailbox: "gno.land/r/g1zdaz6sypk5tdsjc2fzsqrrn4ttn8qzmnl4waqp/hlmailbox",
  gnotLock: "gno.land/r/g1zdaz6sypk5tdsjc2fzsqrrn4ttn8qzmnl4waqp/hlgnot",
  bubbleLock: "gno.land/r/g1zdaz6sypk5tdsjc2fzsqrrn4ttn8qzmnl4waqp/hlbubble",
  bubbleToken: "gno.land/r/g1leu8d2vsplhehcfkjg50mwgdpxdkt8tztu95wr/bubble",
  solana: {
    mailbox: "B5G79wBkQgW9CbBgsKDMRb3CTHeJaqYsbiHr44uEdVL4",
    gnotProgram: "BXpQkFcsHEsqVxvFQ2e4VSgfDSNBCKQsuKx9Qd2xtKj2",
    gnotMint: "8wNfCVebn4rB5WDLQNnzpnSiY9v9FrG14rLXzETMAxn3",
    bubbleProgram: "ETqUXu1uJPj8qgmw8AJMqhgWuL5QW5ymgUMiCARbXYPA",
    bubbleMint: "CDrJ7eYvB5tsd82vxE3J6YnMyS3WoEtkQHeVXZyvw6a2",
    lightClient: "2mphYtLZ7HnCfrFhGH2c4Do9C9UoysevkmkDb8UkbAu2",
    pausableGate: "6oudxto59ktYrpvqEVXTb5Tuo7vzBpkgnsPWoPXVF5Fv",
  },
  /** Live vm/qeval on gnoland-1, 2026-12-05. Not the stale launch.env.example domain. */
  hyperlaneDomain: 1399811149,
  assets: {
    GNOT: {
      feeBaseUnits: "5000000",
      minimumBaseUnits: "10000000",
      maximumBaseUnits: "25000000000",
      decimals: 6,
      native: true,
    },
    BUBBLE: {
      feeBaseUnits: "100000000",
      minimumBaseUnits: "200000000",
      maximumBaseUnits: "25000000000",
      decimals: 6,
      native: false,
    },
  },
  onyxDeployed: false,
} as const;

export const GRC20 = {
  packagePath: "gno.land/p/nt/grc20/v0",
  maxNameLen: 64,
  maxSymbolLen: 11,
  maxDecimals: 18,
  newTokenSignature: "NewToken(name, symbol string, decimals int, id seqid.ID, rlm realm) (*Token, *PrivateLedger)",
} as const;

export const EXECUTION_FEE_BPS = 0;
