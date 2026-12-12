import { BuilderPanel } from "../../../src/builder";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AssistantPanel, BridgePanel, DiscoverPanel, PortfolioPanel, TradePanel } from "../../../src/panels";
import { Rewards } from "../../../src/rewards";
import { Activity } from "../../../src/activity";
import { Side } from "../../../src/side";

const titles: Record<string, string> = { overview: "Overview", trade: "Trade", bridge: "Bridge", portfolio: "Portfolio", discover: "Discover", activity: "Activity", rewards: "Rewards", assistant: "Help", settings: "Settings" };

export default async function PersonalPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!titles[section]) notFound();
  if (section === "rewards") return <Rewards />;
  if (section === "trade") return <TradePanel />;
  return <div className="page workspace">
    <Side base="/app" items={Object.keys(titles)} current={section} />
    <div className="workspace-main">
      <div className="workspace-heading"><span className="eyebrow">Market workspace</span><h1>{titles[section]}</h1></div>
      {section === "bridge" && <BridgePanel />}
      {section === "discover" && <DiscoverPanel />}
      {section === "portfolio" && <PortfolioPanel />}
      {section === "assistant" && <AssistantPanel />}
      {section === "activity" && <Activity />}
      {section === "settings" && <BuilderPanel section="settings" />}
      {section === "overview" && <div className="grid-3">
        <Link className="panel project-card" href="/app/trade"><h2>Trade</h2><p>Quote a swap on Onyx.</p><span>Open trade →</span></Link>
        <Link className="panel project-card" href="/app/portfolio"><h2>Portfolio</h2><p>Check balances by wallet.</p><span>View balances →</span></Link>
        <Link className="panel project-card" href="/discover"><h2>Discover</h2><p>Find projects and deployments.</p><span>Browse projects →</span></Link>
      </div>}
    </div>
  </div>;
}
