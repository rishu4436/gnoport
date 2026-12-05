"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { api } from "../../src/client";

function walletDetail(type: string | undefined): string {
  if (type === "SIGN_REJECTED" || type === "TRANSACTION_REJECTED" || type === "failure") return "The wallet request was rejected. Nothing was broadcast.";
  if (type === "NOT_CONNECTED") return "Connect Adena before requesting a signature.";
  if (!type) return "Adena did not return a transaction hash.";
  return `The wallet did not return a usable result (${type}).`;
}

interface Prepared {
  intent: { id: string };
  messages: { type: string; value: { func: string; pkg_path: string; args: string[]; send: string } }[];
  deadlineUnix: number;
  networkInfo: { chainId: string; rpcUrl: string };
  locked: { inputToken: string; outputToken: string; amountIn: string; minimumOutput: string; caller: string };
}

interface AdenaAccount {
  status?: string;
  type?: string;
  data?: { address?: string };
}

function addressFrom(account: AdenaAccount | null): string {
  return account?.data?.address ?? "";
}

function chainHash(value: string): string {
  const trimmed = value.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) return trimmed.toLowerCase();
  try {
    const bytes = Uint8Array.from(atob(trimmed), (char) => char.charCodeAt(0));
    if (bytes.length !== 32) return "";
    return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  } catch {
    return "";
  }
}

function SignBody() {
  const params = useSearchParams();
  const widgetId = params.get("widget") ?? "";
  const quoteId = params.get("quote") ?? "";
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [result, setResult] = useState("Connect Adena. This page loads the quote from VELPORT. Address and amount fields in the URL are ignored.");
  const ignored = ["token", "amount", "recipient", "minimum"].filter((key) => params.has(key));

  async function connectAndPrepare() {
    const adena = (window as unknown as { adena?: { GetAccount: () => Promise<AdenaAccount> } }).adena;
    if (!adena) {
      setResult("Adena was not detected. Open this page in a browser where the extension is installed.");
      return;
    }
    const account = await adena.GetAccount();
    const caller = addressFrom(account);
    if (!caller) {
      setResult(walletDetail(account.type));
      return;
    }
    try {
      const body = await api<Prepared>(`/v1/widgets/${widgetId}/prepare`, {
        method: "POST",
        body: JSON.stringify({ quoteId, caller }),
      });
      if (body.locked.caller !== caller) {
        setResult("The prepared caller does not match the connected account.");
        return;
      }
      setPrepared(body);
      setResult("Review the calls below. Rejecting the wallet request broadcasts nothing.");
    } catch (error) {
      setResult(error instanceof Error ? error.message : "Preparation failed.");
    }
  }

  async function sign() {
    if (!prepared) return;
    const adena = (window as unknown as {
      adena?: {
        GetAccount: () => Promise<AdenaAccount>;
        DoContract: (tx: unknown) => Promise<{ status?: string; type?: string; data?: { hash?: string } }>;
      };
    }).adena;
    if (!adena) {
      setResult("Adena was not detected.");
      return;
    }
    const again = addressFrom(await adena.GetAccount());
    if (again !== prepared.locked.caller) {
      setPrepared(null);
      setResult("The account changed. Request a new review before signing.");
      return;
    }
    const response = await adena.DoContract({
      messages: prepared.messages,
      memo: `VELPORT ${prepared.intent.id}`,
      networkInfo: prepared.networkInfo,
    });
    const rawHash = response.data?.hash ?? "";
    const hash = chainHash(rawHash);
    if (!hash) {
      setResult(rawHash ? `Adena returned ${rawHash}, which is not a 32-byte chain hash. Nothing was recorded.` : walletDetail(response.type ?? response.status));
      return;
    }
    await api(`/v1/transactions/${prepared.intent.id}/hash`, { method: "POST", body: JSON.stringify({ hash }) });
    const refreshed = await api<{ chainStatus: string }>(`/v1/transactions/${prepared.intent.id}/refresh`, { method: "POST", body: "{}" });
    setResult(`Hash ${hash}\nChain status: ${refreshed.chainStatus}\nA submitted hash is not a completed purchase until the status is confirmed.`);
  }

  return (
    <div className="page">
      <p className="kicker">VELPORT signing</p>
      <h1>Review purchase</h1>
      {ignored.length > 0 ? <p className="warning">Ignored URL fields: {ignored.join(", ")}.</p> : null}
      <div className="actions">
        <button className="btn" type="button" onClick={() => void connectAndPrepare()}>Connect and review</button>
        <button className="btn-ghost" type="button" disabled={!prepared} onClick={() => void sign()}>Sign in Adena</button>
      </div>
      {prepared ? (
        <pre className="num" style={{ whiteSpace: "pre-wrap" }}>
          {`Chain ${prepared.networkInfo.chainId}\nCaller ${prepared.locked.caller}\nPay ${prepared.locked.amountIn}\n${prepared.locked.inputToken}\nMinimum ${prepared.locked.minimumOutput}\n${prepared.locked.outputToken}\nDeadline ${prepared.deadlineUnix}\n\n${prepared.messages.map((message) => `${message.value.func} ${message.value.pkg_path}`).join("\n")}`}
        </pre>
      ) : null}
      <p className="lede">{result}</p>
    </div>
  );
}

export default function SignPage() {
  return <Suspense fallback={<p className="page">Loading the review…</p>}><SignBody /></Suspense>;
}
