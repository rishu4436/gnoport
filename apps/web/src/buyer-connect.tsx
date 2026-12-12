"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api } from "./client";
import { walletAccount } from "./wallet";

// Buyers establish a connection without signing a builder ownership challenge.
// The host never receives account details or wallet permissions.
export function useBalances(address: string) {
  const [data, setData] = useState<{ address: string; balances: Record<string, string | null> }>();
  useEffect(() => {
    if (!address) return;
    let active = true;
    const refresh = () => {
      void api<{ assets: { symbol: string; balance: string | null }[] }>("/v1/portfolio/" + encodeURIComponent(address))
        .then(({ assets }) => {
          if (active) setData({ address, balances: Object.fromEntries(assets.map((a) => [a.symbol, a.balance])) });
        })
        .catch(() => {
          if (active) setData({ address, balances: {} });
        });
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [address]);
  return data?.address === address ? data.balances : undefined;
}

// Only keep the address for the current VELPORT document. SDK events never contain it.
let currentBuyer = "";
function rememberBuyer(address: string) {
  currentBuyer = address;
  window.dispatchEvent(new Event("velport-buyer"));
}
function subscribe(listener: () => void) {
  window.addEventListener("velport-buyer", listener);
  return () => window.removeEventListener("velport-buyer", listener);
}
function useAccount() {
  return useSyncExternalStore(
    subscribe,
    () => currentBuyer,
    () => "",
  );
}
export function useBuyer() {
  const address = useAccount();
  return { address, balances: useBalances(address) };
}

export function BuyerConnect({ embed = false, popup = false }: { embed?: boolean; popup?: boolean }) {
  const address = useAccount();
  const label = address ? (embed ? "Adena connected" : address.slice(0, 7) + "…" + address.slice(-4)) : "Connect Adena";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const tab = useRef<Window | null>(null);
  useEffect(() => {
    if (!embed) return;
    function receive(event: MessageEvent) {
      if (
        tab.current &&
        event.source === tab.current &&
        event.origin === location.origin &&
        event.data?.channel === "velport.widget.v1" &&
        event.data?.type === "connected"
      ) {
        rememberBuyer(event.data.address);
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
      rememberBuyer(address);
      if (popup && window.opener) {
        window.opener.postMessage({ channel: "velport.widget.v1", type: "connected", address }, location.origin);
        window.close();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try connecting in Adena again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={embed ? "embed-connect" : "wallet-connect"}>
      <button className={embed ? "text-link" : "btn-ghost nav-wallet"} disabled={busy} onClick={connect}>
        {!embed && <span aria-hidden="true" className="wallet-outline" />}
        {busy ? "Connecting…" : label}
      </button>
      {error && (
        <div role="alert" className="warning">
          {error}{" "}
          <button className="text-link" onClick={() => setError("")}>
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
