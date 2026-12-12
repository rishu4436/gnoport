"use client";

import { ONYX_ASSETS, VPTS_TOKEN, WUGNOT, GNOSWAP } from "@velport/config";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatBaseUnits, parseDecimalToBaseUnits } from "@velport/validation";
import {
  AlertCircle,
  ArrowDown,
  ArrowDownUp,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Clock3,
  LoaderCircle,
  RefreshCw,
  Route,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { brandStyle, Coin } from "./branding";
import { Mark } from "./mark";
import { BuyerConnect, useBuyer } from "./buyer-connect";
import { BridgePanel } from "./bridge-panel";
import { api, post } from "./client";

export const TOKENS = {
  ...Object.fromEntries(ONYX_ASSETS.filter(t => t.swap && t.key !== WUGNOT.tokenKey).map(t => [t.symbol, t.key])),
  wugnot: WUGNOT.tokenKey,
  VPTS: VPTS_TOKEN,
  GNS: GNOSWAP.gnsTokenKey,
};

export interface WidgetView {
  id: string;
  projectId: string;
  name: string;
  inputToken: string;
  outputToken: string;
  inputDecimals?: number;
  outputDecimals?: number;
  slippageBps: number;
  fee: number;
  autoRoute?: boolean;
  showBridge?: boolean;
  wrapNative: boolean;
  primaryColor?: string;
  origins: string[];
  paused?: boolean;
  logo?: string;
  banner?: string;
  launcher?: "pill" | "outline" | "icon";
  placement?: "right" | "left";
}

export interface QuoteTerms {
  routing?: {
    checked: number;
    routes: { route: string; fee: number; expectedOutput: string }[];
  };
  expectedOutput: string;
  expiresAt: number;
  slippageBps: number;
  wrapNative: boolean;
  routerFee?: string;
  priceImpactBps?: number | null;
  inputDecimals?: number;
  outputDecimals?: number;
}

interface BoundQuote extends QuoteTerms {
  id?: string;
  inputToken: string;
  outputToken: string;
  amountIn: string;
  minimumOutput: string;
}

export function tokenName(token: string) {
  return token.split(".").at(-1) || "Token";
}

function precision(token: string, decimals?: number) {
  return decimals ?? ONYX_ASSETS.find(asset => asset.key === token)?.decimals;
}

export function tokenAmount(amount: string, token: string, decimals?: number) {
  const digits = precision(token, decimals);
  return digits === undefined ? amount + " base units" : formatBaseUnits(amount, digits);
}

export function useSecondsLeft(expiresAt?: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!expiresAt) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [expiresAt]);
  return Math.max(0, Math.ceil(((expiresAt ?? 0) - now) / 1000));
}

type Emit = (type: string, payload?: Record<string, unknown>) => void;
const channel = "velport.widget.v1";

// A response belongs only to the request that created it. Invalidate even
// when an input changes back to its original value before the response arrives.
function useQuote(emit?: Emit) {
  const request = useRef(0);
  const [quote, setQuote] = useState<BoundQuote>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const seconds = useSecondsLeft(quote?.expiresAt);
  function reset() {
    request.current++;
    setQuote(undefined);
    setBusy(false);
    setError("");
  }
  async function load(fetchQuote: () => Promise<{ quote: BoundQuote }>) {
    reset();
    const sequence = request.current;
    setBusy(true);
    try {
      const { quote: next } = await fetchQuote();
      if (sequence !== request.current) return;
      setQuote(next);
      emit?.("quote_received", {
        amountIn: next.amountIn,
        expectedOutput: next.expectedOutput,
        minimumOutput: next.minimumOutput,
      });
    } catch (e) {
      if (sequence !== request.current) return;
      setError(e instanceof Error ? e.message : "Quote unavailable. Try again.");
      emit?.("quote_error");
    } finally {
      if (sequence === request.current) setBusy(false);
    }
  }
  return { quote, busy, error, seconds, reset, load };
}

