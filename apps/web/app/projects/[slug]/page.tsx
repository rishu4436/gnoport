export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <div className="page">
      <h1>{slug}</h1>
      <p className="lede">Public project page. A registered badge means the record exists. It is not an investment recommendation or a security audit.</p>
    </div>
  );
}
