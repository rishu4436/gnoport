"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, post } from "./client";
import { ShareCheckout, type ProjectView } from "./public-project";
import { Coin } from "./branding";
import { Steps, TOKENS, TradeForm, tokenAmount, tokenName } from "./purchase";

export function useData<T>(path: string | null) {
  const [result, setResult] = useState<{ path: string; data?: T; error?: string }>();
  useEffect(() => {
    if (!path) return;
    let active = true;
    void api<T>(path).then((data) => { if (active) setResult({ path, data }); })
      .catch((error: unknown) => { if (active) setResult({ path, error: message(error) }); });
    return () => { active = false; };
  }, [path]);
  return result?.path === path ? result : undefined;
}

export function message(error: unknown): string {
  return error instanceof Error ? error.message : "Request failed.";
}

export function TradePanel() {
  const [pair, setPair] = useState<[string, string]>([TOKENS.wugnot, TOKENS.VPTS]);
  const [input, output] = pair;
  const selected = input === TOKENS.wugnot && output === TOKENS.VPTS;
  const chart = useData<{ candles: { hash: string; blockHeight: number; outputPerToken: string; amountOut: string; amountIn: string }[]; partial: boolean; reason: string }>(selected ? "/v1/markets/onyx-1/candles" : null);
  const candles = chart?.data?.candles ?? [];
  return <div className="page exchange">
    <div className="exchange-nav">
      <nav><Link href="/app/trade" aria-current="page">Swap</Link><Link href="/app/bridge">Bridge</Link><Link href="/app/portfolio">Portfolio</Link></nav>
      <span className="network-badge"><i/> Onyx testnet</span>
    </div>
    <div className="trade-shell">
    <aside className="market-panel">
      <div className="market-art" />
      <Coin size={52} symbol={tokenName(output)}/>
      <h1>{tokenName(output)} / {tokenName(input)}</h1>
      <p className="muted">GnoSwap pool</p>
      {candles.length ? <>
        <div className="market-hero"><strong>{tokenAmount(candles.at(-1)!.outputPerToken, TOKENS.VPTS)}</strong><span>VPTS per wugnot</span></div>
        <div className="market-chart" aria-label="Indexed VPTS output per wugnot">
          {candles.map((candle) => <div key={candle.hash} title={`Block ${candle.blockHeight}`} style={{ height: `${Math.max(4, Number(candle.outputPerToken) * 95 / Math.max(...candles.map(({ outputPerToken }) => Number(outputPerToken)), 1))}%` }} />)}
        </div>
        <p className="muted">{chart?.data?.partial ? "Partial indexer history" : "Indexed swap history"}</p>
      </> : <p className="muted">{selected ? chart?.error || chart?.data?.reason || "Reading indexed liquidity…" : "Indexed history is unavailable for this pair."}</p>}
      <dl className="details"><div><dt>Network</dt><dd>Onyx testnet</dd></div><div><dt>Venue</dt><dd>GnoSwap</dd></div><div><dt>VELPORT fee</dt><dd>0%</dd></div></dl>
      <details className="route"><summary>Token realms</summary><p className="break">{input}</p><p className="break">{output}</p></details>
    </aside>
    <div className="trade-main">
      <Steps step={0}/>
      <TradeForm onPair={(a,b)=>setPair([a,b])}/>
    </div>
    </div>
  </div>;
}

export function BridgePanel() {
  const [result, setResult] = useState<{ executable: boolean; fee: string; reason: string; trust: string[] }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function quote(data: FormData) {
    setBusy(true);
    setError("");
    try {
      const body = await post<{ quote: typeof result }>("/v1/quotes/bridge", {
        sourceChainId: "gnoland-1", asset: data.get("asset"), amount: data.get("amount"), recipient: data.get("recipient"),
      });
      setResult(body.quote);
    } catch (failure) { setResult(undefined); setError(message(failure)); }
    finally { setBusy(false); }
  }
  return <section className="panel form-panel">
    <div className="card-bar"><h2>Gno.land → Solana</h2><span className="subtle-badge">Read-only</span></div>
    <form action={quote}>
      <div className="grid-2"><label>Asset<select name="asset"><option>GNOT</option><option>BUBBLE</option></select></label><label>Amount in base units<input name="amount" inputMode="numeric" defaultValue="20000000" required /></label></div>
      <label>Solana recipient<input name="recipient" placeholder="Base58 wallet address" required /></label>
      <button className="btn" disabled={busy}>Check bridge route</button>
    </form>
    {error && <p role="status" className="warning">{error}</p>}
    {result && <div className="status-card"><strong>{result.executable ? "Route available" : "Bridge sending unavailable"}</strong><p>{result.reason}</p><p>Fee {result.fee} base units</p></div>}
  </section>;
}

