import { PublicProject } from "../../../src/public-project";

export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  return <PublicProject slug={(await params).slug} />;
}
