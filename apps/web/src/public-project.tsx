"use client";

import { Check, Copy } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "./client";
import { Coin, brandStyle } from "./branding";
import { Steps, PurchaseForm, type WidgetView } from "./purchase";

export interface ProjectView {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  ownerAddress: string;
  website: string;
  checkout?: { id: string; token: string } | null;
  visibility: string;
  chainId: string;
}

interface ProjectRoute {
  slug?: string;
  code?: string;
  buy?: boolean;
  widgetId?: string;
}

export function ShareCheckout({ path }: { path?: string }) {
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState("");
  async function copy() {
    const url = path ? new URL(path, location.origin).href : location.href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setManual(url);
    }
  }
  return (
    <div className="share-control">
      <button
        className="icon-button"
        type="button"
        onClick={copy}
        aria-label={copied ? "Copied" : "Copy purchase link"}
        title="Copy purchase link"
      >
        {copied ? <Check className="ok" size={17} /> : <Copy size={16} />}
      </button>
      {manual && (
        <input
          readOnly
          aria-label="Purchase link"
          value={manual}
          onFocus={(e) => e.target.select()}
          onBlur={() => setManual("")}
        />
      )}
    </div>
  );
}

export function PublicProject(props: ProjectRoute) {
  return <ProjectBody key={JSON.stringify([props.slug, props.code, props.widgetId])} {...props} />;
}

function ProjectBody({ slug, code, buy, widgetId }: ProjectRoute) {
  const [data, setData] = useState<{ project: ProjectView; widget: WidgetView | null; amount?: string | null }>();
  const [message, setMessage] = useState("");

  useEffect(() => {
    let current = true;
    async function load() {
      if (code) {
        const { project, link } = await api<{
          project: ProjectView;
          link: { widgetId?: string; amount: string | null };
        }>(`/v1/links/${encodeURIComponent(code)}`);
        if (!project) throw new Error("Project unavailable.");
        const { widget } = link.widgetId
          ? await api<{ widget: WidgetView }>(`/v1/widgets/${encodeURIComponent(link.widgetId)}`)
          : await api<{ widget: WidgetView | null }>(`/v1/projects/${encodeURIComponent(project.slug)}`);
        if (current) setData({ project, widget, amount: link.amount });
      } else {
        const project = await api<{ project: ProjectView; widget: WidgetView | null }>(
          `/v1/projects/${encodeURIComponent(slug ?? "")}${widgetId ? `?widget=${encodeURIComponent(widgetId)}` : ""}`,
        );
        if (current) setData(project);
      }
    }
    void load().catch((error: unknown) => {
      if (current) setMessage(error instanceof Error ? error.message : "Project unavailable.");
    });
    return () => {
      current = false;
    };
  }, [slug, code, widgetId]);

  if (!data)
    return (
      <div className="page">
        <p role="status">{message || "Loading project…"}</p>
      </div>
    );
  const { project, widget, amount } = data;
  const purchase = Boolean(buy || code);
  if (purchase && widget)
    return (
      <div className="page exchange" style={brandStyle(widget)}>
        <div className="exchange-nav">
          <Link className="text-link" href="/discover">
            ← Discover
          </Link>
          <div className="spread">
            <ShareCheckout />
            <span className="network-badge">
              <i /> Onyx testnet
            </span>
          </div>
        </div>
        <div className="trade-shell">
          <aside className="market-panel">
            <div className="market-art">{widget.banner && <img alt="" src={widget.banner} />}</div>
            <Coin size={54} symbol={widget.outputToken.split(".").at(-1)!} src={widget.logo} />
            <h1>{project.name}</h1>
            <p className="muted">{project.description || project.category}</p>
            {/^https?:\/\//.test(project.website) && (
              <a className="text-link" target="_blank" rel="noreferrer" href={project.website}>
                Visit site →
              </a>
            )}
            <details className="route">
              <summary>Token &amp; owner</summary>
              <p className="break">{widget.outputToken}</p>
              <p className="break">{project.ownerAddress}</p>
            </details>
          </aside>
          <div className="trade-main">
            <Steps step={0} />
            <PurchaseForm widget={widget} linkCode={code} fixedAmount={amount} wide />
          </div>
        </div>
      </div>
    );
  return (
    <div className="page">
      <Link className="text-link" href="/discover">
        ← Discover
      </Link>
      <div className="project-hero">
        <div>
          <span className="network-badge">
            <i /> {project.chainId}
          </span>
          <h1 className="section-title">{project.name}</h1>
          <p className="lede">{project.description || project.category}</p>
          <dl className="details">
            <div>
              <dt>Owner</dt>
              <dd className="break">{project.ownerAddress}</dd>
            </div>
            {/^https?:\/\//.test(project.website) && (
              <div>
                <dt>Website</dt>
                <dd>
                  <a className="text-link" href={project.website} target="_blank" rel="noreferrer">
                    Visit site →
                  </a>
                </dd>
              </div>
            )}
          </dl>
          {!purchase && widget && (
            <Link className="btn" href={`/buy/${project.slug}`}>
              Open purchase page →
            </Link>
          )}
        </div>
        {purchase && <section className="panel">This project has no purchase configuration yet.</section>}
      </div>
    </div>
  );
}
