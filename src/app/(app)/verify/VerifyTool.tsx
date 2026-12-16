"use client";
import { useState } from "react";
import { verifyBundle, type VerificationBundle, type VerificationCheck } from "@/lib/core/verification";

export function VerifyTool() {
  const [result, setResult] = useState<{ ok: boolean; checks: VerificationCheck[]; bundle?: VerificationBundle } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onFile(file: File) {
    setError(null);
    setResult(null);
    try {
      if (file.size > 50_000_000) throw new Error("File too large.");
      const bundle = JSON.parse(await file.text()) as VerificationBundle;
      setResult({ ...(await verifyBundle(bundle)), bundle });
    } catch (e) {
      setError(e instanceof SyntaxError ? "That file isn't valid JSON." : (e as Error).message);
    }
  }

  const b = result?.bundle;
  const keyToName = new Map(b?.snapshot?.participants?.map((p) => [p.key, p.username]) ?? []);

  return (
    <div className="stack" style={{ ["--gap" as string]: "20px" }}>
      <label className="card card-pad center" style={{ cursor: "pointer", borderStyle: "dashed" }}>
        <div className="h2">Choose verification file</div>
        <p className="muted small mt-1">…-verification.json, downloaded from a giveaway&apos;s results page</p>
        <input type="file" accept="application/json,.json" className="visually-hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        <span className="btn btn-primary mt-2">Select file</span>
      </label>
      {error ? <div className="alert alert-error" role="alert">{error}</div> : null}
      {result ? (
        <section className="card">
          <div className="card-head">
            <h2 className="h2">{result.ok ? "Verified" : "Verification failed"}</h2>
            <span className={`chip ${result.ok ? "chip-ok" : "chip-out"}`}>{result.checks.filter((c) => c.ok).length}/{result.checks.length} checks passed</span>
          </div>
          <div className="card-body">
            {b?.config ? (
              <p className="mt-0">
                <strong>{b.config.giveawayName}</strong>{b.config.dataSource === "demo" ? " (demo data)" : ""} · drawn {b.record?.drawnAt} ·{" "}
                {b.snapshot?.participantCount?.toLocaleString("en-US")} eligible participants · winner{b.record?.winners.length === 1 ? "" : "s"}:{" "}
                {b.record?.winners.map((k) => "@" + (keyToName.get(k) ?? k)).join(", ")}
              </p>
            ) : null}
            <ul className="list-clean checklist">
              {result.checks.map((c) => (
                <li key={c.label} className={c.ok ? "check-ok" : "check-bad"}>
                  <span>
                    {c.label}
                    {c.detail ? <div className="mono muted">{c.detail}</div> : null}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
      <p className="small muted">
        What this proves: the participant list, rules and winners in the file are exactly the ones fingerprinted at draw
        time (the fingerprints are also printed on the certificate), and every winner was on that list once. The random
        choice itself was made on the server with a cryptographically secure generator.
      </p>
    </div>
  );
}
