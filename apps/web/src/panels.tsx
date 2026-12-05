"use client";

import { useEffect, useState } from "react";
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
  const [candles, setCandles] = useState<{ blockHeight: number; outputPerToken: string; amountIn: string; amountOut: string }[]>([]);
  const [chartNote, setChartNote] = useState("Loading indexed swaps.");

  useEffect(() => {
    void api<{ candles: { blockHeight: number; outputPerToken: string; amountIn: string; amountOut: string }[]; reason: string; available: boolean }>("/v1/markets/onyx-1/candles")
      .then((body) => {
        setCandles(body.candles);
        setChartNote(body.reason);
      })
      .catch((error: unknown) => setChartNote(error instanceof Error ? error.message : "Candle request failed."));
  }, []);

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
      <p className="lede" style={{ fontSize: 15 }}>Quotes use router DrySwapRoute. Pool DrySwap is only a comparison. A failed simulation disables execution. GNS and wugnot do not export GetDecimals(), so amounts stay in base units.</p>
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
      <p className="lede" style={{ fontSize: 14 }}>VPTS/wugnot indexed swaps. {chartNote}</p>
      {candles.length > 0 ? (
        <svg viewBox="0 0 320 80" role="img" aria-label="Indexed swap output per token" style={{ width: "100%", height: 80, background: "#10151c" }}>
          {candles.map((candle, index) => {
            const max = Math.max(...candles.map((item) => Number(item.outputPerToken)));
            const height = max > 0 ? (Number(candle.outputPerToken) / max) * 70 : 0;
            const slot = 320 / candles.length;
            return <rect key={candle.blockHeight} x={index * slot + 2} y={76 - height} width={Math.max(slot - 4, 2)} height={height} fill="#39E8B4" />;
          })}
        </svg>
      ) : null}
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

export function DiscoverPanel() {
  const [body, setBody] = useState("Loading public projects and live packages.");
  useEffect(() => {
    void api<{ projects: { name: string; slug: string; chainId: string }[]; deployments: { path: string; live: boolean }[]; note: string }>("/v1/discover")
      .then((result) => {
        const projects = result.projects.map((project) => `${project.name} (${project.slug}, ${project.chainId})`).join("\n") || "No public projects in this API process.";
        const deployments = result.deployments.map((item) => `${item.live ? "live" : "unreachable"} ${item.path}`).join("\n");
        setBody(`${result.note}\n\n${projects}\n\n${deployments}`);
      })
      .catch((error: unknown) => setBody(error instanceof Error ? error.message : "Discover failed."));
  }, []);
  return (
    <section className="panel">
      <h2 style={{ marginTop: 0 }}>Discover</h2>
      <pre style={{ whiteSpace: "pre-wrap" }}>{body}</pre>
    </section>
  );
}

export function ActivityPanel() {
  const [body, setBody] = useState("Loading notifications.");
  useEffect(() => {
    void api<{ notifications: { id: string; kind: string; body: string; delivered: boolean }[] }>("/v1/notifications")
      .then((result) => {
        setBody(result.notifications.length === 0
          ? "No notifications. A confirmed purchase is recorded only after the chain transaction matches the saved calls."
          : result.notifications.map((item) => `${item.kind} delivered=${item.delivered}\n${item.body}`).join("\n\n"));
      })
      .catch((error: unknown) => setBody(error instanceof Error ? error.message : "Notification request failed."));
  }, []);
  return (
    <section className="panel">
      <h2 style={{ marginTop: 0 }}>Activity</h2>
      <pre style={{ whiteSpace: "pre-wrap" }}>{body}</pre>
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
      setSnippet(`<script src="${location.origin}/sdk/v1/velport.js" defer></script>\n<velport-widget project-id="${projectId}" widget-id="${body.widget.id}" theme="dark"></velport-widget>`);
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
          "Widgets load from the VELPORT origin inside an iframe.",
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
