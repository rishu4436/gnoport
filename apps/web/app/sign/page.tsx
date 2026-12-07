"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { post } from "../../src/client";
import { broadcast, walletAccount } from "../../src/wallet";

interface Prepared {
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

function SignBody() {
  const params = useSearchParams();
  const widgetId = params.get("widget");
  const quoteId = params.get("quote") ?? "";
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [tracking, setTracking] = useState<Tracking | null>(null);
  const [posted, setPosted] = useState(false);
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
    const timer = setInterval(() => {
      void (async () => {
        if (!posted) {
          await post(`/v1/transactions/${tracking.id}/hash`, { hash: tracking.hash });
          if (active) setPosted(true);
        }
        const response = await post<{ intent: { status: string }; matchReason: string }>(`/v1/transactions/${tracking.id}/refresh`);
        if (active && ["confirmed", "failed"].includes(response.intent.status)) {
          setTracking({ ...tracking, status: response.intent.status });
          try { sessionStorage.removeItem(`velport-purchase:${quoteId}`); } catch {}
          setResult(response.matchReason);
        }
      })().catch(() => {
        if (active) setResult("Tracking will retry. Keep the hash for your records.");
      });
    }, 4000);
    return () => { active = false; clearInterval(timer); };
  }, [posted, quoteId, tracking]);

  async function action(sign: boolean) {
    setBusy(true);
    setResult("");
    try {
      const caller = await walletAccount(!sign);
      if (!sign) {
        const path = widgetId ? `/v1/widgets/${encodeURIComponent(widgetId)}/prepare` : "/v1/purchase/prepare";
        setPrepared(await post<Prepared>(path, { quoteId, caller }));
        return;
      }
      if (!prepared || caller !== prepared.locked.caller) throw new Error("The wallet changed. Open a fresh quote for this account.");
      if (prepared.deadlineUnix * 1000 <= Date.now()) throw new Error("The signing deadline passed. Request another quote.");
      const hash = await broadcast({ messages: prepared.messages, memo: prepared.memo, networkInfo: prepared.networkInfo });
      const submitted = { id: prepared.intent.id, hash, status: "submitted" };
      setTracking(submitted);
      try { sessionStorage.setItem(`velport-purchase:${quoteId}`, JSON.stringify(submitted)); } catch {}
      await post(`/v1/transactions/${prepared.intent.id}/hash`, { hash });
      setPosted(true);
    } catch (error) {
      setResult(error instanceof Error ? error.message : "Wallet request failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page narrow-page">
      <section className="panel">
        <span className="network-badge"><i /> Onyx testnet</span>
        <h1 className="section-title">Review purchase</h1>
        {prepared && <dl className="details">
          <div><dt>You pay</dt><dd>{prepared.locked.amountIn} · {prepared.locked.inputToken.split(".").at(-1)}</dd></div>
          <div><dt>Minimum received</dt><dd>{prepared.locked.minimumOutput} · {prepared.locked.outputToken.split(".").at(-1)}</dd></div>
          <div><dt>Signing wallet</dt><dd className="break">{prepared.locked.caller}</dd></div>
          <div><dt>Calls</dt><dd>{prepared.messages.map(({ value }) => value.func).join(" → ")}</dd></div>
          <div><dt>Units</dt><dd>Base units</dd></div>
        </dl>}
        {tracking
          ? <div className="status-card" role="status">
              <strong>{tracking.status === "confirmed" ? "Purchase confirmed" : tracking.status === "failed" ? "Purchase could not be confirmed" : "Submitted to Onyx"}</strong>
              <p><a className="text-link break" href={`https://gnoscan.io/transactions/details?chainId=onyx-1&txhash=${tracking.hash}`} target="_blank" rel="noreferrer">{tracking.hash}</a></p>
            </div>
          : <button className="btn full" disabled={busy || !quoteId} onClick={() => void action(Boolean(prepared))}>
              {busy ? "Waiting for Adena…" : prepared ? "Sign in Adena" : "Connect and review"}
            </button>}
        {!quoteId && <p className="warning">Open a live quote before reviewing a purchase.</p>}
        {result && <p className={tracking?.status === "confirmed" ? "ok" : "warning"} role="status">{result}</p>}
      </section>
    </div>
  );
}

export default function SignPage() {
  return <Suspense fallback={<p className="page">Loading review…</p>}><SignBody /></Suspense>;
}
