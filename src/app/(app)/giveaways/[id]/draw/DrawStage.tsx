"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Avatar } from "@/components/ui";
import type { DrawResult } from "@/lib/server/giveaways";

const ROW = 72;

/**
 * IMPORTANT: this component never chooses anyone. It asks the server to draw
 * (POST /api/giveaways/:id/draw, crypto.randomInt on the server), receives the
 * result, and only then animates towards the already-chosen winner. The
 * shuffled names in the reel are decoration.
 */
export function DrawStage(props: {
  giveawayId: string;
  eligibleCount: number;
  snapshotHash: string;
  names: string[];
  winnerCount: number;
  backupCount: number;
  rules: string[];
}) {
  const [phase, setPhase] = useState<"idle" | "confirm" | "drawing" | "spinning" | "revealed">("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DrawResult | null>(null);
  const [revealIndex, setRevealIndex] = useState(0);
  const [reel, setReel] = useState<string[]>(props.names.slice(0, 3));
  const trackRef = useRef<HTMLDivElement>(null);
  const tooFew = props.eligibleCount < props.winnerCount;

  async function draw() {
    setPhase("drawing");
    setError(null);
    const res = await fetch(`/api/giveaways/${props.giveawayId}/draw`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expectedSnapshotHash: props.snapshotHash }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error ?? "The draw could not be completed.");
      setPhase("idle");
      return;
    }
    setResult(body as DrawResult);
    spinTo(body.winners[0].username, 0);
  }

  function spinTo(winner: string, index: number) {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setRevealIndex(index);
    if (reduced || props.names.length < 2) {
      setPhase("revealed");
      return;
    }
    // Decorative sequence of names, ending with [winner, filler] so the winner stops in the frame.
    const pool = props.names.filter((n) => n !== winner);
    const pickDecor = () => pool[Math.floor(Math.random() * pool.length)] ?? winner;
    const count = 46;
    const seq = [pickDecor(), ...Array.from({ length: count }, pickDecor), winner, pickDecor()];
    setReel(seq);
    setPhase("spinning");
    const target = (seq.length - 3) * ROW;
    const duration = 4200;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      if (trackRef.current) trackRef.current.style.transform = `translateY(${-eased * target}px)`;
      if (t < 1) requestAnimationFrame(step);
      else setTimeout(() => setPhase("revealed"), 350);
    };
    requestAnimationFrame(() => {
      if (trackRef.current) trackRef.current.style.transform = "translateY(0)";
      requestAnimationFrame(step);
    });
  }

  useEffect(() => {
    if (phase !== "idle") return;
    // Gentle idle shimmer of names (decorative only).
    const t = setInterval(() => {
      const n = props.names;
      if (n.length) setReel([n[Math.floor(Math.random() * n.length)], n[Math.floor(Math.random() * n.length)], n[Math.floor(Math.random() * n.length)]]);
    }, 900);
    return () => clearInterval(t);
  }, [phase, props.names]);

  const current = result?.winners[revealIndex];
  const allRevealed = result && phase === "revealed" && revealIndex === result.winners.length - 1;

  return (
    <div className="stage-center">
      <div style={{ width: "100%" }}>
        {phase !== "revealed" ? (
          <>
            <div className="eyebrow">Eligible participants</div>
            <div className="serif" style={{ fontSize: "clamp(3.5rem, 10vw, 6rem)", lineHeight: 1, marginTop: 10 }}>
              {props.eligibleCount.toLocaleString("en-US")}
            </div>
            <p className="muted mt-1">One entry per account · {props.winnerCount} winner{props.winnerCount === 1 ? "" : "s"} · {props.backupCount} backup{props.backupCount === 1 ? "" : "s"}</p>
            <div className="reel" aria-hidden="true">
              <div className="reel-track" ref={trackRef}>
                {reel.map((n, i) => <div key={i} className="reel-item">@{n}</div>)}
              </div>
              <div className="reel-frame" />
            </div>
          </>
        ) : current ? (
          <div className="winner-card" key={revealIndex} aria-live="polite">
            <div className="eyebrow">{result!.winners.length > 1 ? `Winner ${revealIndex + 1} of ${result!.winners.length}` : "The winner is"}</div>
            <div className="row" style={{ justifyContent: "center", marginTop: 22 }}>
              <Avatar name={current.username} size={96} />
            </div>
            <div className="winner-name">@{current.username}</div>
            {current.entryText ? <p className="winner-quote">“{current.entryText}”</p> : null}
            <hr className="gold-rule" />
            {!allRevealed ? (
              <button className="btn btn-gold btn-lg" onClick={() => spinTo(result!.winners[revealIndex + 1].username, revealIndex + 1)}>
                Reveal winner {revealIndex + 2}
              </button>
            ) : (
              <div className="stack" style={{ ["--gap" as string]: "18px" }}>
                {result!.winners.length > 1 ? (
                  <div>
                    <div className="eyebrow mb-1">All winners</div>
                    <div className="backup-row">
                      {result!.winners.map((w) => (
                        <span key={w.key} className="backup-pill"><Avatar name={w.username} size={28} />@{w.username}</span>
                      ))}
                    </div>
                  </div>
                ) : null}
                {result!.backups.length ? (
                  <div>
                    <div className="eyebrow mb-1">Backup winners, in order</div>
                    <div className="backup-row">
                      {result!.backups.map((b, i) => (
                        <span key={b.key} className="backup-pill" style={{ animationDelay: `${0.3 + i * 0.25}s` }}>
                          <Avatar name={b.username} size={28} />
                          <span className="muted">#{i + 1}</span> @{b.username}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
                <div>
                  <Link href={`/giveaways/${props.giveawayId}/results`} className="btn btn-gold btn-lg">View results & certificate</Link>
                </div>
              </div>
            )}
          </div>
        ) : null}

        {phase === "idle" || phase === "confirm" || phase === "drawing" ? (
          <div className="stack" style={{ ["--gap" as string]: "18px" }}>
            {error ? <div className="alert alert-error" style={{ maxWidth: 520, margin: "0 auto" }} role="alert">{error}</div> : null}
            {tooFew ? (
              <p className="muted">Not enough eligible participants for {props.winnerCount} winner{props.winnerCount === 1 ? "" : "s"}.</p>
            ) : phase === "idle" ? (
              <div><button className="btn btn-accent btn-lg" onClick={() => setPhase("confirm")}>Draw {props.winnerCount === 1 ? "the winner" : `${props.winnerCount} winners`}</button></div>
            ) : (
              <div className="stack" style={{ ["--gap" as string]: "10px" }}>
                <p style={{ margin: 0 }}>A giveaway can only be drawn once. The participant list below will be sealed.</p>
                <div className="row" style={{ justifyContent: "center" }}>
                  <button className="btn btn-sm" style={{ color: "var(--ivory)" }} onClick={() => setPhase("idle")} disabled={phase === "drawing"}>Cancel</button>
                  <button className="btn btn-accent btn-lg" onClick={draw} disabled={phase === "drawing"}>{phase === "drawing" ? "Drawing…" : "Yes, draw now"}</button>
                </div>
              </div>
            )}
            <div>
              <span className="fingerprint" title="SHA-256 of the eligible participant list. It is printed on the certificate, so anyone can confirm the list wasn't changed.">
                Participant list fingerprint <code>{props.snapshotHash.slice(0, 16)}…{props.snapshotHash.slice(-8)}</code>
              </span>
            </div>
            <details className="small muted" style={{ maxWidth: 520, margin: "0 auto" }}>
              <summary style={{ cursor: "pointer" }}>Rules for this draw</summary>
              <ul style={{ textAlign: "left" }}>{props.rules.map((r) => <li key={r}>{r}</li>)}</ul>
            </details>
          </div>
        ) : null}
      </div>
    </div>
  );
}
