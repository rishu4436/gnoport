import Link from "next/link";

export default function DocsPage() {
  return <div className="page">
    <div className="workspace-heading"><span className="eyebrow">Integration</span><h1>Documentation</h1><p className="lede">Add an Onyx purchase flow to your project.</p></div>
    <div className="grid-2">
      <section className="panel form-panel"><h2>Embed a widget</h2>
        <ol className="docs-steps">
          <li><Link className="text-link" href="/connect">Connect Adena</Link> and register your project.</li>
          <li>Choose a token pair and add your site origin in <Link className="text-link" href="/build/widgets">Widget Studio</Link>.</li>
          <li>Copy the generated snippet into your site. Open a quote, review it in VELPORT, and sign with your wallet.</li>
        </ol>
      </section>
      <section className="panel form-panel"><h2>Track purchases</h2>
        <p className="muted">Project Analytics shows chain-confirmed purchases. Developer keys can read a single project’s analytics.</p>
        <pre className="output">GET /api/v1/analytics/projects/PROJECT_ID{"\n"}Authorization: Bearer PROJECT_API_KEY</pre>
        <Link className="text-link" href="/build/developers">Developer settings →</Link>
      </section>
    </div>
  </div>;
}
