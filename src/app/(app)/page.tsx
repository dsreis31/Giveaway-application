import Link from "next/link";
import { listGiveaways, getDrawResult } from "@/lib/server/giveaways";
import { getConnectedAccount } from "@/lib/server/account";
import { instagramMode } from "@/lib/server/env";
import { Avatar, DemoChip, MediaThumb, Stat, StatusChip, formatDate, mediaLabel } from "@/components/ui";

export default async function Dashboard() {
  const giveaways = listGiveaways();
  const mode = instagramMode();
  const account = getConnectedAccount();
  const drawn = giveaways.filter((g) => g.status === "drawn");
  const entrants = drawn.reduce((n, g) => n + (g.stats?.eligibleParticipants ?? 0), 0);

  return (
    <main className="page">
      <div className="container stack" style={{ ["--gap" as string]: "32px" }}>
        <section className="row-between">
          <div>
            <div className="eyebrow">@{account?.username ?? (mode === "demo" ? "diogoscents · demo" : "not connected")}</div>
            <h1 className="h-display mt-1">Giveaways</h1>
            <p className="lead mt-1">
              Import the comments from a post, set the rules, and draw a winner fairly: one entry per account, chosen
              by the server, with a record anyone can verify.
            </p>
          </div>
          <Link href="/new" className="btn btn-primary btn-lg">New giveaway</Link>
        </section>

        {mode === "live" && !account ? (
          <div className="card card-pad row-between">
            <div>
              <div className="h2">Connect Instagram to begin</div>
              <p className="muted mt-1">Sign in with your Instagram professional account so the app can read comments on your posts.</p>
            </div>
            <Link href="/settings" className="btn btn-accent">Connect Instagram</Link>
          </div>
        ) : null}

        <section className="grid grid-3">
          <Stat label="Giveaways" value={giveaways.length} note={`${drawn.length} drawn`} accent />
          <Stat label="Winners chosen" value={drawn.reduce((n, g) => n + g.rules.winnerCount, 0)} />
          <Stat label="Eligible entries (drawn)" value={entrants} note="One per account" />
        </section>

        <section>
          <div className="row-between mb-2">
            <h2 className="h2">History</h2>
          </div>
          {giveaways.length === 0 ? (
            <div className="card empty">
              <div className="h2">No giveaways yet</div>
              <p className="muted">Your first giveaway will appear here, and every draw is kept permanently.</p>
              <Link href="/new" className="btn btn-primary mt-2">Start a giveaway</Link>
            </div>
          ) : (
            <div className="gw-list">
              {giveaways.map((g) => {
                const draw = g.status === "drawn" ? getDrawResult(g.id) : null;
                const href = g.status === "drawn" ? `/giveaways/${g.id}/results` : `/giveaways/${g.id}`;
                return (
                  <Link key={g.id} href={href} className="card gw-item">
                    <MediaThumb src={g.thumbnailUrl} label={mediaLabel(g.mediaType, g.mediaProductType)} />
                    <div className="gw-main">
                      <div className="row" style={{ gap: 8 }}>
                        <StatusChip status={g.status} />
                        {g.dataSource === "demo" ? <DemoChip /> : null}
                      </div>
                      <div className="gw-title mt-1">{g.name}</div>
                      <div className="gw-caption">{g.caption ?? g.permalink}</div>
                    </div>
                    <div className="gw-side">
                      {draw ? (
                        <div className="row" style={{ gap: 8 }}>
                          <Avatar name={draw.winners[0]?.username ?? "?"} size={28} />
                          <span className="small"><strong>@{draw.winners[0]?.username}</strong>{draw.winners.length > 1 ? ` +${draw.winners.length - 1}` : ""}</span>
                        </div>
                      ) : (
                        <span className="small muted">{g.stats ? `${g.stats.eligibleParticipants.toLocaleString("en-US")} eligible` : "—"}</span>
                      )}
                      <span className="small muted">{formatDate(draw?.drawnAt ?? g.createdAt, false)}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
