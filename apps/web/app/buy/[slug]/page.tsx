import { PublicProject } from "../../../src/public-project";

export default async function BuyPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ widget?: string | string[] }>;
}) {
  const [{ slug }, { widget }] = await Promise.all([params, searchParams]);
  return <PublicProject slug={slug} widgetId={typeof widget === "string" ? widget : undefined} buy />;
}
