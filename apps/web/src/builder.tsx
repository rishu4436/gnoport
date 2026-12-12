"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { post } from "./client";
import { message, useData } from "./panels";
import { CopyValue, Demo, SavedLinks, SavedWidget } from "./widget-kit";
import { parseDecimalToBaseUnits } from "@velport/validation";
import { TOKENS, tokenName, type WidgetView } from "./purchase";
import type { ProjectView } from "./public-project";
import { broadcast, walletAccount } from "./wallet";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

interface WalletSession { address: string; chainId: string }
interface Transaction {
  messages: object[];
  networkInfo: { chainId: string; rpcUrl: string };
  generated?: { packagePath: string; estimatedStorageUgnot: string; files: { name: string; body: string }[] };
  commitment?: string;
}

function ActionForm({ children, submit, action }: { children: ReactNode; submit: string; action: (form: FormData) => Promise<void> }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return <form onSubmit={async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError("");
    setBusy(true);
    try { await action(data); }
    catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }}>
    {children}
    <button className="btn" disabled={busy}>{busy ? "Working…" : submit}</button>
    {error && <p className="warning" role="status">{error}</p>}
  </form>;
}

function ProjectForm() {
  const [project, setProject] = useState<ProjectView>();
  return <section className="panel form-panel">
    <h2>Create a project</h2>
    <ActionForm submit="Register project" action={async (data) => {
      const result = await post<{ project: ProjectView }>("/v1/projects", Object.fromEntries(data));
      setProject(result.project);
    }}>
      <div className="grid-2">
        <label>Project name<input name="name" maxLength={80} required placeholder="Your project" /></label>
        <label>Category<select name="category"><option>Infrastructure</option><option>DeFi</option><option>Gaming</option><option>Community</option><option>Other</option></select></label>
      </div>
      <label>Description<textarea name="description" maxLength={600} rows={3} /></label>
      <div className="grid-2">
        <label>Website<input type="url" name="website" placeholder="https://" /></label>
        <label>Visibility<select name="visibility"><option value="public">Public</option><option value="unlisted">Unlisted</option></select></label>
      </div>
    </ActionForm>
    {project && <div className="status-card"><strong>{project.name} registered</strong><p><Link className="text-link" href={`/projects/${project.slug}`}>View project →</Link> · <Link className="text-link" href="/build/widgets">Create a widget →</Link></p></div>}
  </section>;
}

