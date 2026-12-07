"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, post } from "./client";

export const TOKENS = {
  wugnot: "gno.land/r/gnoland/wugnot.wugnot",
  VPTS: "gno.land/r/g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54/vpts.VPTS",
  GNS: "gno.land/r/gnoswap/gns.GNS",
} as const;

export interface WidgetView {
  id: string;
  name: string;
  inputToken: string;
  outputToken: string;
  slippageBps: number;
  fee: number;
  wrapNative: boolean;
}

interface BoundQuoteView {
  id: string;
  inputToken: string;
  outputToken: string;
  amountIn: string;
  minimumOutput: string;
  expectedOutput: string;
  expiresAt: number;
}

export function tokenName(token: string): string {
  return token.split(".").at(-1) || "Token";
}

export function tokenAmount(amount: string, token: string): string {
  if (!/^[0-9]+$/.test(amount) || !Object.values(TOKENS).some((key) => key === token)) return amount;
  const padded = amount.padStart(7, "0");
  const fraction = padded.slice(-6).replace(/0+$/, "");
  return padded.slice(0, -6) + (fraction ? `.${fraction}` : "");
}

function QuoteDetails({ quote }: { quote: BoundQuoteView }) {
  return <dl className="details quote-details">
    <div><dt>Estimated output</dt><dd>{tokenAmount(quote.expectedOutput, quote.outputToken)} {tokenName(quote.outputToken)}</dd></div>
    <div><dt>Minimum received</dt><dd>{tokenAmount(quote.minimumOutput, quote.outputToken)} {tokenName(quote.outputToken)}</dd></div>
    <div><dt>Route</dt><dd>GnoSwap · Onyx</dd></div>
  </dl>;
}

export function PurchaseForm({ widget, linkCode, fixedAmount, embedded = false, parentOrigin }: {
  widget: WidgetView; linkCode?: string; fixedAmount?: string | null; embedded?: boolean; parentOrigin?: string;
}) {
  const [amount, setAmount] = useState(fixedAmount || "100000");
  const [quote, setQuote] = useState<BoundQuoteView | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const reviewPath = quote && `/sign?quote=${encodeURIComponent(quote.id)}${embedded ? `&widget=${encodeURIComponent(widget.id)}` : ""}`;

  async function requestQuote() {
    setBusy(true);
    setMessage("");
    setQuote(null);
    try {
      const response = embedded
        ? await api<{ quote: BoundQuoteView }>(`/v1/widgets/${widget.id}/quote`, {
            method: "POST", headers: { "x-velport-parent": parentOrigin ?? "" }, body: JSON.stringify({ amountIn: amount }),
          })
        : await post<{ quote: BoundQuoteView }>("/v1/purchase/quote", { widgetId: widget.id, linkCode, amountIn: amount });
      setQuote(response.quote);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Quote unavailable.");
    } finally {
      setBusy(false);
    }
  }

  function showReview() {
    if (!reviewPath || !quote || quote.expiresAt <= Date.now()) {
      setQuote(null);
      setMessage("The quote expired. Refresh the quote before signing.");
      return;
    }
    const popup = window.open(reviewPath, "_blank", "popup,width=560,height=760");
    if (!popup) setMessage("Your browser blocked the signing window. Allow popups and try again.");
  }

  return (
    <section className="panel swap-card">
      <div className="card-bar"><div><span className="eyebrow">GnoSwap</span><h2>Buy {tokenName(widget.outputToken)}</h2></div><span className="network-badge"><i /> Onyx</span></div>
      <label className="amount-field">
        <span>You pay <small>Base units</small></span>
        <span className="amount-row">
          <input aria-label="Amount in base units" inputMode="numeric" value={amount} readOnly={Boolean(fixedAmount)}
            onChange={(event) => { setAmount(event.target.value); setQuote(null); }} />
          <strong className="token-pill"><i />{widget.wrapNative ? "GNOT" : tokenName(widget.inputToken)}</strong>
        </span>
      </label>
      {quote && <QuoteDetails quote={quote} />}
      <div className="actions">
        <button className={quote ? "btn-ghost" : "btn full"} type="button" disabled={busy || (embedded && !parentOrigin)} onClick={() => void requestQuote()}>
          {busy ? "Checking liquidity…" : quote ? "Refresh quote" : "Get live quote"}
        </button>
        {reviewPath && (embedded
          ? <button className="btn" onClick={showReview}>Review purchase <span aria-hidden="true">→</span></button>
          : <Link className="btn" href={reviewPath}>Review purchase <span aria-hidden="true">→</span></Link>)}
      </div>
      {message && <p className="warning" role="status">{message}</p>}
    </section>
  );
}

