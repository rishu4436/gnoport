import {
  LayoutDashboard,
  Plus,
  Users,
  Settings2,
  Rocket,
  Coins,
  Droplet,
  Send,
  PanelsTopLeft,
  Link2,
  Megaphone,
  ChartNoAxesCombined,
  Code2,
  ArrowLeftRight,
  Orbit,
  Compass,
  Wallet,
  Activity,
  Trophy,
  CircleHelp,
} from "lucide-react";
import Link from "next/link";

const icons: Record<string, typeof LayoutDashboard> = {
  overview: LayoutDashboard,
  create: Plus,
  team: Users,
  settings: Settings2,
  launch: Rocket,
  token: Coins,
  liquidity: Droplet,
  distribution: Send,
  widgets: PanelsTopLeft,
  links: Link2,
  campaigns: Megaphone,
  analytics: ChartNoAxesCombined,
  developers: Code2,
  trade: ArrowLeftRight,
  bridge: Orbit,
  discover: Compass,
  portfolio: Wallet,
  activity: Activity,
  rewards: Trophy,
  assistant: CircleHelp,
};
function SideIcon({ name }: { name: string }) {
  const Icon = icons[name] ?? Orbit;
  return <Icon size={16} strokeWidth={1.7} />;
}

const labels: Record<string, string> = {
  create: "New project",
  token: "Token Studio",
  widgets: "Widget Studio",
  links: "Magic links",
  trade: "Swap",
  assistant: "Help",
  overview: "Overview",
};

const groups = {
  "/build": [
    { label: "Workspace", routes: ["overview", "create", "team", "settings"] },
    { label: "Launch", routes: ["launch", "token", "liquidity", "distribution"] },
    { label: "Distribution", routes: ["widgets", "links", "campaigns", "analytics", "developers"] },
  ],
  "/app": [
    { label: "Markets", routes: ["overview", "trade", "bridge", "discover"] },
    { label: "Account", routes: ["portfolio", "activity", "rewards", "assistant", "settings"] },
  ],
};

export function Side({ base, items, current }: { base: string; items: readonly string[]; current: string }) {
  return (
    <aside className="side">
      <nav aria-label={base === "/build" ? "Builder navigation" : "Market navigation"}>
        {(groups[base as keyof typeof groups] ?? [{ label: "Workspace", routes: [...items] }]).map((group) => (
          <div className="side-group" key={group.label}>
            <span>{group.label}</span>
            {group.routes
              .filter((item) => items.includes(item))
              .map((item) => (
                <Link key={item} href={`${base}/${item}`} aria-current={item === current ? "page" : undefined}>
                  <SideIcon name={item} />
                  {labels[item] ?? item.replace(/^./, (char) => char.toUpperCase())}
                </Link>
              ))}
          </div>
        ))}
      </nav>
    </aside>
  );
}
