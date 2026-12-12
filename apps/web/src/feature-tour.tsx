"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, ArrowUpRight, Globe2, Layers3, Link2, Orbit, PanelsTopLeft, Route, Sailboat } from "lucide-react";
import { Mark } from "./mark";

const features = [
  {
    key: "widget", icon: PanelsTopLeft, label: "Widgets",
    heading: "A buy button for", highlight: "your site.",
    description: "Choose your token, colors, and placement in Widget Studio. One snippet adds a full checkout to your page or a floating button that opens it.",
    action: "See the Harbor demo", href: "https://harbor-sailing-production.up.railway.app/",
  },
  {
    key: "link", icon: Link2, label: "Buy links",
    heading: "One link to", highlight: "your token.",
    description: "Send buyers straight to a hosted token page with your pair already selected. Share it in a post, a group chat, or a project update.",
    action: "Open the VPTS checkout", href: "/buy/vpts-onyx",
  },
  {
    key: "routes", icon: Route, label: "Routing",
    heading: "Find a route", highlight: "on GnoSwap.",
    description: "VELPORT compares four direct fee tiers and checks paths through wrapped GNOT for supported pairs. Auto picks the route that returns the most tokens for your full input, before network costs.",
    action: "Compare swap routes", href: "/app/swap",
  },
  {
    key: "bridge", icon: Layers3, label: "Bridge",
    heading: "Preview", highlight: "bridge costs.",
    description: "See GNOT and BUBBLE fees and limits for Gno.land mainnet to Solana. These estimates are read-only. Transfers happen separately on the official bridge.",
    action: "Check bridge estimates", href: "/app/bridge",
  },
] as const;

function Illustration({ feature }: { feature: (typeof features)[number]["key"] }) {
  return (
    <div className={"tour-art tour-" + feature} aria-hidden="true">
      {feature === "widget" ? (
        <div className="sample-site">
          <div className="sample-bar"><i /><i /><i /><span>Harbor Sailing Club</span></div>
          <svg viewBox="0 0 540 260" preserveAspectRatio="xMidYMax slice">
            <defs>
              <linearGradient id="sunset" x2="0" y2="1">
                <stop stopColor="#7868bd" /><stop offset=".55" stopColor="#ff9881" /><stop offset="1" stopColor="#ffd598" />
              </linearGradient>
            </defs>
            <rect width="540" height="260" fill="url(#sunset)" />
            <circle cx="384" cy="125" r="62" fill="#ffe2ab" />
            <path d="M0 173l66-16 30 4 98-29 83 24 46-8 36 7 118-29 63 8v126H0Z" fill="#755683" />
            <path d="M0 165l112 9 87-20 87 15 79-8 115 6 60-12v105H0Z" fill="#393769" />
            <path d="M0 174q104 11 256-1t284 0v87H0Z" fill="#181931" />
            <path d="m340 175 94-3-71 5 42 2-71 3 41 2-80 1 66-6-39 1Z" fill="#fb9984" />
            <path d="M258 180h84l-11 8h-61zM302 178V68l-47 106zm5-87v87l31-7z" fill="#211e3e" />
            <path d="M0 193q40-5 73 2t86-2 98 2 98-2 115-2 70 0M0 222q69-9 129-4t111-1 150 1 150-3" fill="none" stroke="#655184" strokeWidth="2" />
          </svg>
          <div className="harbor-brand"><Sailboat size={25} /> Harbor</div>
          <span className="sample-buy">Get VPTS <ArrowUpRight size={15} /></span>
        </div>
      ) : feature === "link" ? (
        <div className="sample-link">
          <div><Mark size={48} /><strong>Buy VPTS</strong><span>Onyx testnet</span></div>
          <p><Link2 size={20} /> /buy/vpts-onyx <ArrowUpRight size={19} /></p>
        </div>
      ) : (
        <div className="path-art">
          {feature === "routes" ? (
            <>
              <div><i>GN</i>GNS</div><ArrowRight />
              <div><i><Orbit /></i>wugnot</div><ArrowRight />
              <div><i><Mark /></i>VPTS</div>
            </>
          ) : (
            <>
              <div><i><Orbit /></i>Gno.land</div><ArrowRight />
              <div><i><Layers3 /></i>Solana</div>
            </>
          )}
          <small>{feature === "routes" ? "Two pools · Onyx testnet" : "Mainnet · Estimate only"}</small>
        </div>
      )}
    </div>
  );
}

export function FeatureTour() {
  const [active, setActive] = useState(0);
  const feature = features[active]!;
  function selectFeature(index: number) {
    setActive(index);
    const section = document.getElementById("features");
    if (section && section.getBoundingClientRect().top > window.innerHeight * 0.28) {
      section.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
  }
  return (
    <section id="features" aria-label="Features" className="page tour">
      <div className="tour-choices" role="group" aria-label="Explore VELPORT features">
        {features.map(({ key, icon: Icon, label }, index) => (
          <button key={key} onClick={() => selectFeature(index)} aria-pressed={active === index} aria-controls="feature-example">
            <Icon size={21} strokeWidth={1.7} /> {label}
          </button>
        ))}
      </div>
      <div className="tour-example" id="feature-example" aria-live="polite">
        <div key={feature.key} className="tour-copy">
          <span className="site-kicker"><Globe2 size={16} /> Features · 0{active + 1}</span>
          <h2>{feature.heading} <em>{feature.highlight}</em></h2>
          <p>{feature.description}</p>
          {feature.key === "widget" ? (
            <a className="text-link" href={feature.href} target="_blank" rel="noreferrer">{feature.action} <ArrowUpRight size={18} /></a>
          ) : (
            <Link className="text-link" href={feature.href}>{feature.action} <ArrowRight size={18} /></Link>
          )}
        </div>
        <Link className="tour-demo" href={feature.href} aria-label={feature.action} tabIndex={-1}
          target={feature.key === "widget" ? "_blank" : undefined} rel={feature.key === "widget" ? "noreferrer" : undefined}>
          <Illustration key={feature.key} feature={feature.key} />
        </Link>
      </div>
    </section>
  );
}
