"use client";

import { ONYX_ASSETS, WUGNOT, type MarketReport, type TokenMarket } from "@velport/config";
import {
  ArrowDown,
  ArrowDownUp,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronRight,
  Clock3,
  Copy,
  Flame,
  Info,
  Layers3,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Star,
  Trophy,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Coin } from "./branding";
import { api } from "./client";

const tabs = [
  ["All tokens", Layers3],
  ["Trending", Flame],
  ["Newest", Clock3],
  ["Favorites", Star],
] as const;
type Tab = (typeof tabs)[number][0];
const columns = [
  ["price", "Price"],
  ["valuation", "Market cap"],
  ["liquidity", "Liquidity"],
  ["volume", "Volume"],
  ["swaps", "Swaps"],
] as const;
type Metric = (typeof columns)[number][0];
const storageKey = "velport.favorites.onyx-1";
const initial: TokenMarket[] = ONYX_ASSETS.map(({ key }) => ({ key, history: [], pools: 0 }));
const integer = new Intl.NumberFormat("en-US");
function format(n?: number) {
  if (n === undefined) return "—";
  if (n === 0) return "0";
  if (n < 0.000001) return n.toPrecision(3);
  return n.toLocaleString("en-US", {
    notation: n >= 100000 ? "compact" : "standard",
    maximumSignificantDigits: n >= 100000 ? 4 : 5,
  });
}

function describe(token: TokenMarket) {
  const asset = ONYX_ASSETS.find((item) => item.key === token.key);
  const symbol = asset?.symbol ?? token.key.split(".").pop()!;
  const name = asset?.name ?? token.checkout?.name ?? token.key.slice(11, 23) + "…";
  const native = token.key === WUGNOT.tokenKey;
  const swap = asset?.swap
    ? "/app/swap?" + new URLSearchParams({ from: native ? "GNS" : "GNOT", to: symbol })
    : undefined;
  const checkout =
    token.checkout &&
    "/buy/" + encodeURIComponent(token.checkout.slug) + "?widget=" + encodeURIComponent(token.checkout.id);
  const valuation =
    token.supply !== undefined && token.price !== undefined ? token.supply * token.price : undefined;
  return { ...token, symbol, name, native, swap, hosted: checkout, valuation, listed: !!asset };
}
type Row = ReturnType<typeof describe>;
function descending(a?: number, b?: number) {
  return (b ?? -1) - (a ?? -1);
}
function trending(a: Row, b: Row) {
  return descending(a.swaps, b.swaps) || descending(a.volume, b.volume);
}
function newest(a: Row, b: Row) {
  return descending(a.firstBlock, b.firstBlock);
}

