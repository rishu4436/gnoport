"use client";

import { useEffect, useState } from "react";
import { api } from "./client";

interface WidgetView {
  id: string;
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
}

export function LockedPurchase({ widgetId }: { widgetId: string }) {
  const [widget, setWidget] = useState<WidgetView | null>(null);
  const [parentOrigin, setParentOrigin] = useState("");
  const [amount, setAmount] = useState("1000000");
  const [result, setResult] = useState("The host page cannot choose the token, the recipient, or the minimum.");

  useEffect(() => {
    if (window.parent === window) {
      setParentOrigin(window.location.origin);
      return;
    }
    function onMessage(event: MessageEvent) {
      const data = event.data as { channel?: string; type?: string; payload?: { origin?: string } } | null;
      if (!data || data.channel !== "velport.widget.v1" || data.type !== "parent") return;
      if (data.payload?.origin !== event.origin) return;
      setParentOrigin(event.origin);
    }
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ channel: "velport.widget.v1", type: "request-parent" }, "*");
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    void api<{ widget: WidgetView }>(`/v1/widgets/${widgetId}`)
      .then((body) => setWidget(body.widget))
      .catch((error: unknown) => setResult(error instanceof Error ? error.message : "Widget lookup failed."));
  }, [widgetId]);

  async function quote() {
    if (!parentOrigin) {
      setResult("Waiting for the host origin. An unknown parent cannot request a quote.");
      return;
    }
    try {
      const body = await api<{ quote: BoundQuoteView }>(`/v1/widgets/${widgetId}/quote`, {
        method: "POST",
        headers: { "x-velport-parent": parentOrigin },
        body: JSON.stringify({ amountIn: amount }),
      });
      const popup = window.open(
        `${window.location.origin}/sign?widget=${encodeURIComponent(widgetId)}&quote=${encodeURIComponent(body.quote.id)}`,
        "velport-sign",
        "popup,width=480,height=760",
      );
      setResult(
        popup
          ? `Quote ${body.quote.id}\nPay ${body.quote.amountIn} of ${body.quote.inputToken}\nMinimum ${body.quote.minimumOutput} of ${body.quote.outputToken}\nReview opens in a VELPORT window.`
          : "The browser blocked the signing window. Allow popups for this site and try again.",
      );
    } catch (error) {
      setResult(error instanceof Error ? error.message : "Quote failed.");
    }
  }

  return (
    <section className="panel">
      <h2 style={{ marginTop: 0 }}>Buy</h2>
      {widget ? (
        <p className="lede" style={{ fontSize: 15 }}>
          Input {widget.inputToken}
          <br />
          Output {widget.outputToken}
          <br />
          Fee tier {widget.fee}. Slippage {widget.slippageBps} bps. {widget.wrapNative ? "Native GNOT is wrapped first." : "The input token must already be in the wallet."}
        </p>
      ) : (
        <p className="lede">Loading the saved widget.</p>
      )}
      <label>
        Amount in base units
        <input className="num" value={amount} onChange={(event) => setAmount(event.target.value)} />
      </label>
      <div className="actions">
        <button className="btn" type="button" onClick={() => void quote()} disabled={!widget || !parentOrigin}>
          Review purchase
        </button>
      </div>
      <pre className="num" style={{ whiteSpace: "pre-wrap" }}>{result}</pre>
    </section>
  );
}
