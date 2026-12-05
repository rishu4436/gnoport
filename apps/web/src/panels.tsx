"use client";

import { useState } from "react";
import { api } from "./client";

const WUGNOT = "gno.land/r/gnoland/wugnot.wugnot";
const GNS = "gno.land/r/gnoswap/gns.GNS";

export function TradePanel() {
  const [tokenIn, setTokenIn] = useState(WUGNOT);
  const [tokenOut, setTokenOut] = useState(GNS);
  const [amountIn, setAmountIn] = useState("1000000");
  const [fee, setFee] = useState("3000");
  const [result, setResult] = useState<string>("Request a quote. Nothing here is simulated locally.");
  const [executable, setExecutable] = useState(false);

  async function quote() {
    setExecutable(false);
    try {
      const body = await api<{ quote: { executable: boolean; expectedOutput: string; minimumOutput: string; reason: string; estimatedFees: { label: string; amount: string }[] } }>("/v1/quotes/swap", {
        method: "POST",
        body: JSON.stringify({ chainId: "onyx-1", tokenIn, tokenOut, amountIn, fee: Number(fee), slippageBps: 50 }),
      });
      setExecutable(body.quote.executable);
      const fees = body.quote.estimatedFees.map((item) => `${item.label}: ${item.amount}`).join("\n");
      setResult(`Expected output: ${body.quote.expectedOutput}\nMinimum: ${body.quote.minimumOutput}\nExecutable: ${body.quote.executable}\n${fees}\n${body.quote.reason}`);
    } catch (error) {
      setResult(error instanceof Error ? error.message : "Quote failed.");
    }
  }

  return (
    <section className="panel">
      <h2 style={{ marginTop: 0 }}>Trade</h2>
      <p className="lede" style={{ fontSize: 15 }}>Quotes use gno.land/r/gnoswap/pool.DrySwap and then the published 15 bps router fee. A failed simulation disables execution. GNS decimals are not displayed because GetDecimals() is not exported.</p>
      <div className="grid-2">
        <label>Input token key<input value={tokenIn} onChange={(event) => setTokenIn(event.target.value)} /></label>
        <label>Output token key<input value={tokenOut} onChange={(event) => setTokenOut(event.target.value)} /></label>
        <label>Amount in base units<input className="num" value={amountIn} onChange={(event) => setAmountIn(event.target.value)} /></label>
        <label>Fee tier<input className="num" value={fee} onChange={(event) => setFee(event.target.value)} /></label>
      </div>
      <div className="actions">
        <button className="btn" type="button" onClick={() => void quote()}>Get quote</button>
        <button className="btn-ghost" type="button" disabled={!executable}>Review in wallet</button>
      </div>
      <pre className="num" style={{ whiteSpace: "pre-wrap" }}>{result}</pre>
      {!executable ? <p className="warning">Wallet review stays disabled until the quote is executable.</p> : <p className="ok">Quote can be prepared. This button does not broadcast by itself.</p>}
    </section>
  );
}

export function BridgePanel() {
  const [amount, setAmount] = useState("20000000");
  const [recipient, setRecipient] = useState("");
  const [result, setResult] = useState("Bridge sends stay disabled. Parameter checks still run.");

  async function quote() {
    try {
      const body = await api<{ quote: { executable: boolean; fee: string; reason: string; trust: string[] } }>("/v1/quotes/bridge", {
        method: "POST",
        body: JSON.stringify({ sourceChainId: "gnoland-1", asset: "GNOT", amount, recipient }),
      });
      setResult(`Fee: ${body.quote.fee}\nExecutable: ${body.quote.executable}\n${body.quote.reason}\n\n${body.quote.trust.join("\n")}`);
    } catch (error) {
      setResult(error instanceof Error ? error.message : "Bridge quote failed.");
    }
  }

  return (
    <section className="panel">
      <h2 style={{ marginTop: 0 }}>Bridge</h2>
      <p className="lede" style={{ fontSize: 15 }}>GNOT and BUBBLE on gnoland-1 only. Onyx does not host the lock realms. The route is not atomic.</p>
      <div className="grid-2">
        <label>Amount in ugnot<input className="num" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
        <label>Solana recipient<input value={recipient} onChange={(event) => setRecipient(event.target.value)} placeholder="base58 address" /></label>
      </div>
      <div className="actions"><button className="btn" type="button" onClick={() => void quote()}>Check route</button></div>
      <pre style={{ whiteSpace: "pre-wrap" }}>{result}</pre>
    </section>
  );
}

export function TokenPanel() {
  const [name, setName] = useState("Harbor");
  const [symbol, setSymbol] = useState("HBR");
  const [owner, setOwner] = useState("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5");
  const [source, setSource] = useState("Generate the package to review it before any wallet request.");

  async function preview() {
    try {
      const body = await api<{ generated: { packagePath: string; estimatedStorageUgnot: string; disclosures: string[]; files: { body: string }[] } }>("/v1/tokens/preview", {
        method: "POST",
        body: JSON.stringify({
          name, symbol, decimals: 6, description: "Created in Token Studio.",
          initialSupply: "1000000", maxSupply: "1000000", mintable: false, burnable: true,
          owner, mintAuthority: owner, recipient: owner, renounceMint: true, packageName: symbol.toLowerCase().replace(/[^a-z0-9_]/g, "") || "token",
        }),
      });
      setSource(`${body.generated.packagePath}\nEstimated storage: ${body.generated.estimatedStorageUgnot} ugnot\n\n${body.generated.disclosures.join("\n")}\n\n${body.generated.files[0]?.body ?? ""}`);
    } catch (error) {
      setSource(error instanceof Error ? error.message : "Preview failed.");
    }
  }

  return (
    <section className="panel">
      <h2 style={{ marginTop: 0 }}>Token Studio</h2>
      <div className="grid-2">
        <label>Name<input value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label>Symbol<input value={symbol} onChange={(event) => setSymbol(event.target.value)} /></label>
        <label>Owner g1 address<input value={owner} onChange={(event) => setOwner(event.target.value)} /></label>
      </div>
      <div className="actions"><button className="btn" type="button" onClick={() => void preview()}>Review source</button></div>
      <pre style={{ whiteSpace: "pre-wrap", maxHeight: 480, overflow: "auto" }}>{source}</pre>
    </section>
  );
}