function routeLabel(route: string) {
  const pools = route.split("*POOL*").map(pool => pool.split(":"));
  const symbols = [pools[0]![0]!, ...pools.map(pool => pool[1]!)].map(tokenName);
  const tiers = pools.map(pool => Number(pool[2]) / 10000 + "%");
  return { path: symbols.join(" → "), fees: tiers.join(" + ") };
}

export function Fees({ terms, outputToken }: { terms: QuoteTerms; outputToken: string }) {
  const selected = terms.routing?.routes[0];
  return (
    <>
      {selected && <>
        <div><dt>GnoSwap path</dt><dd>{routeLabel(selected.route).path}</dd></div>
        <div><dt>Pool fees · included</dt><dd>{routeLabel(selected.route).fees}</dd></div>
      </>}
      <div>
        <dt>Est. price impact</dt>
        <dd className={(terms.priceImpactBps ?? 0) >= 500 ? "warning" : ""}>
          {typeof terms.priceImpactBps !== "number" ? "Unavailable" : (terms.priceImpactBps / 100).toFixed(2) + "%"}
        </dd>
      </div>
      <div>
        <dt>Slippage limit</dt>
        <dd>{terms.slippageBps / 100}%</dd>
      </div>
      <div>
        <dt>VELPORT fee</dt>
        <dd>0%</dd>
      </div>
      <div>
        <dt>Router fee · included</dt>
        <dd>
          {terms.routerFee === undefined
            ? "Estimate unavailable"
            : tokenAmount(terms.routerFee, outputToken, terms.outputDecimals) + " " + tokenName(outputToken)}
        </dd>
      </div>
      <div>
        <dt>Network costs</dt>
        <dd>Review in Adena</dd>
      </div>
    </>
  );
}

interface Progress {
  status: string;
  hash?: string;
}
const labels: Record<string, string> = {
  review_opened: "Review your purchase in the new window.",
  wallet_connected: "Wallet connected. Check the amounts before signing.",
  signature_requested: "Waiting for your approval in Adena…",
  submitted: "Submitted to Onyx. Waiting for confirmation…",
  confirmed: "Purchase confirmed",
  failed: "Purchase could not be confirmed.",
  review_closed: "Review closed. You can reopen it or get a new quote.",
  wallet_error: "Wallet approval did not finish. Check the review window.",
};

