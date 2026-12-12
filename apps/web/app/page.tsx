import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CodeXml, Plus, Send, Wallet, Waypoints } from "lucide-react";
import { FeatureTour } from "../src/feature-tour";

export const metadata: Metadata = {
  title: "VELPORT · Gno.land tokens, everywhere",
  description: "Add a token purchase widget to your website or share a hosted checkout. Buyers compare GnoSwap routes and approve swaps in Adena on Onyx testnet.",
};

function Portal() {
  return (
    <div className="portal-art" aria-hidden="true">
      <svg className="prism" viewBox="0 0 160 144">
        <defs>
          <linearGradient id="quartz" x1=".3" y1="0" x2=".66" y2="1">
            <stop stopColor="#fff" /><stop offset=".48" stopColor="#d6c1ff" /><stop offset="1" stopColor="#9870ff" />
          </linearGradient>
          <linearGradient id="facet" x2=".66" y2="1">
            <stop stopColor="#a17bff" /><stop offset=".5" stopColor="#f8efff" /><stop offset="1" stopColor="#bd99ff" />
          </linearGradient>
        </defs>
        <path fill="url(#quartz)" stroke="#fff" strokeWidth=".7" d="M2 12h41l36 66-21 36zM60 12h36L78 44zM116 12h42L91 132H49z" />
        <path fill="#7a54ce" d="m2 12 26 14 30 88zM116 12l13 13L49 132z" />
        <path fill="url(#facet)" d="M2 12h41L28 26zM49 132l80-107 29-13zM60 12h36L78 25z" />
        <path fill="#ffffffab" d="M116 12h42l-29 13zM43 12 28 26l51 52z" />
        <path fill="#5f3bbf88" d="M49 132h42l67-120z" />
        <path fill="none" stroke="#fff" strokeWidth="1.3" d="M2 12h41l36 66M116 12h42L49 132" />
      </svg>
      <i /><i /><i />
    </div>
  );
}

const steps = [
  { icon: Waypoints, title: "Connect your token", text: "Register your project, choose a token pair with GnoSwap liquidity, and set the slippage limit." },
  { icon: Send, title: "Share your checkout", text: "Match the widget to your brand. Add the snippet to your site or post a link to your hosted page." },
  { icon: Wallet, title: "Buyers approve the swap", text: "Each buyer reviews the route and minimum received, then signs the transaction in their own Adena wallet." },
];

const questions = [
  ["Can I use VELPORT without a website?", "Yes. Create a hosted checkout in Widget Studio, then share the link in your community chat, profile, or announcement."],
  ["Which tokens can I offer?", "You need a Gno.land token with a working GnoSwap pool on Onyx. VELPORT can wrap native GNOT for swaps. The demo uses VPTS, a test token."],
  ["What does a swap cost?", "VELPORT charges no execution fee on the pilot. The quote includes GnoSwap fees. Review network costs in Adena before approving."],
  ["Who holds the tokens?", "Buyers approve the transaction in Adena. GnoSwap routes the swap to the signing wallet. VELPORT never asks for a seed phrase or holds the buyer’s funds."],
  ["Can I bridge from Onyx to Solana?", "No. The Bridge tab reads GNOT and BUBBLE fees and limits for Gno.land mainnet to Solana. Any transfer happens separately on the official bridge."],
];

export default function HomePage() {
  return (
    <>
      <section className="vision" id="vision" aria-labelledby="vision-title">
        <Portal />
        <div className="page vision-inner">
          <div className="vision-copy">
            <span className="site-kicker"><i className="live-dot" /> Live on Onyx testnet</span>
            <h1 id="vision-title">Gno.land tokens,<br /><em>everywhere.</em></h1>
            <p>Let people buy your token wherever they discover it. Embed a swap on your website or share a single link with your community.</p>
            <div className="actions">
              <Link className="btn" href="/app">Launch app <ArrowUpRight size={19} /></Link>
              <Link className="btn-ghost" href="/build/widgets"><CodeXml size={18} /> Create widget</Link>
            </div>
          </div>
        </div>
      </section>

      <FeatureTour />

      <section id="how-it-works" className="page site-block">
        <span className="site-kicker">How it works</span>
        <h2>From a pool to a <em>purchase.</em></h2>
        <ol className="site-steps">
          {steps.map(({ icon: Icon, title, text }, index) => (
            <li key={title}>
              <div><Icon size={24} strokeWidth={1.6} /><span>0{index + 1}</span></div>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
        <div className="integration-strip">
          <div><CodeXml size={22} /><span>Adding VELPORT to your site?</span></div>
          <Link className="text-link" href="/docs">Read the integration guide <ArrowRight size={17} /></Link>
        </div>
      </section>

      <section id="faq" className="page site-block questions">
        <div>
          <span className="site-kicker">FAQ</span>
          <h2>Common <em>questions.</em></h2>
        </div>
        <div>
          {questions.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}<Plus size={20} /></summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <section className="site-close">
        <h2>Try it on <em>Onyx.</em></h2>
        <Link className="btn" href="/app">Launch app <ArrowUpRight size={19} /></Link>
      </section>
    </>
  );
}
