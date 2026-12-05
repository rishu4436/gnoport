export default function DocsPage() {
  return (
    <div className="page">
      <h1>Documentation</h1>
      <p className="lede">Integration notes live in docs/SDK.md. The widget loader is served at /sdk/v1/velport.js. Financial calls use the same quote and transaction engine as the trading page.</p>
      <pre>{`<script src="http://localhost:3000/sdk/v1/velport.js" defer></script>
<velport-widget project-id="PROJECT_ID" widget-id="WIDGET_ID" theme="dark"></velport-widget>`}</pre>
    </div>
  );
}
