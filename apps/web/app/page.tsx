import Link from "next/link";
import { listNetworks } from "@velport/config";

export default function HomePage() {
  const networks = listNetworks();
  return (
    <div className="page">
      <section className="hero">
        <div>
          <p className="kicker">The gateway to the Gno.land economy</p>
          <h1 className="display" style={{ fontSize: "64px", lineHeight: 0.95, margin: "10px 0" }}>Launch. Connect. Grow.</h1>
          <p className="lede">VELPORT is distribution infrastructure. GnoSwap provides liquidity. Projects get a token studio, a purchase widget, and links that still require a wallet signature.</p>
          <div className="actions">
            <Link className="btn" href="/build/token">Open Token Studio</Link>
            <Link className="btn" href="/deploy">Deploy on Onyx</Link>
            <Link className="btn" href="/connect">Connect Adena</Link>
            <Link className="btn-ghost" href="/app/trade">Request a live quote</Link>
          </div>
        </div>
        <svg className="flow" viewBox="0 0 420 260" role="img" aria-label="Capital moving from a project site through VELPORT into a pool">
          <rect x="12" y="28" width="110" height="64" fill="#151E2D" stroke="#243246" />
          <text x="28" y="66" fill="#F4F7FA" fontSize="14">Project site</text>
          <rect x="155" y="96" width="110" height="64" fill="#151E2D" stroke="#39E8B4" />
          <text x="176" y="134" fill="#39E8B4" fontSize="14">VELPORT</text>
          <rect x="298" y="164" width="110" height="64" fill="#151E2D" stroke="#243246" />
          <text x="322" y="202" fill="#F4F7FA" fontSize="14">GnoSwap</text>
          <path d="M122 60 C 160 60, 150 128, 155 128" fill="none" stroke="#39E8B4" strokeWidth="2" />
          <path d="M265 148 C 290 170, 290 190, 298 196" fill="none" stroke="#A5B3C5" strokeWidth="2" />
        </svg>
      </section>
      <section className="grid-3" style={{ marginTop: 36 }}>
        {[
          ["Trade", "Single-hop quotes come from router DrySwapRoute. Execution stays off when the simulation fails.", "/app/trade"],
          ["Launch", "Generate a reviewed GRC20 package under the founder's address namespace and sign the deployment in a wallet.", "/build/token"],
          ["Embed", "The widget iframe loads from this origin. The host site cannot replace the recipient after review.", "/build/widgets"],
        ].map(([title, copy, href]) => (
          <Link key={title} href={href!} className="panel">
            <h2 style={{ marginTop: 0 }}>{title}</h2>
            <p className="lede" style={{ fontSize: 15 }}>{copy}</p>
          </Link>
        ))}
      </section>
      <section style={{ marginTop: 28 }} className="panel">
        <h2 style={{ marginTop: 0 }}>Networks</h2>
        <div className="grid-2">
          {networks.map((network) => (
            <div key={network.id}>
              <strong>{network.name}</strong>
              <p className="lede" style={{ fontSize: 14 }}>{network.chainId} · execution {network.featureFlags.executionEnabled ? "enabled" : "gated"}</p>
              <p className="lede" style={{ fontSize: 14 }}>{network.featureFlags.reason}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
