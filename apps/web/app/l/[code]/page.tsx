export default async function LinkPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <div className="page">
      <h1>Purchase link</h1>
      <p className="lede">Link {code} opens a review. It does not submit a transaction until you sign in your wallet.</p>
    </div>
  );
}
