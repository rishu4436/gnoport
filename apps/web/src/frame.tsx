"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { useState } from "react";
import { Mark } from "./mark";
import { SessionButton } from "./session-button";

const nav = [
  ["/app/trade", "Swap"],
  ["/build/widgets", "Widget Studio"],
  ["/discover", "Discover"],
  ["/build/overview", "Dashboard"],
  ["/docs", "Docs"],
] as const;

export function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  return (
    <div className="shell">
      <header
        className="topbar"
        onKeyDown={(e) => {
          if (e.key === "Escape") setMenu(false);
        }}
        onClick={(e) => {
          if ((e.target as Element).closest("a")) setMenu(false);
        }}
      >
        <div className="topbar-inner">
          <Link href="/" className="brand">
            <Mark />
            VELPORT
          </Link>
          <nav className="nav" id="main-nav" data-open={menu} aria-label="Main navigation">
            {nav.map(([href, title]) => (
              <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
                {title}
                {title === "Docs" && <ArrowUpRight size={14} />}
              </Link>
            ))}
          </nav>
          <div className="topbar-actions">
            <span className="network-badge">
              <i /> Onyx testnet
            </span>
            <SessionButton />
            <button
              className="mobile-nav icon-button"
              aria-controls="main-nav"
              aria-expanded={menu}
              aria-label="Toggle navigation"
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main>{children}</main>
      <footer className="footer">
        <div className="footer-inner">
          <Link href="/" className="brand">
            <Mark size={25} />
            VELPORT
          </Link>
          <p>Independent tools for Gno.land · Onyx testnet</p>
          <div>
            <Link href="/docs">Docs</Link>
            <a href="https://github.com/rishu4436/gnoport" target="_blank" rel="noreferrer">
              GitHub <ArrowUpRight size={13} />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
