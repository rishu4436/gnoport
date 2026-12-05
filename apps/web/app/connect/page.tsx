"use client";

import { useState } from "react";
import { api } from "../../src/client";

interface AdenaAccount {
  status?: string;
  type?: string;
  data?: { address?: string };
}

interface AdenaProof {
  signed?: unknown;
  signature?: { pubKey?: { typeUrl?: string; value?: string }; signature?: string };
}

function asProof(value: unknown): AdenaProof | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (record.signed && record.signature) return record as AdenaProof;
  const data = record.data;
  if (data && typeof data === "object") return asProof(data);
  return null;
}

export default function ConnectPage() {
  const [result, setResult] = useState("Connect Adena on Onyx. This page asks for a SignArbitrary proof and sends it to the local API. It does not ask for a seed phrase.");

  async function connect() {
    const adena = (window as unknown as {
      adena?: {
        AddEstablish: (name: string) => Promise<unknown>;
        GetAccount: () => Promise<AdenaAccount>;
        SignArbitrary: (data: string, signer?: string) => Promise<unknown>;
      };
    }).adena;
    if (!adena) {
      setResult("Adena was not detected in this browser. Install the extension, switch it to Onyx, and reload http://localhost:3000/connect.");
      return;
    }
    await adena.AddEstablish("VELPORT");
    const account = await adena.GetAccount();
    const address = account.data?.address ?? "";
    if (!address) {
      setResult("Adena did not return an address. A session account cannot prove ownership.");
      return;
    }
    const challenge = await api<{ message: string; nonce: string }>("/v1/auth/challenge", {
      method: "POST",
      body: JSON.stringify({ address, chainId: "onyx-1" }),
    });
    const signed = await adena.SignArbitrary(challenge.message, address);
    const proof = asProof(signed);
    if (!proof) {
      setResult(`Adena returned a signature result this page could not read.\n${JSON.stringify(signed).slice(0, 800)}`);
      return;
    }
    const verified = await api<{ authenticated: boolean; address: string; chainId: string }>("/v1/auth/verify", {
      method: "POST",
      body: JSON.stringify({ address, chainId: "onyx-1", message: challenge.message, proof }),
    });
    setResult(`Authenticated ${verified.authenticated}\nAddress ${verified.address}\nChain ${verified.chainId}\nThe server checked this signature with CosmJS.`);
  }

  return (
    <div className="page">
      <p className="kicker">Wallet</p>
      <h1>Connect Adena</h1>
      <p className="lede">Chain onyx-1. The challenge is created by the API and expires. Rejecting the prompt creates no session.</p>
      <button className="btn" type="button" onClick={() => void connect().catch((error: unknown) => setResult(error instanceof Error ? error.message : "Connection failed."))}>
        Sign in with Adena
      </button>
      <pre className="num" style={{ whiteSpace: "pre-wrap" }}>{result}</pre>
    </div>
  );
}