function useReview(widgetId: string, quoteId?: string, emit?: Emit) {
  const popup = useRef<Window | null>(null);
  const [progress, setProgress] = useState<Progress>();
  const [blocked, setBlocked] = useState(false);
  const path = quoteId ? "/sign?quote=" + encodeURIComponent(quoteId) + "&widget=" + encodeURIComponent(widgetId) : "";
  function open() {
    if (!path) return;
    popup.current = window.open(path, "_blank", "popup,width=580,height=820");
    setBlocked(!popup.current);
    if (popup.current) {
      setProgress({ status: "review_opened" });
      emit?.("review_opened");
    }
  }
  const update = useCallback(
    (status: string, hash?: string) => {
      setProgress({ status, hash });
      emit?.(status, hash ? { hash, chainId: "onyx-1" } : {});
    },
    [emit],
  );
  useEffect(() => {
    if (!quoteId) {
      setProgress(undefined);
      setBlocked(false);
      return;
    }
    function listen(event: MessageEvent) {
      const data = event.data;
      if (
        !popup.current ||
        event.source !== popup.current ||
        event.origin !== location.origin ||
        data?.channel !== channel ||
        data.quoteId !== quoteId ||
        !Object.hasOwn(labels, data.type)
      )
        return;
      update(data.type, data.hash);
    }
    window.addEventListener("message", listen);
    return () => {
      window.removeEventListener("message", listen);
      popup.current = null;
    };
  }, [quoteId, update]);
  useEffect(() => {
    if (!progress || !quoteId || ["confirmed", "failed", "review_closed"].includes(progress.status)) return;
    let pending = false;
    let active = true;
    const timer = setInterval(
      () => {
        if (!popup.current?.closed || pending) return;
        if (progress.status !== "submitted") {
          update("review_closed");
          return;
        }
        // Once the popup closes the worker keeps tracking the saved hash.
        pending = true;
        void api<Progress>("/v1/purchase/" + encodeURIComponent(quoteId) + "/status")
          .then((result) => {
            if (active && (result.status === "confirmed" || result.status === "failed"))
              update(result.status, result.hash);
          })
          .catch(() => {})
          .finally(() => {
            pending = false;
          });
      },
      progress.status === "submitted" ? 5000 : 750,
    );
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [progress, quoteId, update]);
  return { open, progress, blocked, path };
}

export function LockedPurchase({ widgetId, projectId }: { widgetId: string; projectId?: string }) {
  const [data, setData] = useState<{ widget: WidgetView; project: { slug: string } }>();
  const [parentOrigin, setParentOrigin] = useState("");
  const [message, setMessage] = useState("");
  const emit = useCallback<Emit>(
    (type, payload = {}) => {
      if (window.parent !== window && parentOrigin && data?.widget.origins.includes(parentOrigin)) {
        window.parent.postMessage({ channel, widgetId, type, payload }, parentOrigin);
      }
    },
    [parentOrigin, data, widgetId],
  );

  useEffect(() => {
    if (window.parent === window) {
      setParentOrigin(window.location.origin);
      return;
    }
    function onMessage(event: MessageEvent) {
      const packet = event.data;
      if (event.source !== window.parent || packet?.channel !== channel || packet.type !== "parent") return;
      if (packet.payload?.origin === event.origin && event.origin !== "null") setParentOrigin(event.origin);
    }
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ channel, type: "request-parent" }, "*");
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    let active = true;
    void api<{ widget: WidgetView; project: { slug: string } }>("/v1/widgets/" + encodeURIComponent(widgetId))
      .then((body) => {
        if (projectId && body.widget.projectId !== projectId)
          throw new Error("The widget belongs to a different project.");
        if (active) setData(body);
      })
      .catch((error: unknown) => {
        if (active) setMessage(error instanceof Error ? error.message : "Widget unavailable.");
      });
    return () => {
      active = false;
    };
  }, [widgetId, projectId]);

  useEffect(() => {
    const element = document.querySelector(".embed-page");
    if (!element || !parentOrigin || !data) return;
    emit("loaded");
    const { primaryColor: color, launcher, placement, logo } = data.widget;
    emit("appearance", {
      color,
      launcher,
      placement,
      logo,
      text: (brandStyle(data.widget) as Record<string, string>)["--on-brand"],
    });
    const resize = new ResizeObserver(() =>
      emit("resize", { height: Math.ceil(element.getBoundingClientRect().height) }),
    );
    resize.observe(element);
    return () => resize.disconnect();
  }, [emit, parentOrigin, data]);

  return data ? (
    <PurchaseForm
      widget={data.widget}
      embedded
      parentOrigin={parentOrigin}
      emit={emit}
      hosted={"/buy/" + data.project.slug + "?widget=" + encodeURIComponent(widgetId)}
    />
  ) : (
    <p role="status">{message || "Loading purchase widget…"}</p>
  );
}

function rate(quote: BoundQuote) {
  const input = precision(quote.inputToken, quote.inputDecimals);
  const output = precision(quote.outputToken, quote.outputDecimals);
  if (input === undefined || output === undefined) return "";
  const scaled =
    (BigInt(quote.expectedOutput) * 10n ** BigInt(input + 8)) / (BigInt(quote.amountIn) * 10n ** BigInt(output));
  return scaled ? formatBaseUnits(String(scaled), 8) : "<0.00000001";
}

