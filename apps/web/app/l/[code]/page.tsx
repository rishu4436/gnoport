import { PublicProject } from "../../../src/public-project";

export default async function LinkPage({ params }: { params: Promise<{ code: string }> }) {
  return <PublicProject code={(await params).code} />;
}
