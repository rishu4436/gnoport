import { GNOSWAP, NETWORKS, ONYX_ASSETS, WUGNOT, type MarketReport, type TokenMarket } from "@velport/config";
import type { ProductStore } from "@velport/database";
import { gnoEval, onyx } from "@velport/gno-client";
import { assertTokenKey, canonicalPoolPath, packagePathFromTokenKey } from "@velport/gnoswap-adapter";
import { ONYX_RPC } from "./onyx-deploy.js";

const native = WUGNOT.tokenKey;
const poolRealm = GNOSWAP.poolPackage + "/v1";
const positionRealm = GNOSWAP.positionPackage + "/v1";
const transactions = (filter: string) => `getTransactions(
  where:{_and:[{success:{eq:true}},{response:{events:{GnoEvent:{${filter}}}}}]},
  order:{heightAndIndex:DESC},limit:100
){block_height index response{events{...on GnoEvent{type pkg_path attrs{key value}}}}}`;

const query = `{
  getBlocks(where:{},order:{height:DESC},limit:1){height chain_id time}
  getSupply(denom:"ugnot"){denom total}
  pools:${transactions('type:{eq:"CreatePool"}')}
  swaps:${transactions('type:{eq:"Swap"}')}
  positions:${transactions('pkg_path:{eq:"' + positionRealm + '"}')}
}`;

interface IndexedTx {
  block_height: number;
  index: number;
  response: { events: { type?: string; pkg_path?: string; attrs?: { key: string; value: string }[] }[] };
}
interface IndexData {
  getBlocks: { chain_id: string; height: number; time: string }[];
  getSupply?: { denom: string; total: string };
  pools: IndexedTx[] | null;
  swaps: IndexedTx[] | null;
  positions: IndexedTx[] | null;
}
interface Pool {
  token: string;
  firstBlock?: number;
  snapshotBlock?: number;
  price?: number;
  reserve?: number;
  volume: number;
  swaps: number;
  history: number[];
}

function validKey(key: string) {
  if (!key || key.length > 220) return false;
  try {
    assertTokenKey(key);
    return true;
  } catch {
    return false;
  }
}

function readPool(path: string) {
  const [a, b, tier, ...extra] = path.split(":");
  if (
    !a ||
    !b ||
    a === b ||
    extra.length ||
    !validKey(a) ||
    !validKey(b) ||
    (a !== native && b !== native) ||
    !GNOSWAP.feeTiers.some((fee) => String(fee) === tier) ||
    canonicalPoolPath(a, b, Number(tier)).poolPath !== path
  )
    return;
  return { token: a === native ? b : a, nativeFirst: a === native };
}

function unsigned(value?: string) {
  return value && /^\d{1,49}$/.test(value) ? BigInt(value) : undefined;
}

// Display-only estimates. The swap engine always performs its own dry run.
// sqrtPriceX96 is sqrt(token1/token0) in base units, not the human price.
function spot(raw: string | undefined, nativeFirst: boolean, decimals: number) {
  const root = unsigned(raw);
  if (!root || root < BigInt(GNOSWAP.minSqrtRatioX96) || root > BigInt(GNOSWAP.maxSqrtRatioX96)) return;
  const square = root * root,
    unit = 1n << 192n;
  return (
    (Number(nativeFirst ? unit : square) / Number(nativeFirst ? square : unit)) * 10 ** (decimals - WUGNOT.decimals)
  );
}