function WalletAction({ section, session }: { section: string; session: WalletSession }) {
  const [tx, setTx] = useState<Transaction>();
  const isToken = section === "token";
  const isLiquidity = section === "liquidity";
  const title = isToken ? "GRC20 token package" : isLiquidity ? "GnoSwap liquidity" : "Campaign commitment";
  return <section className="panel form-panel">
    <div className="card-bar"><h2>{title}</h2><span className="network-badge"><i /> Onyx</span></div>
    <ActionForm submit="Prepare for review" action={async (form) => {
      setTx(undefined);
      const data = Object.fromEntries(form);
      const initialSupply = text(form, "initialSupply");
      const draft = {
        name: text(form, "name"), symbol: text(form, "symbol"), packageName: text(form, "packageName"),
        decimals: Number(form.get("decimals")), initialSupply,
        maxSupply: text(form, "maxSupply") || initialSupply,
        mintable: form.has("mintable"), burnable: form.has("burnable"),
        renounceMint: !form.has("mintable"), description: text(form, "description"),
      };
      setTx(await post<Transaction>("/v1/builder/prepare", isToken ? { action: "token", draft } : {
        ...data, action: isLiquidity ? data.action : "campaign", update: form.has("update"),
      }));
    }}>
      {isToken ? <>
        <div className="grid-2"><label>Token name<input name="name" placeholder="Harbor Token" maxLength={64} required /></label><label>Symbol<input name="symbol" placeholder="HBR" maxLength={11} required /></label></div>
        <div className="grid-2"><label>Package name<input name="packageName" pattern="[a-z][a-z0-9_]{0,40}" placeholder="harbor" required /></label><label>Decimals<input name="decimals" type="number" min="0" max="18" defaultValue="6" required /></label></div>
        <div className="grid-2"><label>Initial supply (base units)<input name="initialSupply" inputMode="numeric" pattern="[0-9]+" required /></label><label>Maximum supply (base units)<input name="maxSupply" inputMode="numeric" pattern="[0-9]+" /></label></div>
        <label>Description<textarea name="description" rows={2} /></label>
        <div className="option-row"><label className="check"><input name="mintable" type="checkbox" /> Mintable supply</label><label className="check"><input name="burnable" type="checkbox" /> Burnable</label></div>
      </> : isLiquidity ? <>
        <div className="grid-2"><label>Action<select name="action"><option value="pool">Create pool</option><option value="position">Mint liquidity position</option></select></label><label>Fee tier<select name="fee" defaultValue="3000"><option>100</option><option>500</option><option>3000</option><option>10000</option></select></label></div>
        <label>Token 0<input name="token0" placeholder="First token key in alphabetical order" required /></label><label>Token 1<input name="token1" placeholder="Second token key in alphabetical order" required /></label>
        <label>Initial sqrt price X96 (pool creation)<input name="sqrtPriceX96" inputMode="numeric" defaultValue="79228162514264337593543950336" /></label>
        <details><summary>Position amounts and tick range</summary>
          <div className="grid-2"><label>Lower tick<input name="tickLower" type="number" defaultValue="-600" /></label><label>Upper tick<input name="tickUpper" type="number" defaultValue="600" /></label></div>
          <div className="grid-2"><label>Token 0 amount<input name="amount0" inputMode="numeric" /></label><label>Token 1 amount<input name="amount1" inputMode="numeric" /></label></div>
          <div className="grid-2"><label>Token 0 minimum<input name="minimum0" inputMode="numeric" /></label><label>Token 1 minimum<input name="minimum1" inputMode="numeric" /></label></div>
        </details>
      </> : <>
        <label>Campaign ID<input name="id" minLength={2} maxLength={64} pattern="[a-z0-9][a-z0-9_\-]{1,63}" required /></label>
        <label>Off-chain configuration<textarea name="configuration" rows={5} maxLength={4000} required placeholder="Widget, link, or campaign configuration" /></label>
        <label className="check"><input name="update" type="checkbox" /> Update a campaign this wallet owns</label>
      </>}
    </ActionForm>
    {tx && <div className="status-card">
      <strong>Transaction prepared for {session.chainId}</strong>
      {tx.generated && <><p className="break">{tx.generated.packagePath} · Estimated storage {tx.generated.estimatedStorageUgnot} ugnot</p>
        <details><summary>View generated source</summary>{tx.generated.files.map((file) => <div key={file.name}><h3>{file.name}</h3><CopyValue value={file.body} label="Copy source" /></div>)}</details></>}
      {tx.commitment && <CopyValue value={tx.commitment} label="Copy commitment" />}
      <LaunchApproval transaction={tx} session={session} memo={`VELPORT ${section}`} />
    </div>}
  </section>;
}

function LaunchApproval({ transaction, session, memo }: { transaction: Transaction; session: WalletSession; memo: string }) {
  const [state, setState] = useState("");
  const [hash, setHash] = useState("");
  const [busy, setBusy] = useState(false);
  return <div className="status-card">
    <strong>{transaction.messages.length} Onyx call{transaction.messages.length === 1 ? "" : "s"} prepared</strong>
    <details><summary>Review calls</summary><pre className="output">{JSON.stringify(transaction.messages, null, 2)}</pre></details>
    {hash ? <a className="text-link" href={`https://gnoscan.io/transactions/details?chainId=onyx-1&txhash=${hash}`} target="_blank" rel="noreferrer">View submitted transaction →</a>
      : <button className="btn" disabled={busy} onClick={() => {
          setBusy(true);
          setState("");
          void (async () => {
            if (await walletAccount(true) !== session.address) throw new Error("Connect the signed-in wallet in Adena.");
            setHash(await broadcast({ messages: transaction.messages, networkInfo: transaction.networkInfo, memo }));
          })().catch((error: unknown) => setState(message(error))).finally(() => setBusy(false));
        }}>{busy ? "Waiting for Adena…" : "Sign in Adena"}</button>}
    {state && <p className="warning" role="status">{state}</p>}
  </div>;
}

