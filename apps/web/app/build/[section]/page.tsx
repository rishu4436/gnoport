import { notFound } from "next/navigation";
import { LinkPanel, ProjectPanel, StaticPanel, TokenPanel, WidgetPanel } from "../../../src/panels";
import { Side } from "../../../src/side";

const COPY: Record<string, { title: string; body: string }> = {
  overview: { title: "Builder overview", body: "One wallet can trade and build. Project roles are enforced by the API." },
  launch: { title: "Launch Studio", body: "GnoSwap CreateProject is callable by the launchpad administrator or governance. VELPORT prepares the configuration and does not claim it can bypass that approval." },
  liquidity: { title: "Liquidity", body: "Pool creation and position minting use the verified GnoSwap function arguments. A token is tradable only after DrySwap returns an output." },
  campaigns: { title: "Campaigns", body: "Campaign records store a configuration commitment. Impressions are not written on-chain." },
  analytics: { title: "Analytics", body: "Confirmed hashes can be attributed. Unique addresses are not reported as unique people." },
  developers: { title: "Developers", body: "API keys are shown once. Webhook URLs must be public HTTPS. Private and link-local destinations are rejected." },
  team: { title: "Team", body: "Roles are owner, admin, editor, analytics viewer, and developer. An address in the browser is not proof of ownership." },
  settings: { title: "Builder settings", body: "Execution fees are zero. Subscription billing is not connected." },
};

export default async function BuilderPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const known = ["overview", "create", "token", "launch", "liquidity", "widgets", "links", "campaigns", "analytics", "developers", "team", "settings"];
  if (!known.includes(section)) notFound();
  return (
    <div className="page workspace">
      <Side base="/build" items={known} current={section} />
      <div>
        {section === "create" ? <ProjectPanel /> : null}
        {section === "token" ? <TokenPanel /> : null}
        {section === "widgets" ? <WidgetPanel /> : null}
        {section === "links" ? <LinkPanel /> : null}
        {COPY[section] ? <StaticPanel title={COPY[section].title} body={COPY[section].body} /> : null}
      </div>
    </div>
  );
}
