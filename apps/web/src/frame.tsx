import Link from "next/link";
import { Mark } from "./mark";
import { SessionButton } from "./session-button";

export function Frame({ children }: { children: React.ReactNode }) {
  return <div className="shell">
    <header className="topbar">
      <div className="topbar-inner">
        <Link href="/" className="brand"><Mark /> VELPORT</Link>
        <nav className="nav" aria-label="Main navigation">
          <Link href="/build/widgets">Widget Studio</Link>
          <Link href="/discover">Discover</Link>
          <Link href="/app/trade">Trade</Link>
          <Link href="/build/overview">Build</Link>
          <Link href="/docs">Docs</Link>
        </nav>
        <div className="topbar-actions"><span className="network-badge"><i /> Onyx testnet</span><SessionButton /></div>
      </div>
    </header>
    <main>{children}</main>
    <footer className="footer">
      <div className="footer-inner">
        <Link href="/" className="brand"><Mark size={23} /> VELPORT</Link>
        <p>Independent infrastructure for the Gno.land ecosystem.</p>
        <Link href="/docs">Documentation →</Link>
      </div>
    </footer>
  </div>;
}
