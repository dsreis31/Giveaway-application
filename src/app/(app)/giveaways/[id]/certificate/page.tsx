import { notFound, redirect } from "next/navigation";
import { getDrawResult, getGiveaway } from "@/lib/server/giveaways";
import { describeRules } from "@/lib/core/rules";
import { PrintButton } from "./PrintButton";

export const metadata = { title: "Certificate" };

/** Printable results certificate ("Save as PDF" from the print dialog). Contains no tokens or private data. */
export default async function CertificatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = getGiveaway(id);
  if (!g) notFound();
  const draw = getDrawResult(id);
  if (!draw) redirect(`/giveaways/${id}`);
  const s = g.stats!;
  const demo = g.dataSource === "demo";

  return (
    <main className="page">
      <div className="container">
        <div className="row no-print mb-3" style={{ justifyContent: "center" }}>
          <PrintButton />
          <a className="btn btn-ghost" href={`/giveaways/${id}/results`}>Back to results</a>
        </div>
        <article className="cert">
          {demo ? <div className="cert-demo">DEMO · NOT REAL</div> : null}
          <header className="cert-head">
            <div className="cert-brand">DIOGOSCENTS</div>
            <div className="eyebrow mt-1">Giveaway results certificate</div>
            <h1 className="cert-title">{g.name}</h1>
            <p className="muted mt-0">Drawn {new Date(draw.drawnAt).toUTCString()}</p>
            {demo ? <p className="chip chip-demo">Demo data — not a real Instagram giveaway</p> : null}
          </header>
          <hr className="gold-rule" />
          <section className="center">
            <div className="eyebrow">{draw.winners.length > 1 ? "Winners" : "Winner"}</div>
            {draw.winners.map((w) => (
              <div key={w.key} className="serif" style={{ fontSize: "2.4rem", lineHeight: 1.2 }}>@{w.username}</div>
            ))}
            {draw.backups.length ? (
              <p className="mt-2 small">
                <span className="muted">Backups, in order: </span>
                {draw.backups.map((b) => "@" + b.username).join(" · ")}
              </p>
            ) : null}
          </section>
          <hr className="gold-rule" />
          <dl>
            <dt>Instagram post</dt><dd style={{ overflowWrap: "anywhere" }}>{g.permalink ?? g.mediaId}</dd>
            <dt>Host</dt><dd>@{g.hostUsername}</dd>
            <dt>Data source</dt><dd>{demo ? "Demo data (sample)" : "Official Instagram API"}</dd>
            <dt>Comments retrieved</dt><dd>{s.totalComments.toLocaleString("en-US")}</dd>
            <dt>Unique participants</dt><dd>{s.uniqueParticipants.toLocaleString("en-US")}</dd>
            <dt>Eligible participants</dt><dd>{draw.eligibleCount.toLocaleString("en-US")} (one entry each)</dd>
            <dt>Excluded participants</dt><dd>{s.excludedParticipants.toLocaleString("en-US")}</dd>
            <dt>Rules</dt><dd><ul style={{ margin: 0, paddingLeft: 18 }}>{describeRules(g.rules).map((r) => <li key={r}>{r}</li>)}</ul></dd>
            <dt>Selection method</dt><dd>{draw.algorithm}, run on the server; each eligible account had an equal chance.</dd>
          </dl>
          <hr className="divider" />
          <div className="eyebrow mb-1">Verification record</div>
          <dl className="small">
            <dt>Participant list SHA-256</dt><dd className="mono">{draw.snapshotHash}</dd>
            <dt>Configuration SHA-256</dt><dd className="mono">{draw.configHash}</dd>
            <dt>Draw record SHA-256</dt><dd className="mono">{draw.recordHash}</dd>
            <dt>Winning identifiers</dt><dd className="mono">{draw.winners.map((w) => w.key).join(", ")}</dd>
            <dt>Backup identifiers</dt><dd className="mono">{draw.backups.map((b) => b.key).join(", ") || "—"}</dd>
          </dl>
          <p className="small muted mt-2">
            The verification file for this giveaway reproduces all three fingerprints. Changing a single participant,
            rule or winner changes them, so the list can be shown to have been unchanged since the draw.
          </p>
        </article>
      </div>
    </main>
  );
}