export function LockedPurchase({ widgetId }: { widgetId: string }) {
  const [widget, setWidget] = useState<WidgetView | null>(null);
  const [parentOrigin, setParentOrigin] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (window.parent === window) {
      setParentOrigin(window.location.origin);
      return;
    }
    function onMessage(event: MessageEvent) {
      const data = event.data as { channel?: string; type?: string; payload?: { origin?: string } } | null;
      if (event.source !== window.parent || !data || data.channel !== "velport.widget.v1" || data.type !== "parent") return;
      if (data.payload?.origin === event.origin) setParentOrigin(event.origin);
    }
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ channel: "velport.widget.v1", type: "request-parent" }, "*");
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    let active = true;
    void api<{ widget: WidgetView }>(`/v1/widgets/${encodeURIComponent(widgetId)}`)
      .then((body) => { if (active) setWidget(body.widget); })
      .catch((error: unknown) => { if (active) setMessage(error instanceof Error ? error.message : "Widget unavailable."); });
    return () => { active = false; };
  }, [widgetId]);

  return widget ? <PurchaseForm widget={widget} embedded parentOrigin={parentOrigin} /> : <p role="status">{message || "Loading purchase widget…"}</p>;
}

export function TradeForm() {
  const [tokenIn, setTokenIn] = useState<string>(TOKENS.wugnot);
  const [tokenOut, setTokenOut] = useState<string>(TOKENS.VPTS);
  const [amount, setAmount] = useState("0.1");
  const [wrap, setWrap] = useState(true);
  const [quote, setQuote] = useState<BoundQuoteView | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function requestQuote() {
    setBusy(true);
    setMessage("");
    setQuote(null);
    try {
      if (!/^\d+(\.\d{1,6})?$/.test(amount)) throw new Error("Enter an amount with up to six decimal places.");
      const [whole, fraction = ""] = amount.split(".");
      const amountIn = BigInt(whole + fraction.padEnd(6, "0")).toString();
      const response = await post<{ quote: BoundQuoteView }>("/v1/purchase/quote", { tokenIn, tokenOut, amountIn, wrapNative: wrap && tokenIn === TOKENS.wugnot });
      setQuote(response.quote);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Quote unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel swap-card">
    <div className="card-bar"><div><span className="eyebrow">GnoSwap</span><h2>Swap</h2></div><span className="network-badge"><i /> Onyx</span></div>
    <div className="amount-field">
      <label htmlFor="swap-amount">You pay</label>
      <div className="amount-row">
        <input id="swap-amount" inputMode="decimal" value={amount} onChange={(event) => { setQuote(null); setAmount(event.target.value); }} />
        <select aria-label="Input token" value={tokenIn} onChange={(event) => { setQuote(null); setTokenIn(event.target.value); }}>
          {Object.entries(TOKENS).map(([symbol, key]) => <option value={key} key={key}>{symbol === "wugnot" && wrap ? "GNOT" : symbol}</option>)}
        </select>
      </div>
    </div>
    <button className="swap-direction" type="button" aria-label="Reverse swap direction" onClick={() => { setTokenIn(tokenOut); setTokenOut(tokenIn); setQuote(null); }}>⇅</button>
    <div className="amount-field">
      <label htmlFor="swap-output">You receive</label>
      <div className="amount-row">
        <output>{quote ? tokenAmount(quote.expectedOutput, tokenOut) : "0.00"}</output>
        <select id="swap-output" value={tokenOut} onChange={(event) => { setQuote(null); setTokenOut(event.target.value); }}>
          {Object.entries(TOKENS).map(([symbol, key]) => <option value={key} key={key}>{symbol}</option>)}
        </select>
      </div>
    </div>
    {tokenIn === TOKENS.wugnot && <label className="check"><input type="checkbox" checked={wrap} onChange={(event) => { setQuote(null); setWrap(event.target.checked); }} /> Wrap native GNOT</label>}
    {quote && <QuoteDetails quote={quote} />}
    <div className="actions">
      <button className={quote ? "btn-ghost" : "btn full"} type="button" disabled={busy || tokenIn === tokenOut} onClick={() => void requestQuote()}>
        {busy ? "Checking liquidity…" : quote ? "Refresh quote" : "Get live quote"}
      </button>
      {quote && <Link className="btn" href={`/sign?quote=${encodeURIComponent(quote.id)}`}>Review in wallet <span aria-hidden="true">→</span></Link>}
    </div>
    {message && <p className="warning" role="status">{message}</p>}
  </section>;
}
