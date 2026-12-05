"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { TradePanel } from "../../../src/panels";

function WidgetBody() {
  const params = useSearchParams();
  const widget = params.get("widget") || "preview";
  return (
    <div className="page">
      <p className="kicker">Widget {widget}</p>
      <TradePanel />
      <p className="lede" style={{ fontSize: 14 }}>Signing opens on this origin. The embedding site does not receive your keys.</p>
    </div>
  );
}

export default function WidgetPage() {
  return <Suspense fallback={<p className="page">Loading widget…</p>}><WidgetBody /></Suspense>;
}