function Asset({
  token,
  symbol,
  logo,
  pick,
  label,
  wrap,
}: {
  token: string;
  symbol: string;
  logo?: string;
  pick?: (value: string) => void;
  label: string;
  wrap?: boolean;
}) {
  return (
    <span className="asset">
      <Coin symbol={symbol} src={logo} />
      <strong>{symbol}</strong>
      {pick && (
        <>
          <ChevronDown size={15} />
          <select value={token} aria-label={label} onChange={(e) => pick(e.target.value)}>
            {Object.entries(TOKENS).map(([name, key]) => (
              <option value={key} key={key}>
                {wrap && key === TOKENS.wugnot ? "GNOT" : name}
              </option>
            ))}
          </select>
        </>
      )}
    </span>
  );
}

export function Steps({ step }: { step: number }) {
  return (
    <ol className="steps" aria-label="Swap progress">
      {["Quote", "Approve", "Processing", "Receipt"].map((title, i) => (
        <li key={title} aria-current={step === i ? "step" : undefined} className={i <= step ? "on" : ""}>
          <span>{i < step ? <CheckMark /> : i + 1}</span>
          {title}
        </li>
      ))}
    </ol>
  );
}
function CheckMark() {
  return <CircleCheck size={16} />;
}

export function ConfirmedAmount({ id, output, decimals }: { id: string; output: string; decimals?: number }) {
  const [result, setResult] = useState<{ id: string; received?: string }>();
  useEffect(() => {
    let active = true;
    void api<{ received?: string }>("/v1/purchase/" + encodeURIComponent(id) + "/status")
      .then(({ received }) => {
        if (active) setResult({ id, received });
      })
      .catch(() => {
        if (active) setResult({ id });
      });
    return () => {
      active = false;
    };
  }, [id]);
  if (result?.id !== id) return <p>Reading transaction result…</p>;
  return result.received ? (
    <p className="ok">
      Received {tokenAmount(result.received, output, decimals)} {tokenName(output)}
    </p>
  ) : (
    <p>Check the final amount in Adena or the explorer.</p>
  );
}

type TradeOptions = {
  pair: (input: string, output: string) => void;
  setWrap: (value: boolean) => void;
  setSlippage: (value: number) => void;
};

