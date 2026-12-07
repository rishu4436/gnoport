import Link from "next/link";
import { TradeForm } from "../src/purchase";

const paths = [
  { label: "Discover", title: "Find projects", description: "Browse projects and check which packages are live on Onyx.", href: "/discover", mark: "◈" },
  { label: "Launch", title: "Build on Gno.land", description: "Generate a GRC20 package and prepare a GnoSwap pool from your wallet.", href: "/build/launch", mark: "→" },
  { label: "Distribute", title: "Sell from your site", description: "Give buyers a hosted purchase page, a shareable link, or an embedded widget.", href: "/build/widgets", mark: "⟐" },
];

export default function HomePage() {
  return <>
    <section className="landing">
      <div className="page landing-inner">
        <div className="hero-copy">
          <span className="eyebrow hero-eyebrow"><i /> Distribution infrastructure for Gno.land</span>
          <h1>Bring your token<br /> <em>to market.</em></h1>
          <p>Launch a project, access GnoSwap liquidity, and give buyers a way to swap from anywhere you share a link.</p>
          <div className="actions">
            <Link className="btn hero-btn" href="/build/overview">Open Builder <span aria-hidden="true">→</span></Link>
            <Link className="btn-ghost hero-btn" href="/discover">Explore projects <span aria-hidden="true">→</span></Link>
          </div>
        </div>
        <div className="hero-product">
          <div aria-hidden="true" className="orbital-grid" />
          <TradeForm />
        </div>
      </div>
    </section>
    <section className="page home-features">
      <div className="feature-heading"><h2>Explore VELPORT</h2><Link className="text-link" href="/docs">Read the docs →</Link></div>
      <div className="grid-3">
        {paths.map((path) => <Link href={path.href} className="panel feature-card" key={path.href}>
          <div className="feature-top"><span className="feature-icon" aria-hidden="true">{path.mark}</span><span>{path.label}</span></div>
          <h3>{path.title}</h3><p>{path.description}</p>
          <span className="feature-arrow" aria-hidden="true">→</span>
        </Link>)}
      </div>
    </section>
  </>;
}
