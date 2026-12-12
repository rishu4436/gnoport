"use client";

import Link from "next/link";
import { useState } from "react";
import { Mark } from "../../src/mark";
import { signInWithAdena } from "../../src/wallet";

export default function ConnectPage() {
  const [wallet, setWallet] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function connect() {
    setBusy(true);
    setStatus("");
    try {
      const session = await signInWithAdena();
      const query = new URLSearchParams(location.search);
      const next = query.get("next");
      if (next === "/build/widgets" || next === "/build/links" || next === "/app/rewards" || next === "/app/activity") {
        const key = next === "/app/rewards" ? "ref" : next === "/app/activity" ? "tx" : "";
        const value = query.get(key);
        location.assign(next + (key && value ? "?" + key + "=" + encodeURIComponent(value) : ""));
        return;
      }
      setWallet(session.address);
      window.dispatchEvent(new Event("velport-session"));
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Connection failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page narrow-page">
      <section className="panel centered-card">
        <Mark size={52} />
        <h1>{wallet ? "Wallet connected" : "Connect your wallet"}</h1>
        <p className="lede">{wallet || "Sign in with Adena on Onyx. The wallet requests an ownership signature without moving funds."}</p>
        {wallet
          ? <Link className="btn" href="/build/overview">Open workspace <span aria-hidden="true">→</span></Link>
          : <button className="btn" disabled={busy} onClick={() => void connect()}>{busy ? "Waiting for Adena…" : "Sign in with Adena"}</button>}
        {status && <p className="warning" role="status">{status}</p>}
      </section>
    </div>
  );
}
