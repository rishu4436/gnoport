"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { formatBaseUnits, parseDecimalToBaseUnits } from "@velport/validation";
import { BuyerConnect } from "./buyer-connect";
import { api, post } from "./client";

export const TOKENS = {
  wugnot: "gno.land/r/gnoland/wugnot.wugnot",
  VPTS: "gno.land/r/g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54/vpts.VPTS",
  GNS: "gno.land/r/gnoswap/gns.GNS",
} as const;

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
  wrapNative: boolean;
  primaryColor?: string;
  origins: string[];
  paused?: boolean;
}

export interface QuoteTerms {
  expectedOutput: string;
  expiresAt: number;
  slippageBps: number;
  wrapNative: boolean;
  routerFee?: string;
  inputDecimals?: number;
  outputDecimals?: number;
}

interface BoundQuote extends QuoteTerms {
  id: string;
  inputToken: string;
  outputToken: string;
  amountIn: string;
  minimumOutput: string;
}

export function tokenName(token: string) {
  return token.split(".").at(-1) || "Token";
}

function precision(token: string, decimals?: number) {
  return decimals ?? (Object.values(TOKENS).some((key) => key === token) ? 6 : undefined);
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
      emit?.("quote_received", { amountIn: next.amountIn, expectedOutput: next.expectedOutput, minimumOutput: next.minimumOutput });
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

export function Fees({ terms, outputToken }: { terms: QuoteTerms; outputToken: string }) {
  return <>
    <div><dt>Slippage limit</dt><dd>{terms.slippageBps / 100}%</dd></div>
    <div><dt>VELPORT fee</dt><dd>0%</dd></div>
    <div><dt>Router fee · included</dt><dd>{terms.routerFee === undefined ? "Estimate unavailable" :
      tokenAmount(terms.routerFee, outputToken, terms.outputDecimals) + " " + tokenName(outputToken)}</dd></div>
    <div><dt>Network costs</dt><dd>Review in Adena</dd></div>
  </>;
}

function QuoteDetails({ quote, seconds }: { quote: BoundQuote; seconds: number }) {
  return <>
    <dl className="details quote-details">
      <div><dt>Minimum received</dt><dd>{tokenAmount(quote.minimumOutput, quote.outputToken, quote.outputDecimals)} {tokenName(quote.outputToken)}</dd></div>
      <div><dt>Quote expires</dt><dd className={seconds ? "ok" : "warning"}>{seconds ? seconds + "s" : "Expired · refresh"}</dd></div>
    </dl>
    <details className="route"><summary>Route &amp; fees · GnoSwap</summary>
      <p>{quote.wrapNative ? "GNOT → " : ""}{tokenName(quote.inputToken)} → {tokenName(quote.outputToken)}</p>
      <dl className="details"><Fees terms={quote} outputToken={quote.outputToken} /></dl>
    </details>
  </>;
}

interface Progress { status: string; hash?: string }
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
  const update = useCallback((status: string, hash?: string) => {
    setProgress({ status, hash });
    emit?.(status, hash ? { hash, chainId: "onyx-1" } : {});
  }, [emit]);
  useEffect(() => {
    if (!quoteId) { setProgress(undefined); setBlocked(false); return; }
    function listen(event: MessageEvent) {
      const data = event.data;
      if (!popup.current || event.source !== popup.current || event.origin !== location.origin ||
          data?.channel !== channel || data.quoteId !== quoteId || !Object.hasOwn(labels, data.type)) return;
      update(data.type, data.hash);
    }
    window.addEventListener("message", listen);
    return () => { window.removeEventListener("message", listen); popup.current = null; };
  }, [quoteId, update]);
  useEffect(() => {
    if (!progress || !quoteId || ["confirmed", "failed", "review_closed"].includes(progress.status)) return;
    let pending = false;
    let active = true;
    const timer = setInterval(() => {
      if (!popup.current?.closed || pending) return;
      if (progress.status !== "submitted") {
        update("review_closed");
        return;
      }
      // Once the popup closes the worker keeps tracking the saved hash.
      pending = true;
      void api<Progress>("/v1/purchase/" + encodeURIComponent(quoteId) + "/status").then((result) => {
        if (active && (result.status === "confirmed" || result.status === "failed")) update(result.status, result.hash);
      }).catch(() => {}).finally(() => { pending = false; });
    }, progress.status === "submitted" ? 5000 : 750);
    return () => { active = false; clearInterval(timer); };
  }, [progress, quoteId, update]);
  return { open, progress, blocked, path };
}