function Distribution({ session }: { session?: WalletSession | null }) {
  const [preview, setPreview] = useState<{ rows: { address: string; amount: string; vested: string }[] }>();
  const [plan, setPlan] = useState<Record<string, FormDataEntryValue>>();
  const [transfer, setTransfer] = useState<Transaction>();
  return <section className="panel form-panel">
    <h2>Distribution planner</h2><p className="muted">Preview vesting schedules or prepare an immediate token transfer batch on Onyx.</p>
    <ActionForm submit="Preview schedule" action={async (form) => {
      setPreview(undefined);
      setTransfer(undefined);
      const draft = Object.fromEntries(form);
      setPreview(await post("/v1/distribution/preview", draft));
      setPlan(draft);
    }}>
      <label>Total allocation (base units)<input name="supply" inputMode="numeric" required /></label>
      <div className="grid-3">
        <label>Duration in days<input type="number" name="days" min="1" defaultValue="365" required /></label>
        <label>Cliff in days<input type="number" name="cliff" min="0" defaultValue="90" required /></label>
        <label>Elapsed days<input type="number" name="elapsed" min="0" defaultValue="90" required /></label>
      </div>
      <label>Recipients<textarea name="allocations" placeholder="One wallet address,base units per line" rows={4} required /></label>
    </ActionForm>
    {preview && <CopyValue value={["wallet,allocation,vested", ...preview.rows.map((row) => `${row.address},${row.amount},${row.vested}`)].join("\n")} label="Copy allocation CSV" />}
    {preview && plan && (session
      ? <ActionForm submit="Prepare immediate transfers" action={async (form) => {
          setTransfer(await post<Transaction>("/v1/builder/prepare", { ...plan, token: text(form, "token"), action: "distribution" }));
        }}>
          <label>GRC20 token key<input name="token" placeholder="gno.land/r/…/token.SYMBOL" required /></label>
          <p className="muted">Immediate transfers send the full entered allocations. A vesting preview does not create an escrow.</p>
        </ActionForm>
      : <Link className="text-link" href="/connect">Connect wallet to prepare immediate transfers →</Link>)}
    {transfer && session && <LaunchApproval transaction={transfer} session={session} memo="VELPORT distribution" />}
  </section>;
}

function RegistryPanel({ project, session }: { project: ProjectView; session: WalletSession }) {
  const [transaction, setTransaction] = useState<Transaction>();
  return <section className="panel form-panel">
    <h2>On-chain project registry</h2>
    <p className="muted">Record a commitment to the public project metadata on Onyx.</p>
    <ActionForm submit="Prepare project registration" action={async (form) => {
      setTransaction(undefined);
      setTransaction(await post<Transaction>("/v1/builder/prepare", {
        action: "registry", projectId: project.id, tokenPath: text(form, "tokenPath"), update: form.has("update"),
      }));
    }}>
      <label>Token realm path (optional)<input name="tokenPath" placeholder="gno.land/r/…/token" /></label>
      <label className="check"><input name="update" type="checkbox" /> Update an existing registry entry</label>
    </ActionForm>
    {transaction && <LaunchApproval transaction={transaction} session={session} memo="VELPORT registry" />}
  </section>;
}

