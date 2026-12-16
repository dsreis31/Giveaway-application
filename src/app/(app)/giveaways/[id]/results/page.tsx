import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getDrawResult, getGiveaway, listParticipants } from "@/lib/server/giveaways";
import { describeRules } from "@/lib/core/rules";
import { Avatar, DemoChip, MediaThumb, Stat, Stepper, formatDate, mediaLabel } from "@/components/ui";
import { ParticipantsTable } from "../ParticipantsTable";

export const metadata = { title: "Results" };

export default async function ResultsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = getGiveaway(id);
  if (!g) notFound();
  const draw = getDrawResult(id);
  if (!draw) redirect(`/giveaways/${id}`);
  const s = g.stats!;

  return (
    <main className="page">
      <div className="container stack" style={{ ["--gap" as string]: "28px" }}>
        <section className="row" style={{ gap: 20, alignItems: "flex-start" }}>
          <MediaThumb src={g.thumbnailUrl} label={mediaLabel(g.mediaType, g.mediaProductType)} />
          <div style={{ flex: 1, minWidth: 240 }}>
            <div className="row" style={{ gap: 8 }}>
              <span className="chip chip-teal">Drawn</span>
              {g.dataSource === "demo" ? <DemoChip /> : null}
              <span className="small muted">{formatDate(draw.drawnAt)}</span>
            </div>
            <h1 className="h1 mt-1">{g.name}</h1>
            {g.permalink ? <a className="small break" href={g.permalink} target="_blank" rel="noreferrer noopener">{g.permalink}</a> : null}
          </div>
          <Stepper current={4} />
        </section>

        <section className="card card-dark card-pad">
          <div className="grid grid-2" style={{ alignItems: "start", gap: 32 }}>
            <div>
              <div className="eyebrow">{draw.winners.length > 1 ? "Winners" : "Winner"}</div>
              <ul className="list-clean stack mt-2" style={{ ["--gap" as string]: "18px" }}>
                {draw.winners.map((w) => (
                  <li key={w.key} className="row" style={{ gap: 16, flexWrap: "nowrap", alignItems: "flex-start" }}>
                    <Avatar name={w.username} size={56} />
                    <div style={{ minWidth: 0 }}>
                      <div className="serif" style={{ fontSize: "2rem", lineHeight: 1.1, overflowWrap: "anywhere" }}>@{w.username}</div>
                      <div className="small muted" style={{ overflowWrap: "anywhere" }}>“{w.entryText}”</div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <div className="eyebrow">Backup winners (in order)</div>
              {draw.backups.length ? (
                <ol className="stack mt-2" style={{ ["--gap" as string]: "12px", paddingLeft: 20 }}>
                  {draw.backups.map((b) => (
                    <li key={b.key}>
                      <strong>@{b.username}</strong>
                      <div className="small muted" style={{ overflowWrap: "anywhere" }}>“{b.entryText}”</div>
                    </li>
                  ))}
                </ol>
              ) : <p className="muted mt-2">None requested.</p>}
              <p className="small muted mt-3">If a winner doesn&apos;t respond or isn&apos;t eligible, contact backup #1, then #2, in this order.</p>
            </div>
          </div>
        </section>

        <section className="grid grid-5">
          <Stat label="Comments retrieved" value={s.totalComments} />
          <Stat label="Unique participants" value={s.uniqueParticipants} />
          <Stat label="Eligible" value={draw.eligibleCount} accent />
          <Stat label="Excluded" value={s.excludedParticipants} />
          <Stat label="Duplicates removed" value={s.duplicateCommentsRemoved} />
        </section>

        <div className="grid grid-2" style={{ alignItems: "start" }}>
          <section className="card card-pad">
            <h2 className="h3 mb-2">Rules applied</h2>
            <ul className="list-clean checklist">{describeRules(g.rules).map((r) => <li key={r} className="check-ok">{r}</li>)}</ul>
          </section>
          <section className="card card-pad">
            <h2 className="h3 mb-2">Draw record</h2>
            <dl className="stack small" style={{ ["--gap" as string]: "10px", margin: 0 }}>
              <div><dt className="muted">Drawn at</dt><dd style={{ margin: 0 }}>{draw.drawnAt}</dd></div>
              <div><dt className="muted">Algorithm</dt><dd style={{ margin: 0 }}>{draw.algorithm}</dd></div>
              <div><dt className="muted">Participant list SHA-256</dt><dd className="mono" style={{ margin: 0 }}>{draw.snapshotHash}</dd></div>
              <div><dt className="muted">Configuration SHA-256</dt><dd className="mono" style={{ margin: 0 }}>{draw.configHash}</dd></div>
              <div><dt className="muted">Draw record SHA-256</dt><dd className="mono" style={{ margin: 0 }}>{draw.recordHash}</dd></div>
            </dl>
          </section>
        </div>

        <section className="card card-pad row-between">
          <div>
            <h2 className="h3">Downloads</h2>
            <p className="small muted mt-1">The verification file lets anyone re-check the draw on the Verify page or with <code>npm run verify</code>.</p>
          </div>
          <div className="row">
            <Link className="btn btn-primary btn-sm" href={`/giveaways/${id}/certificate`}>Certificate</Link>
            <a className="btn btn-ghost btn-sm" href={`/api/giveaways/${id}/export/results.csv`}>Results CSV</a>
            <a className="btn btn-ghost btn-sm" href={`/api/giveaways/${id}/export/participants.csv`}>Participants CSV</a>
            <a className="btn btn-ghost btn-sm" href={`/api/giveaways/${id}/export/verification.json`}>Verification file</a>
          </div>
        </section>

        <ParticipantsTable giveawayId={id} participants={listParticipants(id)} title="Participants at the time of the draw" />
      </div>
    </main>
  );
}