export function PurchaseForm({ widget, linkCode, fixedAmount, embedded = false, parentOrigin, emit, hosted }: {
  widget: WidgetView; linkCode?: string; fixedAmount?: string | null; embedded?: boolean;
  parentOrigin?: string; emit?: Emit; hosted?: string;
}) {
  const decimals = precision(widget.inputToken, widget.inputDecimals);
  const [amount, setAmount] = useState(() => fixedAmount ? formatBaseUnits(fixedAmount, decimals ?? 0) : widget.wrapNative ? "0.1" : "1");
  const { quote, load, reset, busy, seconds, error } = useQuote(emit);
  const { open, progress, blocked, path } = useReview(widget.id, quote?.id, emit);
  const activeReview = progress && progress.status !== "review_closed";
  const pay = widget.wrapNative ? "GNOT" : tokenName(widget.inputToken);
  const symbol = tokenName(widget.outputToken);
  const unavailable = widget.paused || (embedded && (!parentOrigin || !widget.origins.includes(parentOrigin)));
  function requestQuote() {
    void load(async () => {
      const amountIn = fixedAmount || parseDecimalToBaseUnits(amount, decimals ?? 0);
      if (amountIn === "0") throw new Error("Enter an amount above zero.");
      return embedded
        ? api("/v1/widgets/" + widget.id + "/quote", {
            method: "POST", headers: { "x-velport-parent": parentOrigin ?? "" }, body: JSON.stringify({ amountIn }),
          })
        : post("/v1/purchase/quote", { widgetId: widget.id, linkCode, amountIn });
    });
  }
  return <section className="panel swap-card purchase-card" style={{ "--accent": widget.primaryColor || "#bda8ff" } as CSSProperties}>
    <div className="card-bar"><div><span className="eyebrow">GnoSwap</span><h2>Buy {symbol}</h2></div><span className="network-badge"><i /> Onyx testnet</span></div>
    {embedded && !unavailable && !activeReview && <BuyerConnect embed />}
    <label className="amount-field">
      <span>You pay <small>{fixedAmount ? "Fixed amount" : decimals === undefined ? "Base units" : ""}</small></span>
      <span className="amount-row">
        <input aria-label={"Amount in " + pay} inputMode="decimal" value={amount} readOnly={Boolean(fixedAmount || activeReview)}
          onChange={(event) => { reset(); setAmount(event.target.value); }} />
        <strong className="token-pill"><i />{pay}</strong>
      </span>
    </label>
    <div className="flow-arrow" aria-hidden="true">↓</div>
    <div className="amount-field"><span>Estimated output</span><div className="amount-row">
      <output>{quote ? tokenAmount(quote.expectedOutput, widget.outputToken, widget.outputDecimals) : "—"}</output>
      <strong className="token-pill"><i />{symbol}</strong>
    </div></div>
    {quote && !activeReview && <QuoteDetails quote={quote} seconds={seconds} />}
    {progress && <div className="status-card" role="status">
      <strong>{labels[progress.status]}</strong>
      {progress.hash && <a className="text-link" href={"https://gnoscan.io/transactions/details?chainId=onyx-1&txhash=" + progress.hash} target="_blank" rel="noreferrer">View on explorer ↗</a>}
      {["confirmed", "failed"].includes(progress.status) && <button className="btn-ghost" onClick={reset}>New purchase</button>}
    </div>}
    {!activeReview && <div className="actions">
      <button className={quote && seconds ? "btn-ghost" : "btn full"} type="button" disabled={busy || unavailable} onClick={requestQuote}>
        {busy ? "Checking liquidity…" : quote ? "Refresh quote" : error ? "Retry quote" : "Get live quote"}
      </button>
      {quote && seconds > 0 && (embedded
        ? <button className="btn" onClick={() => { if (quote.expiresAt > Date.now()) open(); }}>Review purchase →</button>
        : <Link className="btn" href={"/sign?quote=" + encodeURIComponent(quote.id)}>Review purchase →</Link>)}
    </div>}
    {blocked && seconds > 0 && <p className="warning">Popup blocked. <a className="text-link" href={path} target="_blank" rel="noreferrer">Open review in a new tab ↗</a></p>}
    {unavailable && <p className="warning">{widget.paused ? "Purchases are paused." : parentOrigin ? "This website isn’t enabled for this widget." : "Connecting to host…"}</p>}
    {error && <p className="warning" role="status">{error}</p>}
    <details className="route token-info"><summary>Token details · {symbol}</summary><p className="break">{widget.outputToken}</p>
      <p>Check this realm before signing. {widget.wrapNative && "GNOT is wrapped for the swap."}</p></details>
    <div className="powered"><span>Powered by VELPORT</span>{hosted && <a className="text-link" target="_blank" rel="noreferrer" href={hosted}>Open checkout ↗</a>}</div>
  </section>;
}