function ProjectTools({ project, section }: { project: ProjectView; section: string }) {
  const [generated, setGenerated] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [teamError, setTeamError] = useState("");
  const widgets = useData<{ widgets: WidgetView[] }>(section === "links" || section === "widgets" ? `/v1/projects/${project.id}/widgets?view=${refresh}` : null);
  const team = useData<{ members: { address: string; role: string }[] }>(section === "team" ? `/v1/projects/${project.id}/team?view=${refresh}` : null);
  const analytics = useData<{ events: number; confirmedAttributed: number }>(section === "analytics" ? `/v1/analytics/projects/${project.id}` : null);
  const notices = useData<{ notifications: { id: string; kind: string; body: string; at: string }[] }>(["activity", "analytics"].includes(section) ? `/v1/notifications?projectId=${project.id}` : null);
  const developers = useData<{ keys: { id: string }[]; webhooks: { id: string; url: string }[] }>(section === "developers" ? `/v1/projects/${project.id}/developers?view=${refresh}` : null);
  const refreshList = () => setRefresh(refresh + 1);
  return <>
    {section === "widgets" && <section className="panel form-panel">
      <h2>Create a purchase widget</h2>
      <p className="muted">Use the token keys and fee tier of an existing GnoSwap pool. Your buyers can change the amount while the pair stays fixed.</p>
      <ActionForm submit="Save widget" action={async (form) => {
        await post("/v1/widgets", {
          ...Object.fromEntries(form), projectId: project.id, fee: Number(form.get("fee")), slippageBps: Number(form.get("slippageBps")),
          origins: text(form, "origins").split(/\s+/).filter(Boolean), wrapNative: form.has("wrapNative"),
        });
        refreshList();
      }}>
        <label>Widget name<input maxLength={80} name="name" defaultValue="Purchase widget" required /></label>
        <label>Input token key<input name="inputToken" defaultValue={TOKENS.wugnot} required /></label>
        <label>Output token key<input name="outputToken" placeholder={TOKENS.VPTS} required /></label>
        <div className="grid-2"><label>Fee tier<select name="fee" defaultValue="3000"><option>100</option><option>500</option><option>3000</option><option>10000</option></select></label>
          <label>Slippage (basis points)<input type="number" name="slippageBps" min="0" max="1000" defaultValue="50" required /></label></div>
        <label>Accent color<select name="primaryColor"><option value="#bda8ff">Iris</option><option value="#85edc3">Mint</option><option value="#94ceff">Sky</option><option value="#ffb999">Peach</option></select></label>
        <label>Allowed websites · one HTTPS origin per line, blank for hosted links<textarea name="origins" rows={2} placeholder="https://your-project.com" /></label>
        <label className="check"><input type="checkbox" name="wrapNative" defaultChecked /> Wrap native GNOT</label>
      </ActionForm>
    </section>}
    {section === "widgets" && widgets?.data?.widgets.map((widget) =>
      <SavedWidget widget={widget} slug={project.slug} refresh={refreshList} key={widget.id} />)}
    {section === "links" && <section className="panel form-panel">
      <h2>Share a purchase link</h2>
      {widgets?.data?.widgets.length ? <ActionForm submit="Create link" action={async (form) => {
        const widget = widgets.data?.widgets.find((item) => item.id === text(form, "widgetId"));
        if (!widget) throw new Error("Select a widget.");
        const decimals = widget.inputDecimals ?? (Object.values(TOKENS).some((value) => value === widget.inputToken) ? 6 : 0);
        const amount = text(form, "amount") ? parseDecimalToBaseUnits(text(form, "amount"), decimals) : "";
        const { path } = await post<{ path: string }>("/v1/links", { ...Object.fromEntries(form), amount, projectId: project.id });
        refreshList();
        setGenerated(location.origin + path);
      }}>
        <label>Widget<select name="widgetId">{widgets.data.widgets.map((widget) => <option key={widget.id} value={widget.id} disabled={widget.paused}>{widget.name} · {widget.wrapNative ? "GNOT" : tokenName(widget.inputToken)} → {tokenName(widget.outputToken)} {widget.paused ? "(paused)" : ""}</option>)}</select></label>
        <div className="grid-2"><label>Fixed pay amount (optional)<input name="amount" inputMode="decimal" placeholder="0.1" /></label><label>Referral tag (optional)<input name="referral" maxLength={100} /></label></div>
      </ActionForm> : <p className="muted">Create a widget in <Link className="text-link" href="/build/widgets">Widget Studio</Link> before creating a link.</p>}
      {generated && <a className="text-link" href={generated}>Open new link →</a>}
      <SavedLinks project={project.id} refresh={refresh} />
    </section>}
    {section === "team" && <section className="panel form-panel">
      <h2>Project team</h2>
      <ul className="stack-list">{team?.data?.members.map((member) => <li key={member.address}><span className="break">{member.address}</span><span className="subtle-badge">{member.role}</span>
        {member.role !== "owner" && <button className="btn-ghost" onClick={() => {
          setTeamError("");
          void post("/v1/projects/" + project.id + "/team", { address: member.address, remove: true })
            .then(refreshList).catch((error) => setTeamError(message(error)));
        }}>Remove</button>}</li>)}</ul>
      {teamError && <p className="warning">{teamError}</p>}
      <ActionForm submit="Save member" action={async (form) => { await post(`/v1/projects/${project.id}/team`, Object.fromEntries(form)); refreshList(); }}>
        <div className="grid-2"><label>Wallet address<input name="address" placeholder="g1…" required /></label><label>Role<select name="role"><option>editor</option><option>admin</option><option>analytics</option><option>developer</option></select></label></div>
      </ActionForm>
    </section>}
    {section === "developers" && <section className="panel form-panel">
      <h2>API keys and webhooks</h2>
      <ActionForm submit="Issue analytics API key" action={async () => {
        const { key } = await post<{ key: { secret: string } }>(`/v1/projects/${project.id}/keys`);
        setGenerated(key.secret);
        refreshList();
      }}><p className="muted">Keys grant read-only access to this project’s analytics.</p></ActionForm>
      {generated && <CopyValue value={generated} label="Copy API key" />}
      <ul className="stack-list">{developers?.data?.keys.map((key) => <li key={key.id}><span>{key.id}</span><button className="btn-ghost" onClick={() => {
        void post(`/v1/projects/${project.id}/keys/${key.id}/revoke`).then(refreshList).catch((failure) => setGenerated(message(failure)));
      }}>Revoke</button></li>)}</ul>
      <ActionForm submit="Register webhook" action={async (form) => { await post("/v1/webhooks", { projectId: project.id, url: form.get("url") }); refreshList(); }}>
        <label>Webhook endpoint<input name="url" type="url" placeholder="https://example.com/webhooks" required /></label>
      </ActionForm>
      <ul className="stack-list">{developers?.data?.webhooks.map((hook) => <li key={hook.id}><span className="break">{hook.url}</span></li>)}</ul>
    </section>}
    {section === "analytics" && <div className="grid-2">
      <div className="panel metric"><span>Confirmed purchases</span><strong>{analytics?.data?.confirmedAttributed ?? "—"}</strong></div>
      <div className="panel metric"><span>Tracked link events</span><strong>{analytics?.data?.events ?? "—"}</strong></div>
    </div>}
    {["analytics", "activity"].includes(section) && <section className="panel">
      <h2>Purchase activity</h2>
      {notices?.data?.notifications.length ? <ul className="stack-list">{notices.data.notifications.map((notice) => {
        const record = JSON.parse(notice.body) as { hash?: string; chainId?: string };
        return <li key={notice.id}><span><strong>Purchase confirmed</strong><small>{new Date(notice.at).toLocaleString()}</small></span>{record.hash && <a className="text-link" target="_blank" rel="noreferrer" href={`https://gnoscan.io/transactions/details?chainId=${encodeURIComponent(record.chainId ?? "onyx-1")}&txhash=${encodeURIComponent(record.hash)}`}>View transaction →</a>}</li>;
      })}</ul> : <p className="muted">{notices?.error || "Confirmed purchases will appear here."}</p>}
    </section>}
    {[widgets?.error, team?.error, analytics?.error, developers?.error].filter(Boolean).map((error) => <p className="warning" key={error}>{error}</p>)}
  </>;
}

