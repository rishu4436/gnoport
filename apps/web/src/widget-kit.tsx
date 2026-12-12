"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { post } from "./client";
import { message, useData } from "./panels";
import { PurchaseForm, TOKENS, tokenName, type WidgetView } from "./purchase";

function useOrigin() {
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

type Mode = "inline" | "floating" | "link";
function ModePicker({ mode, change }: { mode: Mode; change: (mode: Mode) => void }) {
  return <div className="mode-picker" role="group" aria-label="Placement">
    {(["inline", "floating", "link"] as const).map((value,i) =>
      <button type="button" key={value} aria-pressed={mode === value} onClick={() => change(value)}>
        {["Inline", "Floating button", "Buy link"][i]}
      </button>)}
  </div>;
}

function snippet(origin: string, mode: Mode, id: string) {
  return '<script defer src="' + origin + '/sdk/v1/velport.js"\n  data-widget-id="' + id + '"\n  data-mode="' + mode + '"></script>';
}

export function SavedWidget({ widget, slug, refresh }: { widget: WidgetView; slug: string; refresh: () => void }) {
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

export function Demo({ studio = false, links = false }: { studio?: boolean; links?: boolean }) {
  const result = useData<{ widget: WidgetView | null }>("/v1/projects/vpts-onyx");
  const widget = result?.data?.widget;
  const [mode, setMode] = useState<Mode>(links ? "link" : "inline");
  const [open, setOpen] = useState(false);
  const site = useOrigin();
  const target = useRef<HTMLDivElement>(null);
  const id = widget?.outputToken === TOKENS.VPTS && widget.wrapNative ? widget.id : undefined;
  const canEmbed = Boolean(site && id && widget?.origins.includes(site));
  useEffect(() => {
    if (!studio || !id || !canEmbed || mode === "link") return;
    const mount = target.current;
    if (!mount) return;
    if (!document.querySelector("script[data-preview-sdk]")) {
      const script = document.createElement("script");
      script.src = "/sdk/v1/velport.js";
      script.dataset.previewSdk = "true";
      document.head.append(script);
    }
    const element = document.createElement("velport-widget");
    element.setAttribute("widget-id", id);
    mount.replaceChildren(element);
    return () => element.remove();
  }, [id, studio, canEmbed, mode]);
  const hosted = "/buy/vpts-onyx";
  const preview = widget && id ? <PurchaseForm widget={widget} hosted={hosted} /> :
    <div className="panel muted" role="status">{result ? "The Onyx example is unavailable." : "Loading the VPTS checkout…"}</div>;
  if (!studio) return preview;
  return <div className="studio">
    <section className="panel form-panel">
      <span className="eyebrow">Try a sample project</span>
      <h2>Bring checkout to your site</h2>
      <p className="muted">Preview a VPTS purchase on Onyx. Choose a placement, then connect Adena to configure your own token, pool and websites.</p>
      <ModePicker mode={mode} change={(next) => { setMode(next); setOpen(false); }} />
      {mode === "link" ? <CopyValue value={site + hosted} label="Copy sample link" /> :
        <><pre className="output">{snippet(site, mode, "YOUR_WIDGET_ID")}</pre>
          <p className="muted">Widget Studio supplies your ID after you save a widget. Each embed is restricted to the websites you approve.</p></>}
      <Link className="btn" href={"/connect?next=/build/" + (links ? "links" : "widgets")}>Set up with Adena →</Link>
      <Link className="text-link" href="/docs">Integration guide →</Link>
    </section>
    <div className="preview-stage">
      <div className="preview-caption"><span>Preview</span><span>VPTS · Onyx testnet</span></div>
      {mode === "link" ? <Link className="btn" href={hosted}>Buy VPTS ↗</Link> :
        <><div className="preview-slot" hidden={mode === "floating" && !open} ref={target}>{!canEmbed && preview}</div>
          {mode === "floating" && <button className="btn sample-float" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Close ×" : "Buy token ↗"}</button>}</>}
    </div>
  </div>;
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
