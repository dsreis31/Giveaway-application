import Link from "next/link";

export default function NotFound() {
  return (
    <main className="stage" style={{ minHeight: "100vh" }}>
      <div className="container">
        <div className="stage-center">
          <div>
            <div className="eyebrow">Not found</div>
            <h1 className="h1 mt-1">This page doesn&apos;t exist</h1>
            <Link href="/" className="btn btn-gold mt-3">Back to giveaways</Link>
          </div>
        </div>
      </div>
    </main>
  );
}
