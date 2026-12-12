import Link from "next/link";
import { ArrowRight, ArrowUpRight, ArrowLeftRight, Orbit } from "lucide-react";
import { Studio } from "../src/studio";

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
              Give your community a way to buy your token on any website with an embeddable widget or a single link.
            </p>
            <div className="actions">
              <Link className="btn hero-btn" href="/build/widgets">
                Create widget <ArrowUpRight size={18} />
              </Link>
              <Link className="btn-ghost hero-btn" href="/app/trade">
                <ArrowLeftRight size={17} /> Try swap
              </Link>
            </div>
          </div>
        </div>
      </section>
      <section className="page playground" id="playground">
        <div className="play-heading">
          <h2>Widget playground</h2>
          <Link className="text-link" href="/build/widgets">
            Open studio <ArrowRight size={16} />
          </Link>
        </div>
        <Studio compact />
      </section>
    </>
  );
}
