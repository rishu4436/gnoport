"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { post } from "../../src/client";
import { ArrowUpRight, CircleCheck, CircleAlert, LoaderCircle, Wallet } from "lucide-react";
import { Coin } from "../../src/branding";
import { useBalances } from "../../src/buyer-connect";
import {
  ConfirmedAmount,
  Steps,
  TOKENS,
  Fees,
  tokenAmount,
  tokenName,
  useSecondsLeft,
  type QuoteTerms,
} from "../../src/purchase";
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
  started?: number;
  finished?: number;
  receipt?: Pick<Prepared, "locked" | "quote">;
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
  const final = tracking?.status === "confirmed" || tracking?.status === "failed";
  const confirmed = tracking?.status === "confirmed";
  const receipt = tracking?.receipt;
  const balances = useBalances(confirmed ? receipt?.locked.caller || "" : "");
  const reviewBalances = useBalances(prepared?.locked.caller ?? "");
  const output = receipt?.locked.outputToken ?? "";
  const symbol = tokenName(output);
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
            try {
              sessionStorage.setItem(`velport-purchase:${quoteId}`, JSON.stringify(submitted));
            } catch {}
            notify(quoteId, "submitted", tracking.hash);
          }
          return;
        }
        const response = await post<{ intent: { status: string }; matchReason: string }>(
          `/v1/transactions/${tracking.id}/refresh`,
        );
        if (active && ["confirmed", "failed"].includes(response.intent.status)) {
          const finished = { ...tracking, status: response.intent.status, finished: Date.now() };
          setTracking(finished);
          notify(quoteId, response.intent.status, tracking.hash);
          try {
            sessionStorage.setItem(`velport-purchase:${quoteId}`, JSON.stringify(finished));
          } catch {}
          setResult(response.matchReason);
        }
      })()
        .catch(() => {
          if (active) setResult("Tracking will retry. Keep the hash for your records.");
        })
        .finally(() => {
          pending = false;
        });
    };
    refresh();
    const timer = setInterval(refresh, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [quoteId, tracking]);

  async function action(sign: boolean) {
    setBusy(true);
    setResult("");
    try {
      const caller = await walletAccount(!sign);
      const path = widgetId ? "/v1/widgets/" + encodeURIComponent(widgetId) + "/prepare" : "/v1/purchase/prepare";
      if (sign && caller !== prepared?.locked.caller)
        throw new Error("The wallet changed. Open a fresh quote for this account.");
      const current = await post<Prepared>(path, { quoteId, caller });
      if (current.networkInfo.chainId !== "onyx-1") throw new Error("This checkout supports Onyx only.");
      if (!sign) {
        setPrepared(current);
        notify(quoteId, "wallet_connected");
        return;
      }
      if (
        !prepared ||
        current.intent.id !== prepared.intent.id ||
        current.memo !== prepared.memo ||
        JSON.stringify(current.messages) !== JSON.stringify(prepared.messages)
      ) {
        throw new Error("The transaction changed. Request a fresh quote.");
      }
      if (Math.min(prepared.deadlineUnix * 1000, prepared.quote.expiresAt) <= Date.now())
        throw new Error("Quote expired. Request another quote.");
      notify(quoteId, "signature_requested");
      const hash = await broadcast({
        messages: current.messages,
        memo: current.memo,
        networkInfo: current.networkInfo,
      });
      const submitted = {
        id: current.intent.id,
        hash,
        status: "broadcast",
        started: Date.now(),
        receipt: { locked: current.locked, quote: current.quote },
      };
      setTracking(submitted);
      try {
        sessionStorage.setItem(`velport-purchase:${quoteId}`, JSON.stringify(submitted));
      } catch {}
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
        <div className="spread">
          <span className="eyebrow">VELPORT</span>
          <span className="network-badge">
            <i /> Onyx testnet
          </span>
        </div>
        <Steps step={tracking ? (final ? 3 : 2) : 1} />
        <div className="review-icon">
          {tracking ? (
            confirmed ? (
              <CircleCheck className="ok" />
            ) : final ? (
              <CircleAlert className="warning" />
            ) : (
              <LoaderCircle className="spin" />
            )
          ) : (
            <Wallet />
          )}
        </div>
        <h1 className="section-title">
          {tracking
            ? confirmed
              ? "Purchase confirmed"
              : final
                ? "Purchase failed"
                : "Swap in progress"
            : "Review purchase"}
        </h1>
        {!prepared && !tracking && (
          <p className="muted">
            Connect Adena on Onyx to verify the amounts and fees. You’ll approve the swap separately.
          </p>
        )}
        {prepared && !tracking && (
          <>
            <dl className="details">
              <div>
                <dt>You pay</dt>
                <dd>
                  {tokenAmount(prepared.locked.amountIn, prepared.locked.inputToken, prepared.quote.inputDecimals)}{" "}
                  {prepared.quote.wrapNative ? "GNOT" : tokenName(prepared.locked.inputToken)}
                </dd>
              </div>
              <div>
                <dt>Estimated output</dt>
                <dd>
                  {tokenAmount(
                    prepared.quote.expectedOutput,
                    prepared.locked.outputToken,
                    prepared.quote.outputDecimals,
                  )}{" "}
                  {tokenName(prepared.locked.outputToken)}
                </dd>
              </div>
              <div>
                <dt>Minimum received</dt>
                <dd>
                  {tokenAmount(
                    prepared.locked.minimumOutput,
                    prepared.locked.outputToken,
                    prepared.quote.outputDecimals,
                  )}{" "}
                  {tokenName(prepared.locked.outputToken)}
                </dd>
              </div>
              <Fees terms={prepared.quote} outputToken={prepared.locked.outputToken} />
              <div>
                <dt>Network</dt>
                <dd>Onyx testnet · {prepared.networkInfo.chainId}</dd>
              </div>
              <div>
                <dt>GNOT balance before fees</dt>
                <dd>{reviewBalances?.GNOT ? tokenAmount(reviewBalances.GNOT, TOKENS.wugnot) + " GNOT" : "Check in Adena"}</dd>
              </div>
              <div>
                <dt>Signing wallet</dt>
                <dd className="break">{prepared.locked.caller}</dd>
              </div>
              <div>
                <dt>Token</dt>
                <dd className="break">{prepared.locked.outputToken}</dd>
              </div>
              {!tracking && (
                <div>
                  <dt>Quote expires</dt>
                  <dd className={seconds ? "ok" : "warning"}>
                    {seconds ? seconds + "s" : "Expired · get a new quote"}
                  </dd>
                </div>
              )}
            </dl>
            <details className="route">
              <summary>GnoSwap · {prepared.messages.map(({ value }) => value.func).join(" → ")}</summary>
              <p className="break">
                From {prepared.locked.inputToken} {prepared.quote.wrapNative && "(wrapped from native GNOT)"}
              </p>
              <p>
                Base units · {prepared.locked.amountIn} in, minimum {prepared.locked.minimumOutput} out
              </p>
              <pre className="output">{JSON.stringify(prepared.messages, null, 2)}</pre>
            </details>
          </>
        )}
        {tracking ? (
          <div className="receipt" role="status">
            {!final && <p>Submitted to Onyx. Waiting for confirmation…</p>}
            {confirmed && receipt && (
              <ConfirmedAmount id={quoteId} output={output} decimals={receipt.quote.outputDecimals} />
            )}
            {receipt && (
              <>
                <div className="swap-track" data-complete={final}>
                  <Coin symbol={receipt.quote.wrapNative ? "GNOT" : tokenName(receipt.locked.inputToken)} />
                  <i />
                  <Coin symbol={symbol} />
                </div>
                <dl className="details">
                  <div>
                    <dt>Pay amount</dt>
                    <dd>
                      {tokenAmount(receipt.locked.amountIn, receipt.locked.inputToken, receipt.quote.inputDecimals)}{" "}
                      {receipt.quote.wrapNative ? "GNOT" : tokenName(receipt.locked.inputToken)}
                    </dd>
                  </div>
                  <div>
                    <dt>Quoted output</dt>
                    <dd>
                      {tokenAmount(receipt.quote.expectedOutput, output, receipt.quote.outputDecimals)} {symbol}
                    </dd>
                  </div>
                  {confirmed && Object.values(TOKENS).some((t) => t === output) && balances?.[symbol] && (
                    <div>
                      <dt>Wallet balance</dt>
                      <dd>
                        {tokenAmount(balances[symbol]!, output, receipt.quote.outputDecimals)} {symbol}
                      </dd>
                    </div>
                  )}
                  {tracking.finished && tracking.started && (
                    <div>
                      <dt>Time to result</dt>
                      <dd>{Math.ceil((tracking.finished - tracking.started) / 1000)}s</dd>
                    </div>
                  )}
                  <div>
                    <dt>VELPORT fee</dt>
                    <dd>0%</dd>
                  </div>
                  <div>
                    <dt>Wallet</dt>
                    <dd className="break">{receipt.locked.caller}</dd>
                  </div>
                </dl>
              </>
            )}
            <a
              className="text-link break"
              href={`https://gnoscan.io/transactions/details?chainId=onyx-1&txhash=${tracking.hash}`}
              target="_blank"
              rel="noreferrer"
            >
              View on GnoScan · {tracking.hash.slice(0, 7)}…{tracking.hash.slice(-5)} <ArrowUpRight size={15} />
            </a>
            <a className="text-link" href={"/app/activity?tx="+tracking.hash} target="_blank" rel="noreferrer">Open in Activity ↗</a>
            {confirmed && <a className="text-link" href="/app/rewards" target="_blank" rel="noreferrer">View rewards ↗</a>}
          </div>
        ) : (
          <button
            className="btn full"
            disabled={busy || !quoteId || Boolean(prepared && !seconds)}
            onClick={() => void action(Boolean(prepared))}
          >
            {busy ? "Waiting for Adena…" : prepared ? "Sign in Adena" : "Connect and review"}
          </button>
        )}
        <button
          className="btn-ghost full"
          disabled={busy || tracking?.status === "broadcast"}
          onClick={() => {
            if (window.opener) window.close();
            else if (history.length > 1) history.back();
            else location.assign("/");
          }}
        >
          {widgetId ? "Return to widget" : "Back to checkout"}
        </button>
        {!quoteId && <p className="warning">Open a live quote before reviewing a purchase.</p>}
        {result && (
          <p className={tracking?.status === "confirmed" ? "ok" : "warning"} role="status">
            {result}
          </p>
        )}
      </section>
    </div>
  );
}

export default function SignPage() {
  return (
    <Suspense fallback={<p className="page">Loading review…</p>}>
      <SignBody />
    </Suspense>
  );
}
