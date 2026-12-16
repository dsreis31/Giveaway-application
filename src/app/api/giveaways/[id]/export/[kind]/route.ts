import { api, download } from "@/lib/server/api";
import { getDrawResult, getGiveaway, getVerificationBundle, listParticipants, UserError } from "@/lib/server/giveaways";
import { toCsv } from "@/lib/core/csv";
import { describeRules } from "@/lib/core/rules";

type Ctx = { params: Promise<{ id: string; kind: string }> };

export const GET = api<Ctx>(async (_req, { params }) => {
  const { id, kind } = await params;
  const g = getGiveaway(id);
  if (!g) throw new UserError("Giveaway not found.", 404);
  const base = `${g.name}-${g.id.slice(0, 8)}${g.dataSource === "demo" ? "-DEMO" : ""}`;

  if (kind === "participants.csv") {
    const draw = getDrawResult(id);
    const role = new Map<string, string>();
    draw?.winners.forEach((w) => role.set(w.key, `Winner #${w.position}`));
    draw?.backups.forEach((b, i) => role.set(b.key, `Backup #${i + 1}`));
    const rows = listParticipants(id).map((p) => [
      "@" + p.username,
      p.userId ?? "",
      p.commentCount,
      p.eligible ? "Eligible" : "Excluded",
      p.exclusions.map((e) => e.message).join("; "),
      p.representativeText,
      p.representativeTimestamp,
      role.get(p.key) ?? "",
    ]);
    return download(
      toCsv(["Username", "Instagram account ID", "Comments", "Status", "Reason", "Entry comment", "Entry comment time (UTC)", "Result"], rows),
      `${base}-participants.csv`,
      "text/csv",
    );
  }

  if (kind === "results.csv") {
    const draw = getDrawResult(id);
    if (!draw) throw new UserError("This giveaway hasn't been drawn yet.", 409);
    const s = g.stats!;
    const rows: unknown[][] = [
      ["Giveaway", g.name],
      ["Data source", g.dataSource === "demo" ? "DEMO DATA (not real Instagram data)" : "Instagram API"],
      ["Post", g.permalink ?? g.mediaId],
      ["Drawn at (UTC)", draw.drawnAt],
      ["Total comments retrieved", s.totalComments],
      ["Unique participants", s.uniqueParticipants],
      ["Eligible participants", draw.eligibleCount],
      ["Excluded participants", s.excludedParticipants],
      ["Duplicate comments removed", s.duplicateCommentsRemoved],
      ...describeRules(g.rules).map((r, i) => [i === 0 ? "Rules" : "", r]),
      ...draw.winners.map((w) => [`Winner #${w.position}`, "@" + w.username, w.entryText]),
      ...draw.backups.map((b, i) => [`Backup #${i + 1}`, "@" + b.username, b.entryText]),
      ["Algorithm", draw.algorithm],
      ["Participant list SHA-256", draw.snapshotHash],
      ["Configuration SHA-256", draw.configHash],
      ["Draw record SHA-256", draw.recordHash],
    ];
    return download(toCsv(["Field", "Value", "Detail"], rows), `${base}-results.csv`, "text/csv");
  }

  if (kind === "verification.json") {
    const bundle = getVerificationBundle(id);
    if (!bundle) throw new UserError("This giveaway hasn't been drawn yet.", 409);
    return download(JSON.stringify(bundle, null, 2), `${base}-verification.json`, "application/json");
  }

  throw new UserError("Unknown export.", 404);
});
