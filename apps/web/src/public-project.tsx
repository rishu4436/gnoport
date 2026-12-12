"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "./client";
import { PurchaseForm, type WidgetView } from "./purchase";

export interface ProjectView {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  ownerAddress: string;
  website: string;
  visibility: string;
  chainId: string;
}

interface ProjectRoute { slug?: string; code?: string; buy?: boolean; widgetId?: string }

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
        const { project, link } = await api<{ project: ProjectView; link: { widgetId?: string; amount: string | null } }>(`/v1/links/${encodeURIComponent(code)}`);
        if (!project) throw new Error("Project unavailable.");
        const { widget } = link.widgetId
          ? await api<{ widget: WidgetView }>(`/v1/widgets/${encodeURIComponent(link.widgetId)}`)
          : await api<{ widget: WidgetView | null }>(`/v1/projects/${encodeURIComponent(project.slug)}`);
        if (current) setData({ project, widget, amount: link.amount });
      } else {
        const project = await api<{ project: ProjectView; widget: WidgetView | null }>(`/v1/projects/${encodeURIComponent(slug ?? "")}${widgetId ? `?widget=${encodeURIComponent(widgetId)}` : ""}`);
        if (current) setData(project);
      }
    }
    void load().catch((error: unknown) => { if (current) setMessage(error instanceof Error ? error.message : "Project unavailable."); });
    return () => { current = false; };
  }, [slug, code, widgetId]);

  if (!data) return <div className="page"><p role="status">{message || "Loading project…"}</p></div>;
  const { project, widget, amount } = data;
  const purchase = Boolean(buy || code);
  return <div className="page">
    <Link className="text-link" href="/discover">← Discover</Link>
    <div className="project-hero">
      <div>
        <span className="network-badge"><i /> {project.chainId}</span>
        <h1 className="section-title">{project.name}</h1>
        <p className="lede">{project.description || project.category}</p>
        <dl className="details">
          <div><dt>Owner</dt><dd className="break">{project.ownerAddress}</dd></div>
          {/^https?:\/\//.test(project.website) && <div><dt>Website</dt><dd><a className="text-link" href={project.website} target="_blank" rel="noreferrer">Visit site →</a></dd></div>}
        </dl>
        {!purchase && widget && <Link className="btn" href={`/buy/${project.slug}`}>Open purchase page →</Link>}
      </div>
      {purchase && (widget ? <PurchaseForm widget={widget} linkCode={code} fixedAmount={amount} /> : <section className="panel">This project has no purchase configuration yet.</section>)}
    </div>
  </div>;
}
