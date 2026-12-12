"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { post } from "../../src/client";
import { Fees, tokenAmount, tokenName, useSecondsLeft, type QuoteTerms } from "../../src/purchase";
import { broadcast, walletAccount } from "../../src/wallet";

interface Prepared {
  quote: QuoteTerms;
  intent: { id: string };
  messages: { type: string; value: { func: string; pkg_path: string; args: string[]; send: string } }[];
  memo: string;
  deadlineUnix: number;
  networkInfo: { chainId: string; rpcUrl: string };
  locked: { inputToken: string; outputToken: string; amountIn: string; minimumOutput: string; caller: string };
}

interface Tracking {
  id: string;
  hash: string;
  status: string;
}

function notify(quoteId: string, type: string, hash?: string) {
  window.opener?.postMessage({ channel: "velport.widget.v1", quoteId, type, hash }, location.origin);
}

function SignBody() {
  const params = useSearchParams();
  const widgetId = params.get("widget");
  const quoteId = params.get("quote") ?? "";
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [tracking, setTracking] = useState<Tracking | null>(null);
  const seconds = useSecondsLeft(prepared?.quote.expiresAt);
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!quoteId) return;
    try {
      const entry = sessionStorage.getItem(`velport-purchase:${quoteId}`);
      if (entry) setTracking(JSON.parse(entry) as Tracking);
    } catch {
      // Tracking still works while this window remains open.
    }
  }, [quoteId]);

  useEffect(() => {
    if (!tracking || tracking.status === "confirmed" || tracking.status === "failed") return;
    let active = true;
    let pending = false;
    const refresh = () => {
      if (pending) return;
      pending = true;
      void (async () => {
        if (tracking.status === "broadcast") {
          await post(`/v1/transactions/${tracking.id}/hash`, { hash: tracking.hash });
          if (active) {
            const submitted = { ...tracking, status: "submitted" };
            setTracking(submitted);
            try { sessionStorage.setItem(`velport-purchase:${quoteId}`, JSON.stringify(submitted)); } catch {}
            notify(quoteId, "submitted", tracking.hash);
          }
          return;
        }
        const response = await post<{ intent: { status: string }; matchReason: string }>(`/v1/transactions/${tracking.id}/refresh`);
        if (active && ["confirmed", "failed"].includes(response.intent.status)) {
          setTracking({ ...tracking, status: response.intent.status });
          notify(quoteId, response.intent.status, tracking.hash);
          try { sessionStorage.setItem(`velport-purchase:${quoteId}`, JSON.stringify({ ...tracking, status: response.intent.status })); } catch {}
          setResult(response.matchReason);
        }
      })().catch(() => {
        if (active) setResult("Tracking will retry. Keep the hash for your records.");
      }).finally(() => { pending = false; });
    };
    refresh();
    const timer = setInterval(refresh, 5000);
    return () => { active = false; clearInterval(timer); };
  }, [quoteId, tracking]);

  async function action(sign: boolean) {
    setBusy(true);
    setResult("");
    try {
      const caller = await walletAccount(!sign);
      const path = widgetId ? "/v1/widgets/" + encodeURIComponent(widgetId) + "/prepare" : "/v1/purchase/prepare";
      if (sign && caller !== prepared?.locked.caller) throw new Error("The wallet changed. Open a fresh quote for this account.");
      const current = await post<Prepared>(path, { quoteId, caller });
      if (current.networkInfo.chainId !== "onyx-1") throw new Error("This checkout supports Onyx only.");
      if (!sign) {
        setPrepared(current);
        notify(quoteId, "wallet_connected");
        return;
      }
      if (!prepared || current.intent.id !== prepared.intent.id || current.memo !== prepared.memo ||
          JSON.stringify(current.messages) !== JSON.stringify(prepared.messages)) {
        throw new Error("The transaction changed. Request a fresh quote.");
      }
      if (Math.min(prepared.deadlineUnix * 1000, prepared.quote.expiresAt) <= Date.now()) throw new Error("Quote expired. Request another quote.");
      notify(quoteId, "signature_requested");
      const hash = await broadcast({ messages: current.messages, memo: current.memo, networkInfo: current.networkInfo });
      const submitted = { id: current.intent.id, hash, status: "broadcast" };
      setTracking(submitted);
      try { sessionStorage.setItem(`velport-purchase:${quoteId}`, JSON.stringify(submitted)); } catch {}
    } catch (error) {
      notify(quoteId, "wallet_error");
      setResult(error instanceof Error ? error.message : "Wallet request failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page narrow-page review-page">
      <section className="panel">
        <span className="network-badge"><i /> VELPORT · Onyx testnet</span>
        <h1 className="section-title">Review purchase</h1>
        {!prepared && !tracking && <p className="muted">Connect Adena on Onyx to check your quote. You’ll approve the swap separately.</p>}
        {prepared && <>
          <dl className="details">
            <div><dt>You pay</dt><dd>{tokenAmount(prepared.locked.amountIn, prepared.locked.inputToken, prepared.quote.inputDecimals)} {prepared.quote.wrapNative ? "GNOT" : tokenName(prepared.locked.inputToken)}</dd></div>
            <div><dt>Estimated output</dt><dd>{tokenAmount(prepared.quote.expectedOutput, prepared.locked.outputToken, prepared.quote.outputDecimals)} {tokenName(prepared.locked.outputToken)}</dd></div>
            <div><dt>Minimum received</dt><dd>{tokenAmount(prepared.locked.minimumOutput, prepared.locked.outputToken, prepared.quote.outputDecimals)} {tokenName(prepared.locked.outputToken)}</dd></div>
            <Fees terms={prepared.quote} outputToken={prepared.locked.outputToken} />
            <div><dt>Signing wallet</dt><dd className="break">{prepared.locked.caller}</dd></div>
            <div><dt>Token</dt><dd className="break">{prepared.locked.outputToken}</dd></div>
            {!tracking && <div><dt>Quote expires</dt><dd className={seconds ? "ok" : "warning"}>{seconds ? seconds + "s" : "Expired · get a new quote"}</dd></div>}
          </dl>
          <details className="route"><summary>GnoSwap · {prepared.messages.map(({ value }) => value.func).join(" → ")}</summary>
            <p className="break">From {prepared.locked.inputToken} {prepared.quote.wrapNative && "(wrapped from native GNOT)"}</p>
            <p>Base units · {prepared.locked.amountIn} in, minimum {prepared.locked.minimumOutput} out</p>
            <pre className="output">{JSON.stringify(prepared.messages, null, 2)}</pre>
          </details>
        </>}
        {tracking
          ? <div className="status-card" role="status">
              <strong>{tracking.status === "confirmed" ? "Purchase confirmed" : tracking.status === "failed" ? "Purchase could not be confirmed" : "Submitted to Onyx"}</strong>
              <p><a className="text-link break" href={`https://gnoscan.io/transactions/details?chainId=onyx-1&txhash=${tracking.hash}`} target="_blank" rel="noreferrer">{tracking.hash}</a></p>
            </div>
          : <button className="btn full" disabled={busy || !quoteId || Boolean(prepared && !seconds)} onClick={() => void action(Boolean(prepared))}>
              {busy ? "Waiting for Adena…" : prepared ? "Sign in Adena" : "Connect and review"}
            </button>}
        <button className="btn-ghost full" disabled={busy} onClick={() => {
          if (window.opener) window.close();
          else if (history.length > 1) history.back();
          else location.assign("/");
        }}>{widgetId ? "Return to widget" : "Back to checkout"}</button>
        {!quoteId && <p className="warning">Open a live quote before reviewing a purchase.</p>}
        {result && <p className={tracking?.status === "confirmed" ? "ok" : "warning"} role="status">{result}</p>}
      </section>
    </div>
  );
}

export default function SignPage() {
  return <Suspense fallback={<p className="page">Loading review…</p>}><SignBody /></Suspense>;
}
