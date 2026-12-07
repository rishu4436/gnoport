import { DiscoverPanel } from "../../src/panels";

export default function DiscoverPage() {
  return <div className="page">
    <div className="workspace-heading"><span className="eyebrow">Gno.land ecosystem</span><h1>Discover</h1><p className="lede">Browse registered projects and follow live Onyx deployments.</p></div>
    <DiscoverPanel />
  </div>;
}