function MiniChart({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values),
    span = Math.max(...values) - min;
  const coords = values
    .map((v, i) => [(i * 104) / (values.length - 1), span ? 30 - (27 * (v - min)) / span : 16].join(","))
    .join(" ");
  return (
    <svg
      className="market-spark"
      data-down={values.at(-1)! < values[0]!}
      viewBox="0 0 104 34"
      aria-label="Recent pool prices"
      role="img"
    >
      <polyline
        points={coords}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MarketDetails({ row, close }: { row: Row; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(row.key);
      setCopied(true);
    } catch {
      setCopyError(true);
    }
  }
  return (
    <dialog
      className="market-details"
      ref={dialog}
      onClose={close}
      aria-labelledby="token-heading"
      onClick={(e) => {
        if (e.target === dialog.current) dialog.current.close();
      }}
    >
      <div>
        <header>
          <Coin symbol={row.listed ? row.symbol : "?"} size={46} />
          <div>
            <h2 id="token-heading">{row.symbol}</h2>
            <p>{row.name}</p>
          </div>
          <button className="icon-button" aria-label="Close details" onClick={() => dialog.current?.close()}>
            <X size={21} />
          </button>
        </header>
        <p>Onyx token key</p>
        <button className="market-copy" onClick={copy} aria-label="Copy token key">
          <code>{row.key}</code>
          {copied ? <Check size={17} /> : <Copy size={17} />}
        </button>
        {copyError && <p>Select the key above to copy it manually.</p>}
        <dl>
          {[
            ["Price", format(row.price)],
            ["GNOT reserves", format(row.liquidity)],
            ["Recent swaps", format(row.swaps)],
            ["Recent volume", format(row.volume)],
            ["Market cap", "Unavailable"],
            ["Total supply × price", format(row.valuation)],
            ["First pool block", row.firstBlock ? integer.format(row.firstBlock) : "—"],
            ["Price snapshot", row.snapshotBlock ? "#" + integer.format(row.snapshotBlock) : "—"],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p>
          Figures are in GNOT.{" "}
          {row.native
            ? "Swaps receive wrapped GNOT (wugnot). "
            : !row.swap
              ? "This token has no reviewed swap integration. "
              : ""}
          Check the full token key before trading.
        </p>
        <footer>
          {row.swap && (
            <Link className="btn" href={row.swap}>
              Swap {row.symbol} <ArrowRight size={16} />
            </Link>
          )}
          {row.hosted && (
            <Link className="btn-ghost" href={row.hosted}>
              Project checkout <ArrowUpRight size={16} />
            </Link>
          )}
          <a
            className="text-link"
            href={"https://onyx.testnets.gno.land/" + row.key.slice("gno.land/".length, row.key.lastIndexOf("."))}
            target="_blank"
            rel="noreferrer"
          >
            View realm <ArrowUpRight size={14} />
          </a>
        </footer>
      </div>
    </dialog>
  );
}

export function Markets() {
  const [data, setData] = useState<MarketReport>();
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [memoryOnly, setMemoryOnly] = useState(false);
  const [tab, setTab] = useState<Tab>("All tokens");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<{ key: Metric; asc: boolean }>();
  const [selected, setSelected] = useState<Row>();
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(saved)) setFavorites(saved.filter((v) => typeof v === "string"));
    } catch {
      setMemoryOnly(true);
    }
    function shortcut(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !(e.target instanceof HTMLInputElement) &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        search.current?.focus();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      setLoading(true);
      try {
        const next = await api<MarketReport>("/v1/markets/onyx-1/tokens", { signal: controller.signal });
        if (!controller.signal.aborted) {
          setData(next);
          setFailed(false);
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void refresh();
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 65_000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [reload]);
  function favorite(key: string) {
    const next = favorites.includes(key) ? favorites.filter((k) => k !== key) : [...favorites, key];
    setFavorites(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      setMemoryOnly(true);
    }
  }
  function changeTab(next: Tab) {
    setTab(next);
    setSort(undefined);
  }
  const rows = (data?.tokens ?? initial).map(describe);
  const paired = rows.filter((t) => !t.native);
  const hot = paired.filter((t) => t.swaps).sort(trending);
  const latest = paired.filter((t) => t.firstBlock).sort(newest);
  const keywords = query.trim().toLowerCase();
  const matches = rows
    .filter((row) => {
      if (tab === "Favorites" && !favorites.includes(row.key)) return false;
      if (tab === "Trending" && (!row.swaps || row.native)) return false;
      if (tab === "Newest" && (!row.firstBlock || row.native)) return false;
      if (
        (filter === "swap" && !row.swap) ||
        (filter === "checkout" && !row.hosted) ||
        (filter === "pool" && !row.pools) ||
        (filter === "liquid" && !(row.liquidity && row.liquidity >= 10))
      )
        return false;
      return [row.name, row.symbol, row.key, row.checkout?.name, row.checkout?.slug].some((value) =>
        value?.toLowerCase().includes(keywords),
      );
    })
    .sort((a, b) => {
      if (sort) {
        const x = a[sort.key],
          y = b[sort.key];
        if (x === undefined || y === undefined) return descending(x, y);
        return sort.asc ? x - y : y - x;
      }
      if (tab === "Trending") return trending(a, b);
      if (tab === "Newest") return newest(a, b);
      return Number(b.native) - Number(a.native) || trending(a, b) || descending(a.liquidity, b.liquidity);
    });
  const cold = loading && !data;
  const unavailable = failed || data?.stale;
  return (
    <section className="markets">
      <div className="market-head">
        <h1>Token markets</h1>
        <div>
          <button
            onClick={() => setReload((v) => v + 1)}
            disabled={loading}
            aria-label="Refresh markets"
            className={unavailable ? "outdated" : ""}
          >
            <RefreshCw size={14} className={loading ? "spin" : ""} />
            {cold
              ? "Indexing…"
              : unavailable
                ? data?.height
                  ? "Last snapshot"
                  : "Index unavailable"
                : data?.height
                  ? "Block " + integer.format(data.height)
                  : "Refresh"}
          </button>
          <Link href="/discover">
            Projects <ArrowUpRight size={15} />
          </Link>
        </div>
      </div>
      <div className="market-pulse">
        {(["Trending", "Newest"] as const).map((label) => {
          const recent = label === "Newest",
            list = recent ? latest : hot;
          return (
            <section key={label}>
              <button
                className="pulse-heading"
                onClick={() => {
                  setQuery("");
                  setFilter("");
                  changeTab(label);
                }}
              >
                {recent ? <Clock3 size={18} /> : <Flame size={19} />} {label} <ChevronRight size={16} />
              </button>
              {list.slice(0, 3).map((row, i) => (
                <button key={row.key} className="pulse-entry" onClick={() => setSelected(row)}>
                  <span>{i + 1}</span>
                  <Coin symbol={row.listed ? row.symbol : "?"} size={24} />
                  <strong>{row.symbol}</strong>
                  <span>
                    {recent
                      ? "#" + integer.format(row.firstBlock!)
                      : row.swaps + " swap" + (row.swaps === 1 ? "" : "s")}
                  </span>
                </button>
              ))}
              {!list.length &&
                (cold ? (
                  <div className="market-skeleton" aria-label="Loading token rankings" />
                ) : (
                  <p>{recent ? "No pool creation records available." : "No recent swaps available."}</p>
                ))}
            </section>
          );
        })}
        <Link href="/app/rewards" className="pulse-promo">
          <span>
            <Trophy size={15} /> VELPORT Rewards
          </span>
          <strong>
            Earn points
            <br />
            as you swap.
          </strong>
          <span>
            Explore rewards <ArrowRight size={15} />
          </span>
        </Link>
      </div>
      <div className="market-tools">
        <div className="market-tabs" role="group" aria-label="Market views">
          {tabs.map(([label, Icon]) => (
            <button key={label} aria-pressed={tab === label} onClick={() => changeTab(label)}>
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>
        <div className="market-controls">
          <label className="market-search">
            <Search size={17} />
            <input
              ref={search}
              type="text"
              aria-label="Search tokens"
              placeholder="Search tokens or paths"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query ? (
              <button
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  search.current?.focus();
                }}
              >
                <X size={16} />
              </button>
            ) : (
              <kbd>/</kbd>
            )}
          </label>
          <label className="market-filter" data-active={!!filter}>
            <SlidersHorizontal size={16} />
            <span>Filters</span>
            {filter && <b>1</b>}
            <select aria-label="Filter markets" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">All assets</option>
              <option value="swap">Swap supported</option>
              <option value="pool">GnoSwap pools</option>
              <option value="liquid">At least 10 GNOT in reserves</option>
              <option value="checkout">Project checkout</option>
            </select>
          </label>
        </div>
      </div>
      {unavailable && (
        <p className="market-warning" role="status">
          {data?.height
            ? "The index is delayed. Showing the last available snapshot."
            : "The Onyx index is unavailable. Showing known tokens and available checkouts."}{" "}
          Live quotes are checked separately.
        </p>
      )}
      {memoryOnly && (
        <p className="market-warning">Browser storage is unavailable. Favorites last until you leave this page.</p>
      )}
      <div className="market-hint">
        <span aria-live="polite">
          {matches.length} {matches.length === 1 ? "token" : "tokens"} ·{" "}
          {sort
            ? "By " + columns.find(([key]) => key === sort.key)?.[1].toLowerCase()
            : tab === "Trending"
              ? "Ranked by recent swaps"
              : tab === "Newest"
                ? "First pool block"
                : "Values in GNOT"}
        </span>
        {filter && (
          <button onClick={() => setFilter("")}>
            {
              { swap: "Swap supported", pool: "GnoSwap pools", liquid: "≥10 GNOT", checkout: "Project checkout" }[
                filter
              ]
            }{" "}
            <X size={12} />
          </button>
        )}
        <a href="#market-method" onClick={() => document.getElementById("market-method")?.setAttribute("open", "")}>
          <Info size={14} /> Data guide
        </a>
      </div>
      <div className="market-table">
        <div className="market-grid market-title">
          <span>Token</span>
          {columns.map(([key, label]) => {
            const Icon = sort?.key !== key ? ArrowDownUp : sort.asc ? ArrowUp : ArrowDown;
            return (
              <button
                key={key}
                aria-label={"Sort by " + label}
                aria-pressed={key === sort?.key}
                data-metric={key}
                onClick={() =>
                  setSort((current) =>
                    current?.key === key ? (current.asc ? undefined : { key, asc: true }) : { key, asc: false },
                  )
                }
              >
                {label}
                <Icon size={12} />
              </button>
            );
          })}
          <span>Action</span>
        </div>
        {matches.map((row) => {
          const active = favorites.includes(row.key);
          return (
            <article className="market-grid market-row" key={row.key} data-symbol={row.symbol}>
              <div>
                <button
                  className="market-star"
                  aria-pressed={active}
                  aria-label={(active ? "Remove " : "Favorite ") + row.symbol}
                  onClick={() => favorite(row.key)}
                >
                  <Star size={17} fill={active ? "currentColor" : "none"} />
                </button>
                <button
                  className="market-asset"
                  aria-label={"Details for " + row.symbol}
                  onClick={() => setSelected(row)}
                >
                  <Coin symbol={row.listed ? row.symbol : "?"} size={37} />
                  <span>
                    <strong>{row.symbol}</strong>
                    <small>{row.name}</small>
                  </span>
                </button>
                <MiniChart values={row.history} />
              </div>
              {columns.map(([key, label]) => (
                <div data-metric={key} key={key} title={label}>
                  {cold ? <span className="market-placeholder" /> : format(row[key])}
                  {key === "valuation" && row.valuation !== undefined && <small>Total × price</small>}
                </div>
              ))}
              <div>
                {row.swap ? (
                  <Link href={row.swap} aria-label={"Swap " + row.symbol}>
                    Swap <ArrowUpRight size={14} />
                  </Link>
                ) : row.hosted ? (
                  <Link href={row.hosted}>
                    Buy <ArrowUpRight size={14} />
                  </Link>
                ) : (
                  <button onClick={() => setSelected(row)}>Details</button>
                )}
              </div>
            </article>
          );
        })}
        {!matches.length && (
          <div className="market-empty">
            <strong>
              {cold
                ? "Reading the Onyx index…"
                : tab === "Favorites" && !favorites.length
                  ? "No favorites yet"
                  : tab === "Trending" && !hot.length
                    ? "No indexed swaps available"
                    : tab === "Newest" && !latest.length
                      ? "No pool creation records available"
                      : "No tokens match"}
            </strong>
            <p>
              {tab === "Favorites" && !favorites.length
                ? "Star a token to save it in this browser."
                : "Try another market view or clear your search."}
            </p>
            <button
              className="text-link"
              onClick={() => {
                changeTab("All tokens");
                setQuery("");
                setFilter("");
              }}
            >
              Show all tokens <ArrowRight size={15} />
            </button>
          </div>
        )}
      </div>
      <details id="market-method">
        <summary>
          <Info size={15} /> How market data is calculated
        </summary>
        <p>
          Onyx testnet only. GNOT represents the wrapped GNOT pools. Its row aggregates activity across those pools.
          Newest ranks each other asset by its first indexed pool block.
        </p>
        <p>
          Trending, swaps and GNOT volume count GnoSwap pool swaps in the latest 100 successful transactions with a
          Swap event. A routed trade may touch multiple pools. Charts show up to 28 swap prices in the pool with the
          most GNOT reserves.
        </p>
        <p>
          Price uses that pool’s latest indexed price. Liquidity is the GNOT side of the indexed reserves across fee
          tiers. A dash means no reliable figure. Circulating supply is unavailable, so values marked “Total ×
          price” use total supply × price. They can exceed circulating market cap.
        </p>
        <p>
          Listings do not imply endorsement. Select a token to check its realm and snapshot block. Swaps require a
          fresh GnoSwap quote and your wallet approval.
        </p>
      </details>
      {selected && <MarketDetails row={selected} close={() => setSelected(undefined)} />}
    </section>
  );
}
