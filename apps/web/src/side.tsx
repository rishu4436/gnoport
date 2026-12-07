import Link from "next/link";

const labels: Record<string, string> = {
  create: "New project", token: "Token Studio", widgets: "Widget Studio", links: "Purchase links",
  assistant: "Help", overview: "Overview",
};

const groups = {
  "/build": [
    { label: "Workspace", routes: ["overview", "create", "team", "settings"] },
    { label: "Launch", routes: ["launch", "token", "liquidity", "distribution"] },
    { label: "Distribution", routes: ["widgets", "links", "campaigns", "analytics", "developers"] },
  ],
  "/app": [
    { label: "Markets", routes: ["overview", "trade", "bridge", "discover"] },
    { label: "Account", routes: ["portfolio", "activity", "assistant", "settings"] },
  ],
};

export function Side({ base, items, current }: { base: string; items: readonly string[]; current: string }) {
  return <aside className="side">
    <nav aria-label={base === "/build" ? "Builder navigation" : "Market navigation"}>
      {(groups[base as keyof typeof groups] ?? [{ label: "Workspace", routes: [...items] }]).map((group) => <div className="side-group" key={group.label}>
        <span>{group.label}</span>
        {group.routes.filter((item) => items.includes(item)).map((item) => <Link key={item} href={`${base}/${item}`} aria-current={item === current ? "page" : undefined}>
          <i aria-hidden="true" />{labels[item] ?? item.replace(/^./, (char) => char.toUpperCase())}
        </Link>)}
      </div>)}
    </nav>
  </aside>;
}