export function ProjectPanel() {
  const [name, setName] = useState("");
  const [owner, setOwner] = useState("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5");
  const [message, setMessage] = useState("Registration creates an off-chain record and does not verify a contract.");

  async function create() {
    try {
      const body = await api<{ project: { id: string; slug: string; verification: string }; note: string }>("/v1/projects", {
        method: "POST",
        body: JSON.stringify({ name, ownerAddress: owner, chainId: "onyx-1", category: "Infrastructure", visibility: "public" }),
      });
      setMessage(`${body.note}\n${body.project.slug} · ${body.project.verification} · ${body.project.id}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not register.");
    }
  }

  return (
    <section className="panel">
      <h2 style={{ marginTop: 0 }}>Create project</h2>
      <div className="grid-2">
        <label>Project name<input value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label>Owner<input value={owner} onChange={(event) => setOwner(event.target.value)} /></label>
      </div>
      <div className="actions"><button className="btn" type="button" onClick={() => void create()}>Register</button></div>
      <p>{message}</p>
    </section>
  );
}

export function WidgetPanel() {
  const [projectId, setProjectId] = useState("");
  const [address, setAddress] = useState("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5");
  const [origin, setOrigin] = useState("http://127.0.0.1:3010");
  const [snippet, setSnippet] = useState("Create a widget to receive an embed snippet.");

  async function create() {
    try {
      const body = await api<{ widget: { id: string } }>("/v1/widgets", {
        method: "POST",
        body: JSON.stringify({ projectId, address, origins: [origin], name: "Purchase" }),
      });
      setSnippet(`<script src="${location.origin}/sdk/v1/gnoport.js" defer></script>\n<gnoport-widget project-id="${projectId}" widget-id="${body.widget.id}" theme="dark"></gnoport-widget>`);
    } catch (error) {
      setSnippet(error instanceof Error ? error.message : "Widget was not created.");
    }
  }

  return (
    <section className="panel">
      <h2 style={{ marginTop: 0 }}>Widget Studio</h2>
      <div className="grid-2">
        <label>Project id<input value={projectId} onChange={(event) => setProjectId(event.target.value)} /></label>
        <label>Owner address<input value={address} onChange={(event) => setAddress(event.target.value)} /></label>
        <label>Allowed origin<input value={origin} onChange={(event) => setOrigin(event.target.value)} /></label>
      </div>
      <div className="panel" style={{ marginTop: 12, background: "#080C14" }}>
        <strong style={{ color: "#39E8B4" }}>Preview</strong>
        <p>Swap {origin ? "for an allowlisted host" : ""} using the same quote engine as Trade.</p>
      </div>
      <div className="actions"><button className="btn" type="button" onClick={() => void create()}>Save widget</button></div>
      <pre>{snippet}</pre>
    </section>
  );
}

export function LinkPanel() {
  const [projectId, setProjectId] = useState("");
  const [address, setAddress] = useState("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5");
  const [message, setMessage] = useState("A link never sends a transaction by itself.");

  async function create() {
    try {
      const body = await api<{ path: string; autoExecute: boolean }>("/v1/links", {
        method: "POST",
        body: JSON.stringify({ projectId, address, mode: "buy" }),
      });
      setMessage(`${location.origin}${body.path}\nAutomatic execution: ${body.autoExecute}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Link was not created.");
    }
  }

  return (
    <section className="panel">
      <h2 style={{ marginTop: 0 }}>Magic Links</h2>
      <div className="grid-2">
        <label>Project id<input value={projectId} onChange={(event) => setProjectId(event.target.value)} /></label>
        <label>Owner<input value={address} onChange={(event) => setAddress(event.target.value)} /></label>
      </div>
      <div className="actions"><button className="btn" type="button" onClick={() => void create()}>Create link</button></div>
      <pre>{message}</pre>
    </section>
  );
}

export function AssistantPanel() {
  const [question, setQuestion] = useState("How do I embed a widget?");
  const [answer, setAnswer] = useState("The assistant answers from application data. It cannot sign.");

  async function ask() {
    const body = await api<{ reply: string }>("/v1/ai/ask", {
      method: "POST",
      body: JSON.stringify({
        question,
        facts: [
          "Widgets load from the GNOPORT origin inside an iframe.",
          "Swap execution requires an executable DrySwap quote and a wallet signature.",
          "The official bridge is not deployed on Onyx.",
        ],
      }),
    });
    setAnswer(body.reply);
  }

  return (
    <section className="panel">
      <h2 style={{ marginTop: 0 }}>Assistant</h2>
      <label>Question<textarea value={question} onChange={(event) => setQuestion(event.target.value)} rows={3} /></label>
      <div className="actions"><button className="btn" type="button" onClick={() => void ask()}>Ask</button></div>
      <pre style={{ whiteSpace: "pre-wrap" }}>{answer}</pre>
    </section>
  );
}

export function StaticPanel({ title, body }: { title: string; body: string }) {
  return <section className="panel"><h2 style={{ marginTop: 0 }}>{title}</h2><p className="lede" style={{ fontSize: 16 }}>{body}</p></section>;
}
