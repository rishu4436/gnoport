import { notFound } from "next/navigation";
import { BuilderPanel } from "../../../src/builder";
import { Side } from "../../../src/side";

const titles: Record<string, string> = {
  overview: "Project workspace", create: "New project", token: "Token Studio", launch: "Launch Studio",
  liquidity: "Liquidity", widgets: "Widget Studio", links: "Purchase links", campaigns: "Campaigns",
  distribution: "Distribution", analytics: "Analytics", developers: "Developers", team: "Team", settings: "Settings",
};

export default async function BuilderPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!titles[section]) notFound();
  return <div className="page workspace">
    <Side base="/build" items={Object.keys(titles)} current={section} />
    <div className="workspace-main">
      <div className="workspace-heading"><span className="eyebrow">Builder workspace</span><h1>{titles[section]}</h1></div>
      <BuilderPanel section={section} />
    </div>
  </div>;
}
