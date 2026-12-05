"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { LockedPurchase } from "../../../src/purchase";

function WidgetBody() {
  const params = useSearchParams();
  const widget = params.get("widget") || "";
  return (
    <div className="page">
      <p className="kicker">Widget</p>
      {widget && widget !== "preview" ? <LockedPurchase widgetId={widget} /> : <p className="lede">Add a widget id to load a saved purchase.</p>}
      <p className="lede" style={{ fontSize: 14 }}>Signing opens in a VELPORT window. The embedding site does not receive keys and cannot replace the saved token or the recipient.</p>
    </div>
  );
}

export default function WidgetPage() {
  return <Suspense fallback={<p className="page">Loading widget…</p>}><WidgetBody /></Suspense>;
}
