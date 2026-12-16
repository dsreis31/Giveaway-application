"use client";
import { Fragment, useMemo, useState } from "react";
import { Avatar, formatDate } from "@/components/ui";
import type { ParticipantRow } from "@/lib/server/giveaways";

type Filter = "all" | "eligible" | "excluded";
const PAGE = 100;

export function ParticipantsTable({ giveawayId, participants, title = "Participants" }: { giveawayId: string; participants: ParticipantRow[]; title?: string }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, { id: string; text: string; timestamp: string; parentId: string | null }[]>>({});

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase().replace(/^@/, "");
    return participants.filter(
      (p) =>
        (filter === "all" || (filter === "eligible" ? p.eligible : !p.eligible)) &&
        (!needle || p.username.includes(needle) || p.representativeText.toLowerCase().includes(needle)),
    );
  }, [participants, filter, q]);

  const counts = {
    all: participants.length,
    eligible: participants.filter((p) => p.eligible).length,
    excluded: participants.filter((p) => !p.eligible).length,
  };

  async function toggle(p: ParticipantRow) {
    if (open === p.key) return setOpen(null);
    setOpen(p.key);
    if (!comments[p.key]) {
      const res = await fetch(`/api/giveaways/${giveawayId}/comments?participant=${encodeURIComponent(p.key)}`);
      const body = await res.json().catch(() => ({ comments: [] }));
      setComments((c) => ({ ...c, [p.key]: body.comments ?? [] }));
    }
  }

  return (
    <section className="card" style={{ minWidth: 0 }}>
      <div className="card-head">
        <h2 className="h3">{title}</h2>
        <div className="row" style={{ gap: 10 }}>
          <div className="segmented" role="group" aria-label="Filter participants">
            {(["all", "eligible", "excluded"] as Filter[]).map((f) => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => { setFilter(f); setLimit(PAGE); }}>
                {f[0].toUpperCase() + f.slice(1)} <span className="muted">{counts[f].toLocaleString("en-US")}</span>
              </button>
            ))}
          </div>
          <input className="input" style={{ width: 200, height: 38, padding: "6px 12px" }} placeholder="Search @username" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} aria-label="Search participants" />
        </div>
      </div>
      <div className="table-wrap" style={{ maxHeight: 720, overflowY: "auto" }}>
        <table className="table">
          <thead>
            <tr>
              <th>Participant</th>
              <th className="num hide-sm">Comments</th>
              <th className="hide-sm">Entry comment</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((p) => (
              <Fragment key={p.key}>
                <tr onClick={() => toggle(p)} style={{ cursor: "pointer" }} aria-expanded={open === p.key}>
                  <td>
                    <div className="user-cell">
                      <Avatar name={p.username} />
                      <div>
                        <div style={{ fontWeight: 600 }}>@{p.username}</div>
                        <div className="small muted">
                          {formatDate(p.representativeTimestamp, false)}
                          <span className="show-sm"> · {p.commentCount} comment{p.commentCount === 1 ? "" : "s"}</span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="num hide-sm">
                    {p.commentCount}
                    {p.commentCount > 1 ? <div className="small muted">1 entry</div> : null}
                  </td>
                  <td className="hide-sm comment-cell">{p.representativeText || <span className="muted">(no text)</span>}</td>
                  <td>
                    {p.eligible ? (
                      <span className="chip chip-ok">Eligible</span>
                    ) : (
                      <>
                        <span className="chip chip-out">Excluded</span>
                        <div className="small muted mt-1" style={{ maxWidth: 220 }}>{p.exclusions.map((e) => e.message).join(" · ")}</div>
                      </>
                    )}
                  </td>
                </tr>
                {open === p.key ? (
                  <tr>
                    <td colSpan={4} style={{ background: "#f7f3ee" }}>
                      <div className="small muted mb-1">All comments by @{p.username} (kept for the audit record)</div>
                      {!comments[p.key] ? (
                        <div className="small muted">Loading…</div>
                      ) : (
                        <ul className="list-clean stack" style={{ ["--gap" as string]: "6px" }}>
                          {comments[p.key].map((c) => (
                            <li key={c.id} className="small">
                              <span className="muted">{formatDate(c.timestamp)}{c.parentId ? " · reply" : ""}{c.id === p.representativeCommentId ? " · entry comment" : ""} — </span>
                              {c.text}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? <p className="center muted" style={{ padding: 32 }}>No participants match.</p> : null}
      </div>
      {rows.length > limit ? (
        <div className="center" style={{ padding: 16 }}>
          <button className="btn btn-ghost btn-sm" onClick={() => setLimit((l) => l + PAGE)}>Show more ({(rows.length - limit).toLocaleString("en-US")} left)</button>
        </div>
      ) : null}
    </section>
  );
}
