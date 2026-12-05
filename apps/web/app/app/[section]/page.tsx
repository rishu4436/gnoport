import { notFound } from "next/navigation";
import { ActivityPanel, AssistantPanel, BridgePanel, DiscoverPanel, StaticPanel, TradePanel } from "../../../src/panels";
import { Side } from "../../../src/side";

const COPY: Record<string, { title: string; body: string }> = {
  overview: { title: "Overview", body: "Connect a wallet from Trade when you are ready to sign. Balances are loaded from the network you select, and missing prices stay blank." },
  portfolio: { title: "Portfolio", body: "Holdings without a verified price are listed as unpriced. Gain and loss are omitted until acquisition history exists." },
  settings: { title: "Settings", body: "Set the API origin in local storage under velport.api. Mainnet execution remains gated." },
};

export default async function PersonalPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const known = ["overview", "trade", "bridge", "portfolio", "discover", "activity", "assistant", "settings"];
  if (!known.includes(section)) notFound();
  return (
    <div className="page workspace">
      <Side base="/app" items={known} current={section} />
      <div>
        {section === "trade" ? <TradePanel /> : null}
        {section === "bridge" ? <BridgePanel /> : null}
        {section === "assistant" ? <AssistantPanel /> : null}
        {section === "discover" ? <DiscoverPanel /> : null}
        {section === "activity" ? <ActivityPanel /> : null}
        {COPY[section] ? <StaticPanel title={COPY[section].title} body={COPY[section].body} /> : null}
      </div>
    </div>
  );
}
