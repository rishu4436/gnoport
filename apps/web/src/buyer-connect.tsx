"use client";

import { useEffect, useRef, useState } from "react";
import { walletAccount } from "./wallet";

// Buyers establish a connection without signing a builder ownership challenge.
// The host never receives account details or wallet permissions.
export function BuyerConnect({ embed = false, popup = false }: { embed?: boolean; popup?: boolean }) {
  const [label, setLabel] = useState("Connect Adena");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const tab = useRef<Window | null>(null);
  useEffect(() => {
    if (!embed) return;
    function receive(event: MessageEvent) {
      if (tab.current && event.source === tab.current && event.origin === location.origin &&
        event.data?.channel === "velport.widget.v1" && event.data?.type === "connected") {
        setLabel("Adena connected");
        tab.current = null;
      }
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [embed]);
  async function connect() {
    setError("");
    if (embed) {
      tab.current = window.open("/connect/buyer", "_blank", "popup,width=500,height=610");
      if (!tab.current) setError("Allow popups or connect during checkout.");
      return;
    }
    setBusy(true);
    try {
      const address = await walletAccount(true);
      setLabel(address.slice(0, 7) + "…" + address.slice(-4));
      if (popup && window.opener) {
        window.opener.postMessage({ channel: "velport.widget.v1", type: "connected" }, location.origin);
        window.close();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try connecting in Adena again.");
    } finally { setBusy(false); }
  }
  return <div className={embed ? "embed-connect" : "wallet-connect"}>
    <button className={embed ? "text-link" : "btn-ghost nav-wallet"} disabled={busy} onClick={connect}>
      {!embed && <span aria-hidden="true" className="wallet-outline" />}{busy ? "Connecting…" : label}
    </button>
    {error && <div role="alert" className="warning">{error} <button className="text-link" onClick={() => setError("")}>Dismiss</button></div>}
  </div>;
}
