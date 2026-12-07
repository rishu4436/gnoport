"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "./client";

export function SessionButton() {
  const [address, setAddress] = useState("");
  useEffect(() => {
    let active = true;
    function refresh() {
      void api<{ session: { address: string } | null }>("/v1/auth/session")
        .then(({ session }) => { if (active) setAddress(session?.address ?? ""); }).catch(() => {});
    }
    refresh();
    window.addEventListener("velport-session", refresh);
    return () => { active = false; window.removeEventListener("velport-session", refresh); };
  }, []);
  return <Link className="btn-ghost nav-wallet" href={address ? "/build/settings" : "/connect"}>
    <span aria-hidden="true" className="wallet-outline" />{address ? `${address.slice(0, 8)}…${address.slice(-4)}` : "Connect wallet"}
  </Link>;
}