export function summarizeMarkets(data: IndexData): MarketReport {
  const block = data.getBlocks[0];
  if (!block || block.chain_id !== "onyx-1" || !Number.isSafeInteger(block.height) || !data.pools?.length) {
    throw new Error("Missing Onyx pool index.");
  }
  const pools = new Map<string, Pool>();
  // Each query can include the same transaction. Read only the event family
  // requested in that query, preserving transaction and within-tx ordering.
  const rows = (
    [
      ["CreatePool", data.pools],
      ["Swap", data.swaps],
      ["position", data.positions],
    ] as const
  )
    .flatMap(([kind, txs]) => (txs ?? []).map((tx) => ({ kind, tx })))
    .sort((a, b) => a.tx.block_height - b.tx.block_height || a.tx.index - b.tx.index);
  for (const { kind, tx } of rows) {
    if (!Number.isSafeInteger(tx.block_height) || tx.block_height < 1 || tx.block_height > block.height) continue;
    for (const event of tx.response.events) {
      if (
        kind === "position"
          ? event.pkg_path !== positionRealm ||
            !["Mint", "IncreaseLiquidity", "DecreaseLiquidity", "Reposition"].includes(event.type ?? "")
          : event.pkg_path !== poolRealm || event.type !== kind
      )
        continue;
      const fields: Record<string, string> = Object.fromEntries(
        (event.attrs ?? []).map((item) => [item.key, item.value]),
      );
      const path = fields.poolPath;
      if (!path) continue;
      const pair = readPool(path);
      if (!pair) continue;
      const { token, nativeFirst } = pair;
      const pool: Pool = pools.get(path) ?? { token, volume: 0, swaps: 0, history: [] };
      pools.set(path, pool);
      if (kind === "CreatePool") {
        pool.firstBlock ??= tx.block_height;
        continue;
      }
      const side = nativeFirst ? 0 : 1;
      const reserve = unsigned(fields[kind === "Swap" ? "balanceToken" + side : "token" + side + "Balance"]);
      const asset = ONYX_ASSETS.find((item) => item.key === token);
      const price = asset && spot(fields.sqrtPriceX96, nativeFirst, asset.decimals);
      if (reserve !== undefined) {
        pool.reserve = Number(reserve) / 1e6;
        pool.snapshotBlock = tx.block_height;
        pool.price = price;
      }
      if (kind === "Swap") {
        const amount = unsigned(fields["token" + side + "Amount"]?.replace(/^-/, ""));
        if (!amount) continue;
        pool.swaps++;
        pool.volume += Number(amount) / 1e6;
        if (price) pool.history.push(price);
      }
    }
  }
  if (!pools.size) throw new Error("No recognized Onyx markets.");
  const tokens: TokenMarket[] = [];
  const all = [...pools.values()];
  for (const key of new Set([native, ...all.map((pool) => pool.token)])) {
    const matching = all.filter((pool) => key === native || key === pool.token);
    const snapshots = matching.filter((pool) => pool.reserve !== undefined).sort((a, b) => b.reserve! - a.reserve!);
    const deepest = snapshots[0];
    const first = matching.flatMap((p) => (p.firstBlock ? [p.firstBlock] : []));
    const total = key === native && data.getSupply?.denom === "ugnot" ? unsigned(data.getSupply.total) : undefined;
    tokens.push({
      key,
      pools: matching.length,
      firstBlock: first.length ? Math.min(...first) : undefined,
      snapshotBlock: key === native ? block.height : deepest?.snapshotBlock,
      price: key === native ? 1 : deepest?.reserve ? deepest.price : undefined,
      supply: total ? Number(total) / 1e6 : undefined,
      liquidity: snapshots.length ? snapshots.reduce((sum, p) => sum + p.reserve!, 0) : undefined,
      volume: data.swaps ? matching.reduce((sum, p) => sum + p.volume, 0) : undefined,
      swaps: data.swaps ? matching.reduce((sum, p) => sum + p.swaps, 0) : undefined,
      history: key === native ? [] : (deepest?.history.slice(-28) ?? []),
    });
  }
  const age = Date.now() - Date.parse(block.time);
  return { height: block.height, stale: !Number.isFinite(age) || age > 180_000 || age < -60_000, tokens };
}

async function fetchMarkets(): Promise<MarketReport> {
  const response = await fetch(NETWORKS["onyx-1"].indexer + "/query", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw new Error("Onyx indexer unavailable.");
  const body = (await response.json()) as { data: IndexData; errors?: unknown[] };
  if (body.errors?.length) throw new Error("Incomplete Onyx market data.");
  return summarizeMarkets(body.data);
}

// Supply is optional. Query only reviewed single-token realms, independently of
// the indexer, so an RPC outage never delays discovery or enables signing.
async function readSupplies() {
  const values = new Map<string, number>();
  await Promise.all(
    ONYX_ASSETS.filter((asset) => asset.swap && asset.key !== native).map(async (asset) => {
      const expression = packagePathFromTokenKey(asset.key) + ".TotalSupply()";
      const result = await gnoEval(ONYX_RPC, expression, onyx.read).catch(() => null);
      const supply = result?.ok && unsigned(/^\((\d+) int64\)$/.exec(result.data.trim())?.[1]);
      if (supply) values.set(asset.key, Number(supply) / 10 ** asset.decimals);
    }),
  );
  return values;
}

export function marketReader(load = fetchMarkets, supplies = readSupplies) {
  let snapshot: MarketReport | undefined, pending: Promise<void> | undefined;
  let next = 0;
  let totals = new Map<string, number>();
  return async (): Promise<MarketReport> => {
    if (!pending && Date.now() >= next) {
      void supplies()
        .then((values) => {
          totals = values;
        })
        .catch(() => {
          totals.clear();
        });
      pending = load()
        .then((data) => {
          snapshot = data;
          next = Date.now() + 60_000;
        })
        .catch(() => {
          if (snapshot) snapshot = { ...snapshot, stale: true };
          next = Date.now() + 15_000;
        })
        .finally(() => {
          pending = undefined;
        });
    }
    await pending;
    return {
      height: snapshot?.height,
      stale: !snapshot || snapshot.stale,
      tokens: (snapshot?.tokens ?? []).map((item) => ({ ...item, supply: item.supply ?? totals.get(item.key) })),
    };
  };
}

export function withProjects(
  report: MarketReport,
  projects: Awaited<ReturnType<ProductStore["listPublicProjects"]>>,
): MarketReport {
  const markets = new Map(report.tokens.map((item) => [item.key, { ...item }]));
  for (const { key } of ONYX_ASSETS) if (!markets.has(key)) markets.set(key, { key, pools: 0, history: [] });
  for (const project of projects) {
    const checkout = project.checkout;
    if (project.visibility !== "public" || project.chainId !== "onyx-1" || !checkout || !validKey(checkout.token))
      continue;
    const market: TokenMarket = markets.get(checkout.token) ?? { key: checkout.token, pools: 0, history: [] };
    market.checkout ??= { id: checkout.id, slug: project.slug, name: project.name };
    markets.set(market.key, market);
  }
  return { ...report, tokens: [...markets.values()] };
}
