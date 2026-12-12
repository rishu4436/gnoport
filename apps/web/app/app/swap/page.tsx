import type { Metadata } from "next";
import Link from "next/link";
import { ChartCandlestick, History, Wallet } from "lucide-react";
import { ONYX_ASSETS } from "@velport/config";
import { TradeForm } from "../../../src/purchase";

export const metadata: Metadata = {
  title: "Swap on Onyx · VELPORT",
  description:
    "Compare GnoSwap routes on Onyx and review your swap with Adena. Check separate mainnet bridge estimates.",
};

export default async function ExchangePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[]; to?: string | string[] }>;
}) {
  const params = await searchParams;
  const from = ONYX_ASSETS.find((t) => t.swap && t.symbol === (params.from ?? "GNOT"));
  const to = ONYX_ASSETS.find((t) => t.swap && t.symbol === (params.to ?? "VPTS"));
  if (!from || !to || from.key === to.key) {
    return (
      <section className="page narrow-page stack">
        <h1 className="section-title">Unsupported swap pair</h1>
        <p>Choose two different swap tokens from the Onyx market.</p>
        <Link className="btn" href="/app">
          Browse markets
        </Link>
      </section>
    );
  }
  return (
    <section className="exchange-home">
      <h1 className="sr-only">Swap on Onyx or check a bridge estimate</h1>
      <div className="exchange-widget">
        <TradeForm key={from.key + to.key} compact initialInput={from.key} initialOutput={to.key} />
        <nav className="exchange-shortcuts" aria-label="Trading tools">
          <Link href="/app/trade">
            <ChartCandlestick size={15} /> Chart view
          </Link>
          <Link href="/app/portfolio">
            <Wallet size={15} /> Portfolio
          </Link>
          <Link href="/app/activity">
            <History size={15} /> Activity
          </Link>
        </nav>
      </div>
    </section>
  );
}
