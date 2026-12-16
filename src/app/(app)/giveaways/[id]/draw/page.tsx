import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getGiveaway, previewDraw } from "@/lib/server/giveaways";
import { describeRules } from "@/lib/core/rules";
import { DemoChip } from "@/components/ui";
import { DrawStage } from "./DrawStage";

export const metadata = { title: "Draw" };

export default async function DrawPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = getGiveaway(id);
  if (!g) notFound();
  if (g.status === "drawn") redirect(`/giveaways/${id}/results`);
  if (!g.stats) redirect(`/giveaways/${id}`);
  const preview = previewDraw(id);

  return (
    <main className="stage">
      <div className="container">
        <div className="stage-top">
          <div>
            <div className="eyebrow">The draw {g.dataSource === "demo" ? <DemoChip /> : null}</div>
            <h1 className="h1 mt-1">{g.name}</h1>
          </div>
          <Link href={`/giveaways/${id}`} className="btn btn-sm" style={{ color: "var(--ivory)", border: "1px solid rgba(232,224,215,.25)" }}>← Back to rules</Link>
        </div>
        <DrawStage
          giveawayId={id}
          eligibleCount={preview.eligibleCount}
          snapshotHash={preview.snapshotHash}
          names={preview.sample.slice(0, 400)}
          winnerCount={g.rules.winnerCount}
          backupCount={g.rules.backupCount}
          rules={describeRules(g.rules)}
        />
      </div>
    </main>
  );
}