export function BuilderPanel({ section }: { section: string }) {
  const session = useData<{ session: WalletSession | null }>("/v1/auth/session");
  const current = session?.data?.session;
  const projects = useData<{ projects: ProjectView[] }>(current ? "/v1/me/projects" : null);
  const [selected, setSelected] = useState("");
  const [logout, setLogout] = useState("");
  const project = projects?.data?.projects.find((item) => item.id === selected) ?? projects?.data?.projects[0];
  if (section === "distribution") return <Distribution session={current} />;
  if (!session) return <p role="status" className="muted">Checking wallet session…</p>;
  if (session.error) return <p className="warning" role="status">{session.error}</p>;
  if (!current && ["widgets", "links"].includes(section)) return <Demo studio links={section === "links"} />;
  if (!current) return <section className="panel empty-state"><h2>Connect your builder wallet</h2><p>Your projects and settings are tied to your verified Adena wallet.</p><Link className="btn" href="/connect">Connect wallet →</Link></section>;
  if (section === "settings") return <section className="panel form-panel"><h2>Wallet session</h2><dl className="details"><div><dt>Account</dt><dd className="break">{current.address}</dd></div><div><dt>Chain</dt><dd>{current.chainId}</dd></div></dl>
    <button className="btn-ghost" onClick={() => void post("/v1/auth/logout").then(() => location.assign("/")).catch((error) => setLogout(message(error)))}>Sign out</button>
    {logout && <p className="warning">{logout}</p>}
  </section>;
  if (section === "create") return <ProjectForm />;
  if (["token", "liquidity", "campaigns"].includes(section)) return <WalletAction section={section} session={current} />;
  if (section === "launch") return <div className="stack"><div className="grid-3">
    <Link className="panel project-card" href="/build/token"><h2>Create a token</h2><p>Prepare a GRC20 package for your namespace.</p><span>Token Studio →</span></Link>
    <Link className="panel project-card" href="/build/liquidity"><h2>Add liquidity</h2><p>Create a GnoSwap pool or mint a position.</p><span>Liquidity →</span></Link>
    <Link className="panel project-card" href="/build/widgets"><h2>Enable purchases</h2><p>Set up your hosted purchase page and embed.</p><span>Widget Studio →</span></Link>
  </div>
    {project && <><label className="project-select">Project<select value={project.id} onChange={(event) => setSelected(event.target.value)}>
      {projects?.data?.projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label><RegistryPanel key={project.id} project={project} session={current} /></>}
  </div>;
  if (projects?.error) return <p className="warning">{projects.error}</p>;
  if (!projects) return <p className="muted">Loading your projects…</p>;
  if (!project) return <section className="panel empty-state"><h2>Start with a project</h2><p>Register a project to create its widgets, links, and team.</p><Link className="btn" href="/build/create">Create a project →</Link></section>;
  if (section === "overview") return <div className="grid-3">
    {projects.data?.projects.map((item) => <article className="panel project-card" key={item.id}>
      <span className="project-avatar">{item.name.slice(0, 2).toUpperCase()}</span><h2>{item.name}</h2><p>{item.description || item.category}</p><Link className="text-link" href={`/projects/${item.slug}`}>View project →</Link>
    </article>)}
    <Link className="panel project-card" href="/build/create"><h2>New project</h2><p>Register another project on Onyx.</p><span>Create project →</span></Link>
  </div>;
  return <div className="stack">
    <label className="project-select">Project<select value={project.id} onChange={(event) => setSelected(event.target.value)}>
      {projects.data?.projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
    <ProjectTools key={`${section}:${project.id}`} project={project} section={section} />
  </div>;
}
