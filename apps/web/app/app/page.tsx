import type { Metadata } from "next";
import Link from "next/link";
import { ChartCandlestick, History, Wallet } from "lucide-react";
import { TradeForm } from "../../src/purchase";

export const metadata: Metadata = {
  title: "Swap on Onyx · VELPORT",
  description: "Compare GnoSwap routes on Onyx and review your swap with Adena. Check separate mainnet bridge estimates.",
};

export default function ExchangePage() {
  return (
    <section className="exchange-home">
      <h1 className="sr-only">Swap on Onyx or check a bridge estimate</h1>
      <div className="exchange-widget">
        <TradeForm compact />
        <nav className="exchange-shortcuts" aria-label="Trading tools">
          <Link href="/app/trade"><ChartCandlestick size={15} /> Market view</Link>
          <Link href="/app/portfolio"><Wallet size={15} /> Portfolio</Link>
          <Link href="/app/activity"><History size={15} /> Activity</Link>
        </nav>
      </div>
    </section>
  );
}
