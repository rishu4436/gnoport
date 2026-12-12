import Link from "next/link";
import { ArrowUpRight, PanelsTopLeft, Orbit } from "lucide-react";
import { LandingWidget, Playground } from "../src/landing-widget";

export default function HomePage() {
  return (
    <>
      <section className="landing">
        <div className="portal-scene" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className="page landing-inner">
          <div className="hero-copy">
            <span className="hero-eyebrow">
              <Orbit size={17} /> Built for Gno.land
            </span>
            <h1>
              Token swaps,
              <br />
              <em>anywhere.</em>
            </h1>
            <p>
              Find the best available GnoSwap route. Bring the same swap to your community with a widget or a single link.
            </p>
            <div className="actions">
              <Link className="btn hero-btn" href="/build/widgets">
                Create widget <ArrowUpRight size={18} />
              </Link>
              <a className="btn-ghost hero-btn" href="https://harbor-sailing-production.up.railway.app/" target="_blank" rel="noreferrer">
                <PanelsTopLeft size={17} /> See live embed
              </a>
            </div>
          </div>
          <LandingWidget />
        </div>
      </section>
      <Playground />
    </>
  );
}