export function PurchaseForm({
  widget,
  linkCode,
  fixedAmount,
  embedded = false,
  parentOrigin,
  emit,
  hosted,
  draft = false,
  trade,
  wide = false,
}: {
  widget: WidgetView;
  linkCode?: string;
  fixedAmount?: string | null;
  embedded?: boolean;
  parentOrigin?: string;
  emit?: Emit;
  hosted?: string;
  draft?: boolean;
  trade?: TradeOptions;
  wide?: boolean;
}) {
  const { inputToken, outputToken, wrapNative, slippageBps, fee, autoRoute } = widget;
  const decimals = precision(inputToken, widget.inputDecimals);
  const [amount, setAmount] = useState(() => {
    if (fixedAmount) return formatBaseUnits(fixedAmount, decimals ?? 0);
    // A whole token can exceed the available depth of an Onyx pool.
    return wrapNative || (autoRoute && (decimals ?? 0) > 0) ? "0.1" : "1";
  });
  const [bridge, setBridge] = useState(false);
  const [settings, setSettings] = useState(false);
  const [details, setDetails] = useState(wide);
  const { quote, load, reset, busy, seconds, error } = useQuote(emit);
  const { open, progress, blocked, path } = useReview(widget.id, quote?.id, emit);
  const activeReview = progress && progress.status !== "review_closed";
  const pay = wrapNative ? "GNOT" : tokenName(inputToken);
  const symbol = tokenName(outputToken);
  const { address, balances } = useBuyer();
  const knownInput = Object.values(TOKENS).some((key) => key === inputToken);
  const balance = knownInput ? balances?.[pay] : null;
  const unavailable = Boolean(widget.paused || (embedded && (!parentOrigin || !widget.origins.includes(parentOrigin))));
  const validPair = Boolean(inputToken && outputToken && inputToken !== outputToken);
  const knownOutput = Object.values(TOKENS).some((key) => key === outputToken);
  const showTabs = widget.showBridge && !unavailable && !activeReview;
  const showBridge = showTabs && bridge;
  const canQuote = validPair && !unavailable && !showBridge;
  let units = "",
    invalid = "";
  if (amount) {
    try {
      units = fixedAmount || parseDecimalToBaseUnits(amount, decimals ?? 0);
    } catch (e) {
      invalid = e instanceof Error ? e.message : "Check the amount.";
    }
  }
  const excess = Boolean(balance && units && BigInt(units) > BigInt(balance));
  function change(value: string) {
    reset();
    setAmount(value);
  }
  // Tie refreshed quotes to one checkout view. Studio previews never create visits.
  const visit = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (draft || trade || unavailable || (!embedded && !location.pathname.startsWith("/buy/") && !linkCode)) return;
    if (!crypto.randomUUID) return;
    const id = crypto.randomUUID();
    visit.current = id;
    void api("/v1/widgets/" + encodeURIComponent(widget.id) + "/open", {
      method: "POST",
      headers: embedded ? { "x-velport-parent": parentOrigin ?? "" } : {},
      body: JSON.stringify({ visit:id, linkCode }),
    }).catch(() => { /* Tracking is optional. Never block a purchase on analytics. */ });
    return () => { visit.current = undefined; };
  }, [widget.id, linkCode, embedded, parentOrigin, draft, trade, unavailable]);
  function requestQuote() {
    if (!canQuote || !units || units === "0") return;
    void load(() =>
      embedded
        ? api("/v1/widgets/" + encodeURIComponent(widget.id) + "/quote", {
            method: "POST",
            headers: { "x-velport-parent": parentOrigin ?? "" },
            body: JSON.stringify({ amountIn: units, visit: visit.current }),
          })
        : post(
            draft ? "/v1/widgets/preview" : "/v1/purchase/quote",
            trade || draft
              ? { tokenIn: inputToken, tokenOut: outputToken, amountIn: units, wrapNative, slippageBps, fee, autoRoute }
              : { widgetId: widget.id, linkCode, amountIn: units, visit: visit.current },
          ),
    );
  }
  // Only quote settled inputs. Explicit refresh cancels the pending debounce.
  useEffect(() => {
    if (!canQuote || !units || units === "0" || busy || quote || error || activeReview) return;
    const timer = setTimeout(requestQuote, 600);
    return () => clearTimeout(timer);
  }, [
    units,
    canQuote,
    busy,
    quote,
    error,
    activeReview,
    amount,
    inputToken,
    outputToken,
    wrapNative,
    slippageBps,
    fee,
    autoRoute,
    parentOrigin,
  ]);
  const output = quote
    ? tokenAmount(quote.expectedOutput, outputToken, quote.outputDecimals ?? widget.outputDecimals)
    : "—";
  const live = Boolean(quote && seconds);
  const quoteRate = quote && rate(quote);
  const routing = quote?.routing;
  const selected = routing?.routes[0];
  const last = progress?.status === "confirmed" || progress?.status === "failed";
  const reviewLabel = trade ? "Review in wallet" : "Review purchase";
  const choices = trade && !activeReview;
  const note = widget.paused
    ? "Purchases are paused."
    : unavailable
      ? parentOrigin
        ? "This website isn’t enabled for this widget."
        : "Connecting to host…"
      : !outputToken
        ? "Enter a token key to preview a live quote."
        : !validPair
          ? "Select two different tokens."
          : invalid || (excess ? "This amount exceeds your wallet balance." : "") || error;
  const tabs = showTabs ? (
    <div className="widget-switch" role="group" aria-label="Transaction type">
      <button type="button" aria-pressed={!bridge} onClick={() => setBridge(false)}>Swap</button>
      <button type="button" aria-pressed={bridge} onClick={() => setBridge(true)}>Bridge</button>
    </div>
  ) : null;
  if (showBridge) return <BridgePanel tabs={tabs} />;
  return (
    <section className={"swap-card purchase-card" + (wide ? " spacious" : "")} style={brandStyle(widget)}>
      {widget.banner && !wide && <img className="widget-banner" alt="" src={widget.banner} />}
      <div className="swap-head">
        {tabs ?? <h2>{trade ? "Swap" : "Buy " + symbol}</h2>}
        <div className="swap-tools">
          {embedded && !unavailable && !activeReview && <BuyerConnect embed />}
          {!tabs && !embedded && !wide && (
            <span className="network-badge">
              <i /> Onyx testnet
            </span>
          )}
          {!activeReview && (
            <>
              <button
                className="icon-button"
                aria-label="Refresh quote"
                title="Refresh quote"
                disabled={busy || !canQuote || !units || units === "0"}
                onClick={requestQuote}
              >
                <RefreshCw size={16} className={busy ? "spin" : ""} />
              </button>
              <button
                className="icon-button"
                aria-label="Swap settings"
                aria-expanded={settings}
                onClick={() => setSettings(!settings)}
              >
                {settings ? <X size={18} /> : <SlidersHorizontal size={17} />}
              </button>
            </>
          )}
        </div>
      </div>
      {settings && !activeReview && (
        <div className="settings-box">
          <div className="spread">
            <span>Max slippage</span>
            {trade ? (
              <div className="percent">
                {[10, 50, 100, 300].map((n) => (
                  <button
                    key={n}
                    aria-pressed={n === slippageBps}
                    onClick={() => {
                      reset();
                      trade.setSlippage(n);
                    }}
                  >
                    {n / 100}%
                  </button>
                ))}
              </div>
            ) : (
              <b>{slippageBps / 100}% · Set by project</b>
            )}
          </div>
          {trade && inputToken === TOKENS.wugnot && (
            <label className="check">
              <input
                type="checkbox"
                checked={wrapNative}
                onChange={(e) => {
                  reset();
                  trade.setWrap(e.target.checked);
                }}
              />
              Wrap native GNOT
            </label>
          )}
          <p className="break">{outputToken}</p>
          <p>Verify the token realm before signing. {wrapNative && "GNOT is wrapped for this swap."}</p>
        </div>
      )}
      {activeReview ? (
        <div className="progress-box" role="status">
          {last ? (
            progress.status === "confirmed" ? (
              <CircleCheck className="ok" size={34} />
            ) : (
              <AlertCircle className="warning" size={34} />
            )
          ) : (
            <LoaderCircle className="spin" size={34} />
          )}
          <strong>{labels[progress.status]}</strong>
          {progress.status === "confirmed" && quote?.id && (
            <ConfirmedAmount id={quote.id} output={outputToken} decimals={widget.outputDecimals} />
          )}
          {progress.hash && (
            <a
              className="text-link"
              href={"https://gnoscan.io/transactions/details?chainId=onyx-1&txhash=" + progress.hash}
              target="_blank"
              rel="noreferrer"
            >
              View on explorer ↗
            </a>
          )}
          {last && (
            <button className="btn-ghost" onClick={reset}>
              New purchase
            </button>
          )}
        </div>
      ) : (
        <div className="swap-grid">
          <div className="swap-inputs">
            <div className="amount-field">
              <div className="amount-label">
                You pay
                {fixedAmount ? (
                  <small>Fixed amount</small>
                ) : decimals === undefined ? (
                  <small>Base units</small>
                ) : balance ? (
                  <div className="percent">
                    {[25, 50, 75, 100].map((percent) => (
                      <button
                        key={percent}
                        onClick={() =>
                          change(formatBaseUnits(String((BigInt(balance) * BigInt(percent)) / 100n), decimals))
                        }
                      >
                        {percent === 100 ? "Max" : percent + "%"}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              <div className="amount-row">
                <input
                  aria-label={"Amount in " + pay}
                  maxLength={64}
                  inputMode="decimal"
                  autoComplete="off"
                  value={amount}
                  placeholder="0"
                  readOnly={Boolean(fixedAmount)}
                  onChange={(e) => change(e.target.value)}
                />
                <Asset
                  token={inputToken}
                  symbol={pay}
                  wrap={wrapNative}
                  label="Input token"
                  pick={
                    choices
                      ? (key) => {
                          reset();
                          trade.pair(key, key === outputToken ? inputToken : outputToken);
                        }
                      : undefined
                  }
                />
              </div>
              {address && knownInput && (
                <small>
                  Balance {balance ? tokenAmount(balance, inputToken, decimals) : balances ? "unavailable" : "…"}
                </small>
              )}
            </div>
            {trade ? (
              <button
                className="flow-arrow"
                aria-label="Reverse swap direction"
                onClick={() => {
                  reset();
                  trade.pair(outputToken, inputToken);
                }}
              >
                <ArrowDownUp size={17} />
              </button>
            ) : (
              <span className="flow-arrow">
                <ArrowDown size={17} />
              </span>
            )}
            <div className="amount-field">
              <div className="amount-label">
                You receive <small>{quote && !seconds ? "Quote expired" : "Estimated"}</small>
              </div>
              <div className="amount-row">
                <output aria-live="polite" className={busy ? "skeleton" : ""}>
                  {output}
                </output>
                <Asset
                  token={outputToken}
                  symbol={symbol}
                  label="Output token"
                  logo={widget.logo}
                  pick={
                    choices
                      ? (key) => {
                          reset();
                          trade.pair(key === inputToken ? outputToken : inputToken, key);
                        }
                      : undefined
                  }
                />
              </div>
              {knownOutput && balances?.[symbol] && (
                <small>Balance {tokenAmount(balances[symbol]!, outputToken, widget.outputDecimals)}</small>
              )}
            </div>
            {wrapNative && balance && units === balance && <p className="warning">Keep some GNOT for network costs.</p>}
          </div>
          <div className="swap-terms">
            {autoRoute && (
              <button className="route-line" aria-expanded={details} onClick={() => setDetails(!details)}>
                <span><Route size={15} /> {selected ? routeLabel(selected.route).path : "Auto route"}</span>
                <span>{selected && routing ? routing.checked + " paths checked" : "GnoSwap"} <ChevronRight size={13} /></span>
              </button>
            )}
            <button className="quote-summary" aria-expanded={details} onClick={() => setDetails(!details)}>
              <span>
                {quoteRate
                  ? "1 " + pay + " ≈ " + quoteRate + " " + symbol
                  : busy
                    ? "Fetching quote…"
                    : "Transaction details"}
              </span>
              <span>
                {live && (
                  <>
                    <Clock3 size={13} />
                    {seconds}s
                  </>
                )}
                <ChevronDown size={15} />
              </span>
            </button>
            {details && (
              <div className="terms-body">
                <dl className="details">
                  <div>
                    <dt>Minimum received</dt>
                    <dd>
                      {quote
                        ? tokenAmount(quote.minimumOutput, outputToken, quote.outputDecimals ?? widget.outputDecimals) +
                          " " +
                          symbol
                        : "—"}
                    </dd>
                  </div>
                  <Fees
                    terms={quote ?? { expectedOutput: "", expiresAt: 0, wrapNative, slippageBps }}
                    outputToken={outputToken}
                  />
                </dl>
                <details className="route">
                  <summary>
                    {autoRoute ? "Compare routes" : "GnoSwap · " + fee / 10000 + "% pool"} <ChevronRight size={14} />
                  </summary>
                  {autoRoute && routing && quote ? (
                    <>
                      <p>{routing.routes.length} of {routing.checked} paths can fill this amount. Ranked by output before network costs.</p>
                      {routing.routes.map((candidate, index) => (
                        <p key={candidate.route} className="route-choice">
                          <span>{index === 0 && <b>Selected · </b>}{routeLabel(candidate.route).path} · {routeLabel(candidate.route).fees}</span>
                          <strong>{tokenAmount(candidate.expectedOutput, outputToken, quote.outputDecimals)} {symbol}</strong>
                        </p>
                      ))}
                    </>
                  ) : <p>{wrapNative && "GNOT → "}{tokenName(inputToken)} → {symbol}</p>}
                  <p className="break">{outputToken}</p>
                </details>
              </div>
            )}
            {note && (
              <p className="warning" role="status">
                {note}
              </p>
            )}
            {(quote?.priceImpactBps ?? 0) >= 500 && (
              <p className="warning">High price impact · {quote!.priceImpactBps! / 100}%. Try a smaller amount.</p>
            )}
            {progress?.status === "review_closed" && (
              <p className="muted" role="status">
                {labels.review_closed}
              </p>
            )}
            {live && !excess && quote?.id && !draft ? (
              embedded ? (
                <button
                  className="btn full"
                  onClick={() => {
                    if (quote.expiresAt > Date.now()) open();
                  }}
                >
                  {reviewLabel}
                  <ArrowRight size={17} />
                </button>
              ) : (
                <Link className="btn full" href={"/sign?quote=" + encodeURIComponent(quote.id)}>
                  {reviewLabel}
                  <ArrowRight size={17} />
                </Link>
              )
            ) : (
              <button
                className="btn full"
                disabled={busy || !canQuote || !units || units === "0" || excess || (live && draft)}
                onClick={requestQuote}
              >
                {busy ? (
                  <>
                    <LoaderCircle size={18} className="spin" />
                    Fetching quote…
                  </>
                ) : excess ? (
                  "Insufficient " + pay
                ) : !units || units === "0" ? (
                  "Enter an amount"
                ) : live && draft ? (
                  "Preview only · Save to publish"
                ) : quote ? (
                  "Refresh quote"
                ) : error ? (
                  "Retry quote"
                ) : (
                  "Get live quote"
                )}
              </button>
            )}
            {blocked && live && (
              <p className="warning">
                Popup blocked.{" "}
                <a className="text-link" href={path} target="_blank" rel="noreferrer">
                  Open review in a new tab ↗
                </a>
              </p>
            )}
          </div>
        </div>
      )}
      <div className="powered">
        <span>
          <Mark size={15} /> {embedded || tabs ? "VELPORT · Onyx testnet" : "Powered by VELPORT"}
        </span>
        {hosted ? (
          <a target="_blank" rel="noreferrer" href={hosted}>
            Open checkout <ArrowUpRight size={13} />
          </a>
        ) : (
          <span>Via GnoSwap</span>
        )}
      </div>
    </section>
  );
}

export function TradeForm({ onPair, compact = false, initialInput = TOKENS.wugnot, initialOutput = TOKENS.VPTS }: {
  compact?: boolean;
  initialInput?: string;
  initialOutput?: string;
  onPair?: (input: string, output: string) => void;
}) {
  const [tokenIn, setInput] = useState<string>(initialInput);
  const [tokenOut, setOutput] = useState<string>(initialOutput);
  const [wrap, setWrap] = useState(true);
  const [slippage, setSlippage] = useState(50);
  function pair(input: string, output: string) {
    setInput(input);
    setOutput(output);
    onPair?.(input, output);
  }
  return (
    <PurchaseForm
      wide={!compact}
      widget={{
        id: "trade",
        name: "Swap",
        projectId: "",
        inputToken: tokenIn,
        outputToken: tokenOut,
        wrapNative: wrap && tokenIn === TOKENS.wugnot,
        fee: 3000,
        autoRoute: true,
        showBridge: compact,
        slippageBps: slippage,
        origins: [],
      }}
      trade={{ pair, setWrap, setSlippage }}
    />
  );
}
