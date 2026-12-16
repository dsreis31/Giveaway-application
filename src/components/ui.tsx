/* Small presentational components shared by server and client components. */
import { FallbackImg } from "./FallbackImg";

const AVATAR_COLORS = ["#124545", "#1b5656", "#8f8358", "#BC806E", "#3f5250", "#6d6440"];

export function Avatar({ name, src, size = 36 }: { name: string; src?: string | null; size?: number }) {
  const clean = name.replace(/^@/, "");
  let h = 0;
  for (const ch of clean) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const initials = clean.replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "?";
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, background: AVATAR_COLORS[h % AVATAR_COLORS.length], fontSize: size * 0.42 }}
      aria-hidden="true"
    >
      {src ? <img src={src} alt="" referrerPolicy="no-referrer" /> : initials}
    </span>
  );
}

export function MediaThumb({ src, label, className = "thumb" }: { src?: string | null; label?: string | null; className?: string }) {
  return (
    <div className={className}>
      {src ? <FallbackImg src={src} label={label ?? "Post"} /> : <div className="media-placeholder">{label ?? "Post"}</div>}
    </div>
  );
}

export function Stat({ label, value, note, accent }: { label: string; value: number | string; note?: string; accent?: boolean }) {
  return (
    <div className={`stat${accent ? " stat-accent" : ""}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{typeof value === "number" ? value.toLocaleString("en-US") : value}</div>
      {note ? <div className="stat-note">{note}</div> : null}
    </div>
  );
}

export function DemoChip() {
  return <span className="chip chip-demo" title="Sample data, not real Instagram comments">Demo data</span>;
}

export function StatusChip({ status }: { status: "draft" | "ready" | "drawn" }) {
  if (status === "drawn") return <span className="chip chip-teal">Drawn</span>;
  if (status === "ready") return <span className="chip chip-gold">Ready to draw</span>;
  return <span className="chip">Draft</span>;
}

export function Stepper({ current }: { current: 1 | 2 | 3 | 4 }) {
  const steps = ["Import comments", "Set the rules", "Draw", "Results"];
  return (
    <ol className="stepper list-clean" aria-label="Progress">
      {steps.map((s, i) => (
        <li key={s} className={`step${i + 1 < current ? " step-done" : ""}${i + 1 === current ? " step-current" : ""}`} aria-current={i + 1 === current ? "step" : undefined}>
          {s}
        </li>
      ))}
    </ol>
  );
}

export function formatDate(iso: string | null | undefined, withTime = true): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit", timeZoneName: "short" } : {}),
  });
}

export function mediaLabel(type?: string | null, product?: string | null): string {
  if (product === "REELS") return "Reel";
  if (type === "CAROUSEL_ALBUM") return "Carousel";
  if (type === "VIDEO") return "Video";
  return "Post";
}
