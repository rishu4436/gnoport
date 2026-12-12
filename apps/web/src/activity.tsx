"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useData } from "./panels";
import { ConfirmedAmount, tokenAmount, tokenName } from "./purchase";
import { signInWithAdena } from "./wallet";

interface Purchase {
  quote: string;
  status: string;
  hash: string;
  input: string;
  output: string;
  amount: string;
  decimals?: number;
  outputDecimals?: number;
}
export function Activity() {
  const [rev, setRev] = useState(0);
  const [hash, setHash] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const result = useData<{ address: string; purchases: Purchase[] }>("/v1/purchases/mine?refresh=" + rev);
  const pending = result?.data?.purchases.some((i) => i.status === "submitted");
  useEffect(() => {
    setHash(new URLSearchParams(location.search).get("tx") ?? "");
  }, []);
  useEffect(() => {
    if (!pending) return;
    const id = setTimeout(() => setRev((n) => n + 1), 15000);
    return () => clearTimeout(id);
  }, [pending, rev]);
  async function signIn() {
    setBusy(true);
    try {
      await signInWithAdena();
      window.dispatchEvent(new Event("velport-session"));
      setRev((r) => r + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }
  if (result?.error)
    return (
      <div className="panel stack">
        <h2>Your Onyx purchases</h2>
        <p>{result.error}</p>
        <button className="btn" disabled={busy} onClick={signIn}>
          {busy ? "Waiting for Adena…" : "Sign in with Adena"}
        </button>
        {error && <p className="warning">{error}</p>}
      </div>
    );
  const rows = result?.data?.purchases;
  return (
    <section className="panel stack">
      <div className="card-bar">
        <h2>Swap history</h2>
        <button className="btn-ghost" onClick={() => setRev((n) => n + 1)}>
          Refresh
        </button>
      </div>
      <p className="muted break">{result?.data?.address || "Loading purchases…"}</p>
      {rows && hash && !rows.some((i) => i.hash === hash) && (
        <p className="warning">This receipt is outside the latest 50 purchases or belongs to another wallet.</p>
      )}
      {rows && !rows.length && (
        <p>
          No purchases submitted yet.{" "}
          <Link className="text-link" href="/app/swap">
            Go to swap →
          </Link>
        </p>
      )}
      {rows?.map((row) => (
        <details className="route" key={row.hash} open={row.hash === hash || undefined}>
          <summary>
            {tokenAmount(row.amount, row.input, row.decimals ?? undefined)} {tokenName(row.input)} →{" "}
            {tokenName(row.output)} · {row.status}
          </summary>
          <p className="break">{row.hash}</p>
          {row.status === "confirmed" && row.hash === hash && (
            <ConfirmedAmount id={row.quote} output={row.output} decimals={row.outputDecimals ?? undefined} />
          )}
          {row.hash !== hash && (
            <a className="text-link" href={"/app/activity?tx=" + row.hash}>
              Open receipt ↗
            </a>
          )}
          <p>
            <a
              className="text-link"
              href={"https://gnoscan.io/transactions/details?chainId=onyx-1&txhash=" + row.hash}
              target="_blank"
              rel="noreferrer"
            >
              View on GnoScan ↗
            </a>
          </p>
        </details>
      ))}
      <Link className="text-link" href="/app/rewards">
        Points and referrals →
      </Link>
    </section>
  );
}
