import Link from "next/link";
import { CopyValue } from "../../src/widget-kit";

const sample = '<script defer src="https://velport-production.up.railway.app/sdk/v1/velport.js"\n  data-widget-id="YOUR_WIDGET_ID"\n  data-mode="inline"></script>';

export default function DocsPage() {
  return <div className="page">
    <div className="workspace-heading"><span className="eyebrow">Developers · Onyx testnet</span><h1>Embed token checkout</h1><p className="lede">Use your existing GnoSwap pool. Buyers approve their own swaps through Adena.</p></div>
    <div className="grid-2">
      <section className="panel form-panel"><h2>Set up your project</h2>
        <ol className="docs-steps">
          <li>Choose a placement in <Link className="text-link" href="/build/widgets">Widget Studio</Link>. Add your token logo, banner and accent color. Use Test to preview a quote before signing in.</li>
          <li>Connect Adena and register your project. Paste your GRC20 key including its symbol, choose a fixed fee tier or Auto for the highest quoted output, then set a slippage limit. Enable wrapping for native GNOT.</li>
          <li>Optionally enable mainnet bridge estimates for GNOT and BUBBLE. Buyers can check transfer limits and open the official bridge separately.</li>
          <li>Add each exact website origin, such as <code>https://shop.example.com</code>. Omit paths and trailing slashes. Save the widget.</li>
          <li>Copy your snippet into the page body or share the hosted buy link. Test a small purchase on Onyx.</li>
        </ol>
        <div className="actions"><Link className="btn" href="/build/widgets">Widget Studio →</Link><Link className="btn-ghost" href="/buy/vpts-onyx">Try VPTS ↗</Link></div>
      </section>
      <section className="panel form-panel"><h2>One script tag</h2>
        <p className="muted">Replace YOUR_WIDGET_ID with the ID in your saved snippet. Choose <code>inline</code> to place the form here or <code>floating</code> for a corner button.</p>
        <CopyValue value={sample} label="Copy template" />
        <p className="muted">If your site uses a content security policy, allow the VELPORT origin for scripts and frames. For local testing, add the exact localhost or 127.0.0.1 origin including the port.</p>
      </section>
      <section className="panel form-panel"><h2>Listen for changes</h2>
        <CopyValue value={'window.addEventListener("velport", ({ detail }) => {\n  const { type, widgetId } = detail\n  console.log(widgetId, type)\n})'} label="Copy listener" />
        <p className="muted">Use events for the interface. Before fulfilling an order, verify the chain transaction independently. Browser events can be forged.</p>
        <a className="text-link" href="https://github.com/rishu4436/gnoport/blob/velport-onyx-pilot/docs/SDK.md">Full SDK reference →</a>
      </section>
      <section className="panel form-panel"><h2>Track purchases</h2>
        <p className="muted">After publishing, open your site and select Check installation in Widget Studio. Compare hosted links and embeds in <Link className="text-link" href="/build/analytics">Campaign results</Link>. Volume uses the input tokens from confirmed purchases. Keep project API keys on your server.</p>
        <pre className="output">GET /api/v1/analytics/projects/PROJECT_ID{"\n"}Authorization: Bearer PROJECT_API_KEY</pre>
        <Link className="text-link" href="/build/developers">Developer settings →</Link>
        <h3>Buyer rewards</h3>
        <p className="muted">Buyers can <Link className="text-link" href="/app/rewards">join the Onyx points season</Link> before swapping. A personal invite code is optional at enrollment. Campaign tags only describe placements and never allocate points.</p>
      </section>
    </div>
  </div>;
}
