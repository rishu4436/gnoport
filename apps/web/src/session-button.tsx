"use client";

import { usePathname } from "next/navigation";
import { BuyerConnect } from "./buyer-connect";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "./client";

export function SessionButton() {
  const path = usePathname();
  const buyer = path === "/app" || path.startsWith("/buy/") || path.startsWith("/l/") || path === "/app/trade";
  const hidden = path.startsWith("/embed/") || path === "/sign" || path === "/connect/buyer";
  const [address, setAddress] = useState("");
  useEffect(() => {
    if (buyer || hidden) return;
    let active = true;
    function refresh() {
      void api<{ session: { address: string } | null }>("/v1/auth/session")
        .then(({ session }) => { if (active) setAddress(session?.address ?? ""); }).catch(() => {});
    }
    refresh();
    window.addEventListener("velport-session", refresh);
    return () => { active = false; window.removeEventListener("velport-session", refresh); };
  }, [buyer, hidden]);
  if (hidden) return null;
  if (buyer) return <BuyerConnect />;
  return <Link className="btn-ghost nav-wallet" href={address ? "/build/settings" : "/connect"}>
    <span aria-hidden="true" className="wallet-outline" />{address ? `${address.slice(0, 8)}…${address.slice(-4)}` : "Connect wallet"}
  </Link>;
}
