"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { LockedPurchase } from "../../../src/purchase";

function WidgetBody() {
  const params = useSearchParams();
  const widget = params.get("widget") || "";
  return (
    <div className="page embed-page">
      {widget && widget !== "preview" ? <LockedPurchase key={widget} widgetId={widget} projectId={params.get("project") ?? undefined} /> : <p className="lede">Add a widget id to load a saved purchase.</p>}
    </div>
  );
}

export default function WidgetPage() {
  return <Suspense fallback={<p className="page embed-page">Loading widget…</p>}><WidgetBody /></Suspense>;
}
