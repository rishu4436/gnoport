"use client";
import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, RefreshCw } from "lucide-react";
import { useData } from "./panels";
import { post } from "./client";
import { CopyValue, snippet, useOrigin } from "./widget-kit";
import { tokenAmount, tokenName, type WidgetView } from "./purchase";

type Report = ReturnType<typeof import("../../api/src/campaigns").campaigns>[number];
export type Analytics = { events: number; confirmedAttributed: number; campaigns: Report[] };

export function PublishKit({
  widget,
  hosted,
  mode,
}: {
  widget: WidgetView;
  hosted: string;
  mode: "link" | "inline" | "floating";
}) {
  const site = useOrigin();
  const [tag, setTag] = useState("");
  const [url, setUrl] = useState("");
  const [result, setResult] = useState("");
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const stats = useData<Analytics>(
    checking ? "/v1/analytics/projects/" + widget.projectId + "?check=" + revision : null,
  );

  async function generate() {
    setBusy(true);
    setResult("");
    try {
      const link = await post<{ path: string }>("/v1/links", {
        projectId: widget.projectId,
        widgetId: widget.id,
        referral: tag.trim(),
      });
      setUrl(site + link.path);
    } catch (e) {
      setResult(e instanceof Error ? e.message : "Unable to create link.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="publish-kit">
      <p className="muted break">
        {widget.name} · {widget.id}
      </p>
      {mode !== "link" && <CopyValue value={site + hosted} label="Copy buy link" />}
      {mode === "link" && widget.origins.length > 0 && (
        <CopyValue value={snippet(site, "floating", widget.id)} label="Copy button code" />
      )}
      <label>
        Track a placement
        <input
          maxLength={100}
          value={tag}
          onChange={(e) => {
            setTag(e.target.value);
            setUrl("");
          }}
          placeholder="e.g. Community launch"
        />
      </label>
      <button
        type="button"
        disabled={busy || !tag.trim() || widget.paused}
        onClick={generate}
        className="btn-ghost"
      >
        {busy ? "Creating…" : "Create tracked link"}
      </button>
      {url && <CopyValue value={url} label="Copy tracked link" />}
      {result && (
        <p className="warning" role="alert">
          {result}
        </p>
      )}
      {widget.origins.length > 0 && (
        <>
          <p>Install the snippet and open your site. Check for a load from an allowed website below.</p>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              setChecking(true);
              setRevision((v) => v + 1);
            }}
          >
            <RefreshCw size={15} /> Check installation
          </button>
          {checking && (
            <div aria-live="polite">
              {stats?.data ? (
                widget.origins.map((origin) => {
                  const row = stats.data?.campaigns.find(
                    (x) => x.widget === widget.id && x.placement === "embed:" + origin,
                  );
                  return (
                    <p className="break" key={origin}>
                      {origin}
                      <br />
                      {row?.lastLoad ? (
                        <span className="ok">
                          <CheckCircle2 size={14} /> Load reported · {new Date(row.lastLoad).toLocaleString()}
                        </span>
                      ) : (
                        "No load reported yet"
                      )}
                    </p>
                  );
                })
              ) : (
                <small>{stats?.error || "Checking…"}</small>
              )}
            </div>
          )}
        </>
      )}
      <Link href={"/build/analytics?project=" + encodeURIComponent(widget.projectId)} className="text-link">
        View campaign results →
      </Link>
    </div>
  );
}

export function CampaignReport({
  rows,
  widgets,
  links,
  refresh,
}: {
  rows: Report[];
  widgets: WidgetView[];
  links: { code: string; referral: string }[];
  refresh: () => void;
}) {
  const [filter, setFilter] = useState("");
  const selected = rows.filter((row) => !filter || row.widget === filter);
  return (
    <section className="panel stack">
      <div className="card-bar">
        <h2>Campaign results</h2>
        <button className="btn-ghost" onClick={refresh}>
          <RefreshCw size={15} />
          Refresh
        </button>
      </div>
      <label>
        Campaign
        <select value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="">All widgets</option>
          {widgets.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} · {w.id.slice(-6)}
            </option>
          ))}
        </select>
      </label>
      <p className="muted">
        Each checkout counts once per stage, even after a quote refresh. Review starts when a wallet prepares the
        swap. Loads are browser reports. Only matched transactions count toward purchases and volume.
      </p>
      {selected.length ? (
        selected.map((row) => {
          const code = row.placement.startsWith("link:") && row.placement.slice(5);
          const label = code
            ? (links.find((l) => l.code === code)?.referral || "Magic link") + " · " + code
            : row.placement === "hosted"
              ? "Hosted checkout"
              : "Embed · " + row.placement.slice(6);
          return (
            <article className="campaign-result" key={row.widget + ":" + row.placement}>
              <div className="card-bar">
                <strong className="break">
                  {widgets.find((w) => w.id === row.widget)?.name ?? row.widget} · {label}
                </strong>
                <span className="subtle-badge">
                  {row.opened ? Math.round((100 * row.confirmed) / row.opened) : 0}% converted
                </span>
              </div>
              <ol>
                {(["opened", "quoted", "reviewed", "submitted", "confirmed"] as const).map((key) => (
                  <li key={key}>
                    <span>{key}</span>
                    <b>{row[key]}</b>
                    <div style={{ width: (row.opened ? (row[key] / row.opened) * 100 : 0) + "%" }} />
                  </li>
                ))}
              </ol>
              <p>
                {row.purchases} purchases · {row.buyers} unique wallets
              </p>
              {row.volumes.map((v) => (
                <p key={v.token} className="break">
                  Input volume · {tokenAmount(v.amount, v.token, v.decimals ?? undefined)} {tokenName(v.token)}{" "}
                  <small>{v.token}</small>
                </p>
              ))}
            </article>
          );
        })
      ) : (
        <p className="muted">Open a published link or load a widget to see results here.</p>
      )}
    </section>
  );
}
