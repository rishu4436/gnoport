"use client";

import { formatBaseUnits, parseDecimalToBaseUnits } from "@velport/validation";
import { ArrowRight, ArrowUpRight, ChevronDown, Orbit, Layers3 } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "./client";
import { Coin } from "./branding";

type Parameters = {
  asset: string;
  decimals: number;
  fee: string;
  minimum: string;
  maximum: string;
};

export function BridgePanel({ tabs }: { tabs?: React.ReactNode }) {
  const [asset, setAsset] = useState("GNOT");
  const [amount, setAmount] = useState("20");
  const [limits, setLimits] = useState<Parameters>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const next = await api<Parameters>("/v1/bridge/parameters/" + asset);
        if (active && next.asset === asset) {
          setLimits(next);
          setError("");
        }
      } catch {
        if (active) {
          setLimits(undefined);
          setError("Mainnet fees unavailable. Check the official bridge for current limits.");
        }
      }
    }
    void refresh();
    const timer = setInterval(refresh, 30000);
    return () => { active = false; clearInterval(timer); };
  }, [asset]);

  let warning = error;
  let total = "—";
  const params = limits?.asset === asset ? limits : undefined;
  const format = (value: string) => formatBaseUnits(value, params!.decimals) + " " + asset;
  if (params) {
    try {
      const units = BigInt(parseDecimalToBaseUnits(amount, params.decimals));
      if (units < BigInt(params.minimum) || units > BigInt(params.maximum)) {
        warning = "Enter an amount within the transfer limits.";
      } else {
        total = format(String(units + BigInt(params.fee)));
      }
    } catch {
      warning = "Enter a valid amount with up to six decimal places.";
    }
  }
  return (
    <section className="swap-card bridge-preview">
      <div className="swap-head">
        {tabs ?? <h2>Bridge estimate</h2>}
        <span className="subtle-badge">Read-only</span>
      </div>
      <div className="bridge-path">
        <span><Orbit size={18} /> Gno.land mainnet</span>
        <ArrowRight size={15} />
        <span><Layers3 size={18} /> Solana</span>
      </div>
      <div className="amount-field">
        <div className="amount-label">Transfer amount</div>
        <div className="amount-row">
          <input aria-label="Bridge amount" inputMode="decimal" maxLength={28} value={amount} onChange={e => setAmount(e.target.value)} />
          <span className="asset">
            <Coin symbol={asset} /><strong>{asset}</strong><ChevronDown size={15} />
            <select aria-label="Bridge asset" value={asset} onChange={e => {
              setLimits(undefined);
              setError("");
              setAsset(e.target.value);
              setAmount(e.target.value === "GNOT" ? "20" : "500");
            }}>
              <option>GNOT</option><option>BUBBLE</option>
            </select>
          </span>
        </div>
      </div>
      <dl className="details" aria-live="polite">
        <div><dt>Bridge fee</dt><dd>{params ? format(params.fee) : error ? "Unavailable" : "Checking…"}</dd></div>
        <div><dt>Transfer limits</dt><dd>{params ? formatBaseUnits(params.minimum, params.decimals) + " – " + format(params.maximum) : "—"}</dd></div>
        <div><dt>Total before gas</dt><dd>{total}</dd></div>
      </dl>
      {warning && <p role="status" className="warning">{warning}</p>}
      <a className="btn full" target="_blank" rel="noreferrer" href="https://bridge.gno.world">Open official bridge <ArrowUpRight size={17} /></a>
      <p className="bridge-disclosure">Mainnet estimate only. Transfers happen on the official bridge and are separate from Onyx swaps.</p>
    </section>
  );
}
