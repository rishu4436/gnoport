import Link from "next/link";
import { Mark } from "./mark";

export function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="shell">
      <header className="topbar">
        <Link href="/" className="brand"><Mark /> VELPORT</Link>
        <nav className="nav">
          <Link href="/discover">Discover</Link>
          <Link href="/app/trade">Trade</Link>
          <Link href="/app/bridge">Bridge</Link>
          <Link href="/build/overview">Build</Link>
          <Link href="/docs">Docs</Link>
        </nav>
      </header>
      <main>{children}</main>
      <footer className="footer">
        <span>Launch. Connect. Grow.</span>
        <span>Independent product. Not operated or endorsed by Gno.land, GnoSwap, Adena, or the bridge operator.</span>
      </footer>
    </div>
  );
}