export function LockedPurchase({ widgetId, projectId }: { widgetId: string; projectId?: string }) {
  const [data, setData] = useState<{ widget: WidgetView; project: { slug: string } }>();
  const [parentOrigin, setParentOrigin] = useState("");
  const [message, setMessage] = useState("");
  const emit = useCallback<Emit>((type, payload = {}) => {
    if (window.parent !== window && parentOrigin && data?.widget.origins.includes(parentOrigin)) {
      window.parent.postMessage({ channel, widgetId, type, payload }, parentOrigin);
    }
  }, [parentOrigin, data, widgetId]);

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
        if (projectId && body.widget.projectId !== projectId) throw new Error("The widget belongs to a different project.");
        if (active) setData(body);
      }).catch((error: unknown) => { if (active) setMessage(error instanceof Error ? error.message : "Widget unavailable."); });
    return () => { active = false; };
  }, [widgetId, projectId]);

  useEffect(() => {
    const element = document.querySelector(".embed-page");
    if (!element || !parentOrigin || !data) return;
    emit("loaded");
    const resize = new ResizeObserver(() => emit("resize", { height: Math.ceil(element.getBoundingClientRect().height) }));
    resize.observe(element);
    return () => resize.disconnect();
  }, [emit, parentOrigin, data]);

  return data ? <PurchaseForm widget={data.widget} embedded parentOrigin={parentOrigin} emit={emit}
    hosted={"/buy/" + data.project.slug + "?widget=" + encodeURIComponent(widgetId)} />
    : <p role="status">{message || "Loading purchase widget…"}</p>;
}

export function TradeForm({ onPair }: { onPair?: (input: string, output: string) => void }) {
  const [tokenIn, setTokenIn] = useState<string>(TOKENS.wugnot);
  const [tokenOut, setTokenOut] = useState<string>(TOKENS.VPTS);
  const [amount, setAmount] = useState("0.1");
  const [wrap, setWrap] = useState(true);
  const { quote, reset, load, busy, error, seconds } = useQuote();
  function pair(input: string, output: string) {
    reset();
    setTokenIn(input);
    setTokenOut(output);
    onPair?.(input, output);
  }
  function requestQuote() {
    void load(async () => {
      const amountIn = parseDecimalToBaseUnits(amount, 6);
      if (amountIn === "0") throw new Error("Enter an amount above zero.");
      return post("/v1/purchase/quote", { tokenIn, tokenOut, amountIn, wrapNative: wrap && tokenIn === TOKENS.wugnot });
    });
  }
  return <section className="panel swap-card">
    <div className="card-bar"><div><span className="eyebrow">GnoSwap</span><h2>Swap</h2></div><span className="network-badge"><i /> Onyx testnet</span></div>
    <div className="amount-field">
      <label htmlFor="swap-amount">You pay</label>
      <div className="amount-row">
        <input id="swap-amount" inputMode="decimal" value={amount} onChange={(event) => { reset(); setAmount(event.target.value); }} />
        <select aria-label="Input token" value={tokenIn} onChange={(event) => { pair(event.target.value, tokenOut); }}>
          {Object.entries(TOKENS).map(([symbol, key]) => <option value={key} key={key}>{symbol === "wugnot" && wrap ? "GNOT" : symbol}</option>)}
        </select>
      </div>
    </div>
    <button className="swap-direction" type="button" aria-label="Reverse swap direction" onClick={() => { pair(tokenOut, tokenIn); }}>⇅</button>
    <div className="amount-field">
      <label htmlFor="swap-output">You receive</label>
      <div className="amount-row">
        <output>{quote ? tokenAmount(quote.expectedOutput, tokenOut) : "0.00"}</output>
        <select aria-label="Output token" id="swap-output" value={tokenOut} onChange={(event) => { pair(tokenIn, event.target.value); }}>
          {Object.entries(TOKENS).map(([symbol, key]) => <option value={key} key={key}>{symbol}</option>)}
        </select>
      </div>
    </div>
    {tokenIn === TOKENS.wugnot && <label className="check"><input type="checkbox" checked={wrap} onChange={(event) => { reset(); setWrap(event.target.checked); }} /> Wrap native GNOT</label>}
    {quote && <QuoteDetails quote={quote} seconds={seconds} />}
    <div className="actions">
      <button className={quote ? "btn-ghost" : "btn full"} type="button" disabled={busy || tokenIn === tokenOut} onClick={() => void requestQuote()}>
        {busy ? "Checking liquidity…" : quote ? "Refresh quote" : "Get live quote"}
      </button>
      {quote && seconds > 0 && <Link className="btn" href={`/sign?quote=${encodeURIComponent(quote.id)}`}>Review in wallet <span aria-hidden="true">→</span></Link>}
    </div>
    {error && <p className="warning" role="status">{error}</p>}
  </section>;
}
