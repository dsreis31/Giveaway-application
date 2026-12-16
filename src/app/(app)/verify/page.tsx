import { VerifyTool } from "./VerifyTool";

export const metadata = { title: "Verify a draw" };

export default function VerifyPage() {
  return (
    <main className="page">
      <div className="container stack" style={{ ["--gap" as string]: "28px", maxWidth: 820 }}>
        <div>
          <div className="eyebrow">Independent check</div>
          <h1 className="h1 mt-1">Verify a draw</h1>
          <p className="lead mt-1">
            Open a giveaway&apos;s verification file. Your browser recomputes every fingerprint itself (nothing is uploaded)
            and checks that the winners came from the sealed participant list.
          </p>
        </div>
        <VerifyTool />
      </div>
    </main>
  );
}
