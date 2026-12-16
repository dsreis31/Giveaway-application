import { notFound, redirect } from "next/navigation";
import { getAuditLog, getGiveaway, listParticipants } from "@/lib/server/giveaways";
import { DemoChip, MediaThumb, Stat, StatusChip, Stepper, formatDate, mediaLabel } from "@/components/ui";
import { RulesPanel } from "./RulesPanel";
import { ParticipantsTable } from "./ParticipantsTable";
import { GiveawayActions } from "./GiveawayActions";

export default async function GiveawayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = getGiveaway(id);
  if (!g) notFound();
  if (g.status === "drawn") redirect(`/giveaways/${id}/results`);
  const participants = listParticipants(id);
  const s = g.stats;
  const lastImport = getAuditLog(id).filter((e) => e.event === "comments_imported").pop();
  const warnings: string[] = lastImport?.detail ? JSON.parse(lastImport.detail).warnings ?? [] : [];

  return (
    <main className="page">
      <div className="container stack" style={{ ["--gap" as string]: "28px" }}>
        <section className="row" style={{ gap: 20, alignItems: "flex-start" }}>
          <MediaThumb src={g.thumbnailUrl} label={mediaLabel(g.mediaType, g.mediaProductType)} />
          <div style={{ flex: 1, minWidth: 240 }}>
            <div className="row" style={{ gap: 8 }}>
              <StatusChip status={g.status} />
              {g.dataSource === "demo" ? <DemoChip /> : null}
              <span className="small muted">
                {mediaLabel(g.mediaType, g.mediaProductType)} · {formatDate(g.mediaTimestamp, false)}
                {g.permalink ? (
                  <>
                    {" · "}
                    <a href={g.permalink} target="_blank" rel="noreferrer noopener">View on Instagram ↗</a>
                  </>
                ) : null}
              </span>
            </div>
            <h1 className="h1 mt-1">{g.name}</h1>
            <p className="small muted mt-1">Comments imported {formatDate(g.commentsImportedAt)}</p>
          </div>
          <Stepper current={2} />
        </section>

        {s ? (
          <section className="grid grid-5">
            <Stat label="Comments retrieved" value={s.totalComments} note={g.commentsReportedCount != null ? `Instagram reports ${g.commentsReportedCount.toLocaleString("en-US")}` : undefined} />
            <Stat label="Unique participants" value={s.uniqueParticipants} />
            <Stat label="Eligible" value={s.eligibleParticipants} note="1 entry each" accent />
            <Stat label="Excluded" value={s.excludedParticipants} />
            <Stat label="Duplicates removed" value={s.duplicateCommentsRemoved} note="Extra comments, no extra entries" />
          </section>
        ) : null}

        {warnings.length ? (
          <div className="alert alert-info">
            <strong>Notes from the import:</strong>
            <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          </div>
        ) : null}

        <div className="split">
          <ParticipantsTable giveawayId={id} participants={participants} />
          <div className="stack" style={{ position: "sticky", top: 88 }}>
            <RulesPanel giveawayId={id} rules={g.rules} eligible={s?.eligibleParticipants ?? 0} />
            <GiveawayActions giveawayId={id} />
          </div>
        </div>
      </div>
    </main>
  );
}
