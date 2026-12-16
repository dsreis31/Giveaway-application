import Link from "next/link";
import { getConnectedAccount } from "@/lib/server/account";
import { instagramMode } from "@/lib/server/env";
import { NewGiveawayForm } from "./NewGiveawayForm";

export const metadata = { title: "New giveaway" };

export default async function NewGiveawayPage() {
  const mode = instagramMode();
  const account = getConnectedAccount();
  return (
    <main className="page">
      <div className="container stack" style={{ ["--gap" as string]: "28px" }}>
        <div>
          <div className="eyebrow">Step 1 of 4</div>
          <h1 className="h1 mt-1">Choose the giveaway post</h1>
          <p className="lead mt-1">Pick one of your recent posts or Reels, or paste its link. Comments are imported next; nothing is drawn until you press the button.</p>
        </div>
        {mode === "live" && !account ? (
          <div className="card card-pad row-between">
            <p className="mt-0">Connect your Instagram account first.</p>
            <Link href="/settings" className="btn btn-accent">Connect Instagram</Link>
          </div>
        ) : (
          <NewGiveawayForm demo={mode === "demo"} />
        )}
      </div>
    </main>
  );
}
