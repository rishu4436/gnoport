"use client";

import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { useState } from "react";
import { TradeForm } from "./purchase";
import { Studio } from "./studio";

export function LandingWidget() {
  return (
    <div className="landing-widget" aria-label="VELPORT exchange" role="region">
      <TradeForm compact />
    </div>
  );
}

export function Playground() {
  const [open, setOpen] = useState(false);
  return (
    <section className="page playground" id="playground">
      <div className="play-heading">
        <h2>
          <button className="play-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
            Widget playground <ChevronDown size={22} />
          </button>
        </h2>
        <Link className="text-link" href="/build/widgets">Open studio <ArrowRight size={16} /></Link>
      </div>
      {open && <Studio compact />}
    </section>
  );
}
