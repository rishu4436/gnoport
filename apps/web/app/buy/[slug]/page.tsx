export default async function BuyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <div className="page">
      <h1>Buy {slug}</h1>
      <p className="lede">Hosted purchase page. Quotes are requested from the API. An empty liquidity route stays disabled.</p>
    </div>
  );
}
