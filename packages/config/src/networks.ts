/**
 * Network registry. Addresses and paths are network-specific.
 * Financial execution on mainnet stays behind a feature flag.
 * Verified 2026-12-05 against docs.gno.land and live RPC status calls.
 */

export type EnvironmentKind = "local" | "demo" | "testnet" | "mainnet";

export type ChainFamily = "gno" | "solana";

export interface NetworkCapability {
  readonly readBalances: boolean;
  readonly packageDeploy: boolean;
  readonly gnoswapQuote: boolean;
  readonly gnoswapExecution: boolean;
  readonly bridgeRead: boolean;
  readonly bridgeExecution: boolean;
  readonly solanaQuote: boolean;
}

export interface NetworkDefinition {
  readonly id: string;
  readonly chainId: string;
  readonly family: ChainFamily;
  readonly environment: EnvironmentKind;
  readonly name: string;
  readonly rpc: readonly string[];
  readonly indexer: string | null;
  readonly explorer: string;
  readonly realmBrowser: string | null;
  readonly nativeDenom: string | null;
  readonly nativeDecimals: number | null;
  readonly wallets: readonly string[];
  readonly capabilities: NetworkCapability;
  readonly featureFlags: {
    readonly executionEnabled: boolean;
    readonly reason: string;
  };
}

export const STORAGE_PRICE_UGNOT_PER_BYTE = 100n;
export const DEFAULT_DEPOSIT_CEILING_UGNOT = 100_000_000n;
export const UGNOT_PER_GNOT = 1_000_000n;

export const NETWORKS = {
  "gnoland-1": {
    id: "gnoland-1",
    chainId: "gnoland-1",
    family: "gno",
    environment: "mainnet",
    name: "Gno.land mainnet",
    rpc: ["https://rpc.gno.land:443"],
    indexer: "https://indexer.gno.land/graphql",
    explorer: "https://gnoscan.io",
    realmBrowser: "https://gno.land",
    nativeDenom: "ugnot",
    nativeDecimals: 6,
    wallets: ["adena"],
    capabilities: {
      readBalances: true,
      packageDeploy: true,
      gnoswapQuote: true,
      gnoswapExecution: false,
      bridgeRead: true,
      bridgeExecution: false,
      solanaQuote: false,
    },
    featureFlags: {
      executionEnabled: false,
      reason:
        "Mainnet execution stays disabled until wallet-signed integration tests pass. Read-only queries are allowed.",
    },
  },
  "onyx-1": {
    id: "onyx-1",
    chainId: "onyx-1",
    family: "gno",
    environment: "testnet",
    name: "Gno.land Onyx testnet",
    rpc: ["https://rpc.onyx.testnets.gno.land:443", "https://rpc.latest.testnets.gno.land:443"],
    indexer: "https://indexer.onyx.testnets.gno.land/graphql",
    explorer: "https://gnoscan.io",
    realmBrowser: "https://onyx.testnets.gno.land",
    nativeDenom: "ugnot",
    nativeDecimals: 6,
    wallets: ["adena"],
    capabilities: {
      readBalances: true,
      packageDeploy: true,
      gnoswapQuote: true,
      gnoswapExecution: true,
      bridgeRead: false,
      bridgeExecution: false,
      solanaQuote: false,
    },
    featureFlags: {
      executionEnabled: true,
      reason: "Onyx is the primary development network. Bridge realms are not deployed here.",
    },
  },
  "gno-local": {
    id: "gno-local",
    chainId: "dev",
    family: "gno",
    environment: "local",
    name: "Local gnodev",
    rpc: ["http://127.0.0.1:26657"],
    indexer: null,
    explorer: "http://127.0.0.1:8888",
    realmBrowser: "http://127.0.0.1:8888",
    nativeDenom: "ugnot",
    nativeDecimals: 6,
    wallets: ["adena", "gnokey-broadcast-fallback"],
    capabilities: {
      readBalances: true,
      packageDeploy: true,
      gnoswapQuote: false,
      gnoswapExecution: false,
      bridgeRead: false,
      bridgeExecution: false,
      solanaQuote: false,
    },
    featureFlags: {
      executionEnabled: true,
      reason: "Local chain only. Transactions here are not public-network activity.",
    },
  },
  "solana-mainnet": {
    id: "solana-mainnet",
    chainId: "solana-mainnet",
    family: "solana",
    environment: "mainnet",
    name: "Solana mainnet",
    rpc: ["https://api.mainnet-beta.solana.com"],
    indexer: null,
    explorer: "https://explorer.solana.com",
    realmBrowser: null,
    nativeDenom: "lamports",
    nativeDecimals: 9,
    wallets: ["phantom", "solflare", "backpack"],
    capabilities: {
      readBalances: true,
      packageDeploy: false,
      gnoswapQuote: false,
      gnoswapExecution: false,
      bridgeRead: true,
      bridgeExecution: false,
      solanaQuote: true,
    },
    featureFlags: {
      executionEnabled: false,
      reason: "Solana execution stays disabled until a funded route is verified end to end.",
    },
  },
  "solana-devnet": {
    id: "solana-devnet",
    chainId: "solana-devnet",
    family: "solana",
    environment: "testnet",
    name: "Solana devnet",
    rpc: ["https://api.devnet.solana.com"],
    indexer: null,
    explorer: "https://explorer.solana.com?cluster=devnet",
    realmBrowser: null,
    nativeDenom: "lamports",
    nativeDecimals: 9,
    wallets: ["phantom", "solflare", "backpack"],
    capabilities: {
      readBalances: true,
      packageDeploy: false,
      gnoswapQuote: false,
      gnoswapExecution: false,
      bridgeRead: false,
      bridgeExecution: false,
      solanaQuote: false,
    },
    featureFlags: {
      executionEnabled: false,
      reason: "The official Gno bridge has no verified Solana devnet deployment.",
    },
  },
} as const satisfies Record<string, NetworkDefinition>;

export type NetworkId = keyof typeof NETWORKS;

export function getNetwork(id: string): NetworkDefinition | null {
  if (Object.prototype.hasOwnProperty.call(NETWORKS, id)) {
    return NETWORKS[id as NetworkId];
  }
  return null;
}

export function assertSameChain(expected: string, actual: string): void {
  if (expected !== actual) {
    throw new Error(`Chain mismatch: configuration ${expected} cannot build a transaction for ${actual}.`);
  }
}

export function listNetworks(): NetworkDefinition[] {
  return Object.values(NETWORKS);
}