export function DiscoverPanel() {
  const response = useData<{ projects: ProjectView[] }>("/v1/projects");
  const [retry, setRetry] = useState(0);
  const checks = useData<{ deployments: { path: string; live: boolean }[]; checkedAt: number }>("/v1/onyx/deployments?refresh=" + retry);
  const [search, setSearch] = useState("");
  const projects = response?.data?.projects.filter((project) => [project.name, project.category, project.description,project.checkout?.token].join(" ").toLowerCase().includes(search.trim().toLowerCase())) ?? [];
  return <div className="discover-layout">
    <section className="panel">
      <div className="card-bar"><h2>Projects</h2><input aria-label="Search projects" placeholder="Search projects" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
      {projects.length ? <div className="project-list">
        {projects.map((project) => {
          const checkout = project.checkout;
          const path = checkout ? "/buy/"+project.slug+"?widget="+encodeURIComponent(checkout.id) : "";
          return <div key={project.id} className="project-list-row">
            <Link href={"/projects/"+project.slug} className="project-name">
              {checkout ? <Coin symbol={tokenName(checkout.token)} size={38}/> : <span className="project-avatar">{project.name.slice(0,2).toUpperCase()}</span>}
              <span><strong>{project.name}</strong><small>{project.category}</small></span>
            </Link>
            {checkout ? <div className="spread"><ShareCheckout path={path}/><Link className="btn-ghost" href={path}>Buy {tokenName(checkout.token)}</Link></div> :
              <Link className="text-link" href={"/projects/"+project.slug}>View →</Link>}
          </div>;
        })}
      </div> : <div className="empty-state"><strong>{response?.data ? "No projects found" : response?.error ? "Discovery unavailable" : "Loading projects…"}</strong>
        {response?.error && <p>{response.error}</p>}
        {response?.data && !search && <Link className="text-link" href="/build/create">Register a project →</Link>}
      </div>}
    </section>
    <section className="panel">
      <div className="card-bar"><h2>Onyx deployments</h2><span className="network-badge"><i /> Testnet</span></div>
      {!checks && <p className="muted">Checking Onyx…</p>}
      {checks?.data && <small className="muted">Last checked {new Date(checks.data.checkedAt).toLocaleTimeString()}</small>}
      {(checks?.error || checks?.data?.deployments.some((d) => !d.live)) && <p className="warning">Some Onyx reads are unavailable. <button className="text-link" onClick={() => setRetry(retry + 1)}>Retry</button></p>}
      <ul className="stack-list">{checks?.data?.deployments.map((item) => <li key={item.path}>
        <span>{item.path.split("/").at(-1)}</span><span className={item.live ? "ok" : "warning"}>{item.live ? "Reachable" : "Unverified"}</span>
      </li>)}</ul>
    </section>
  </div>;
}

export function PortfolioPanel() {
  const [address, setAddress] = useState("");
  const session = useData<{ session: { address: string } | null }>("/v1/auth/session");
  const wallet = address || session?.data?.session?.address;
  const portfolio = useData<{ assets: { symbol: string; balance: string | null; decimals: number }[] }>(wallet ? `/v1/portfolio/${encodeURIComponent(wallet)}` : null);
  return <section className="panel form-panel">
    <h2>Onyx balances</h2>
    <form action={(data) => setAddress(String(data.get("wallet") ?? "").trim())}>
      <label>Wallet address<input name="wallet" placeholder="g1…" defaultValue={wallet} required /></label>
      <button className="btn">Read balances</button>
    </form>
    {portfolio?.error && <p className="warning">{portfolio.error}</p>}
    {wallet && !portfolio && <p role="status" className="muted">Reading wallet balances…</p>}
    <dl className="details">{portfolio?.data?.assets.map((asset) => <div key={asset.symbol}>
      <dt>{asset.symbol}</dt>
      <dd>{asset.balance === null ? "Unavailable" : tokenAmount(asset.balance, asset.symbol === "GNOT" ? TOKENS.wugnot : TOKENS[asset.symbol as keyof typeof TOKENS] ?? "")}</dd>
    </div>)}</dl>
  </section>;
}

export function AssistantPanel() {
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  async function ask(data: FormData) {
    setBusy(true);
    try {
      const body = await post<{ reply: string }>("/v1/ai/ask", { question: data.get("question"), facts: [
        "The widget opens signing on VELPORT. Use Widget Studio to generate the embed.",
        "VELPORT quotes GnoSwap on Onyx. The mainnet bridge is read-only.",
      ] });
      setAnswer(body.reply);
    } catch (error) { setAnswer(message(error)); }
    finally { setBusy(false); }
  }
  return <section className="panel form-panel">
    <h2>VELPORT guide</h2>
    <form action={ask}><label>Question<textarea name="question" rows={3} placeholder="How do I embed a purchase widget?" required /></label><button className="btn" disabled={busy}>Ask</button></form>
    {answer && <pre className="output" role="status">{answer}</pre>}
  </section>;
}
