import type { Metadata } from "next";
import { Markets } from "../../src/markets";

export const metadata: Metadata = {
  title: "Onyx markets · VELPORT",
  description: "Explore GnoSwap pools and token checkouts on Gno.land’s Onyx testnet. Save favorites and compare swap routes.",
};

export default function MarketsPage() {
  return <Markets />;
}
