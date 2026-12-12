"use client";

import { PanelsTopLeft, MousePointer2, Link2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { post } from "./client";
import { message, useData } from "./panels";
import { tokenName, type WidgetView } from "./purchase";

export function useOrigin() {
  const [site, setSite] = useState("");
  useEffect(() => setSite(window.location.origin), []);
  return site;
}

export function CopyValue({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState("");
  return <div className="copy-box">
    <pre className="output">{value}</pre>
    <button className="btn-ghost" type="button" onClick={async () => {
      try { await navigator.clipboard.writeText(value); setCopied(value); }
      catch { setCopied("manual"); }
    }}>{copied === "manual" ? "Select text to copy" : copied === value ? "Copied ✓" : label}</button>
  </div>;
}

export type Mode = "inline" | "floating" | "link";
export function ModePicker({ mode, change }: { mode: Mode; change: (mode: Mode) => void }) {
  return <div className="mode-picker" role="group" aria-label="Placement">
    {(["inline", "floating", "link"] as const).map((value,i) =>
      <button type="button" key={value} aria-pressed={mode === value} onClick={() => change(value)}>
        {i === 0 ? <PanelsTopLeft/> : i === 1 ? <MousePointer2/> : <Link2/>}{["Inline", "Floating button", "Magic link"][i]}
      </button>)}
  </div>;
}

export function snippet(origin: string, mode: Mode, id: string) {
  return '<script defer src="' + origin + '/sdk/v1/velport.js"\n  data-widget-id="' + id + '"\n  data-mode="' + mode + '"></script>';
}

export function SavedWidget({ widget, slug, refresh, edit }: { widget: WidgetView; slug: string; refresh: () => void; edit: () => void }) {
  const [mode, setMode] = useState<Mode>(widget.origins.length ? "inline" : "link");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const hosted = "/buy/" + slug + "?widget=" + encodeURIComponent(widget.id);
  const site = useOrigin();
  async function update(settings: { origins?: string[]; paused?: boolean }) {
    setBusy(true);
    setError("");
    try {
      await post("/v1/widgets/" + encodeURIComponent(widget.id) + "/settings", settings);
      refresh();
    } catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  }
  return <section className="panel form-panel">
    <div className="card-bar">
      <div><span className="eyebrow">{widget.wrapNative ? "GNOT" : tokenName(widget.inputToken)} → {tokenName(widget.outputToken)}</span><h2 className="break">{widget.name}</h2></div>
      <span className="subtle-badge">{widget.paused ? "Paused" : widget.origins.length ? "Embed enabled" : "Hosted only"}</span>
    </div>
    <p className="muted break">{widget.outputToken} · {widget.fee / 10000}% pool · {widget.slippageBps / 100}% slippage</p>
    <ModePicker mode={mode} change={setMode} />
    {mode !== "link" && !widget.origins.length && <p className="warning">Add your website below to enable this embed.</p>}
    {site && <CopyValue value={mode === "link" ? site + hosted : snippet(site, mode, widget.id)} label={mode === "link" ? "Copy buy link" : "Copy embed code"} />}
    <div className="card-bar"><Link className="text-link" href={hosted}>Open hosted checkout ↗</Link>
      <button className="btn-ghost" onClick={edit}>Edit design</button>
      <button className="btn-ghost" disabled={busy} onClick={() => void update({ paused: !widget.paused })}>{widget.paused ? "Resume purchases" : "Pause purchases"}</button>
    </div>
    <details className="route"><summary>Allowed websites · {widget.origins.length}</summary>
      <form onSubmit={(event) => {
        event.preventDefault();
        const value = String(new FormData(event.currentTarget).get("origins") ?? "");
        void update({ origins: value.split(/\s+/).filter(Boolean) });
      }}>
        <label>One HTTPS origin per line<textarea name="origins" rows={3} defaultValue={widget.origins.join("\n")} placeholder="https://your-project.com" /></label>
        <p className="muted">Leave blank for hosted links only. Changes invalidate open quotes.</p>
        <button className="btn" disabled={busy}>Update websites</button>
      </form>
    </details>
    {error && <p role="alert" className="warning">{error}</p>}
  </section>;
}

export function SavedLinks({ project, refresh }: { project: string; refresh: number }) {
  const site = useOrigin();
  const result = useData<{ links: { code: string; referral: string; visits: number }[] }>("/v1/projects/" + project + "/links?view=" + refresh);
  if (result?.error) return <p role="alert" className="warning">{result.error}</p>;
  return result?.data?.links.map((link) => <div className="stack" key={link.code}>
    <h3>{link.referral || "Purchase link"} · {link.visits} visits</h3>
    <CopyValue value={site + "/l/" + link.code} label="Copy purchase link" />
  </div>);
}
