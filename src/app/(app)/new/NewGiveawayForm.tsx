"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MediaThumb, mediaLabel, formatDate } from "@/components/ui";

interface Media {
  id: string;
  caption?: string | null;
  mediaType?: string | null;
  mediaProductType?: string | null;
  permalink?: string | null;
  thumbnailUrl?: string | null;
  timestamp?: string | null;
  commentsCount?: number | null;
}

export function NewGiveawayForm({ demo }: { demo: boolean }) {
  const router = useRouter();
  const [media, setMedia] = useState<Media[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Media | null>(null);
  const [link, setLink] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (after: string | null) => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(`/api/instagram/media${after ? `?cursor=${encodeURIComponent(after)}` : ""}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not load your posts.");
      setMedia((m) => (after ? [...m, ...body.items] : body.items));
      setCursor(body.nextCursor);
    } catch (e) {
      setLoadError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(null);
  }, [load]);

  const mediaRef = selected ? selected.id : link.trim();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!mediaRef) return setError("Choose a post or paste a link.");
    setBusy(true);
    setError(null);
    const res = await fetch("/api/giveaways", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim() || defaultName(selected), mediaRef }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error ?? "Could not create the giveaway.");
      setBusy(false);
      return;
    }
    router.push(`/giveaways/${body.id}`);
  }

  return (
    <form onSubmit={submit} className="split">
      <section className="card">
        <div className="card-head">
          <h2 className="h3">{demo ? "Demo posts" : "Your recent posts & Reels"}</h2>
          {loading ? <span className="small muted">Loading…</span> : null}
        </div>
        <div className="card-body">
          {loadError ? <div className="alert alert-error mb-2">{loadError}</div> : null}
          {!loading && media.length === 0 && !loadError ? <p className="muted">No posts found on this account.</p> : null}
          <div className="media-grid">
            {media.map((m) => (
              <button
                type="button"
                key={m.id}
                className="media-tile"
                aria-pressed={selected?.id === m.id}
                onClick={() => {
                  setSelected(selected?.id === m.id ? null : m);
                  setLink("");
                }}
              >
                <MediaThumb src={m.thumbnailUrl} label={m.caption?.slice(0, 60) ?? mediaLabel(m.mediaType, m.mediaProductType)} className="w-full" />
                <div className="meta">
                  <div style={{ fontWeight: 600 }}>{mediaLabel(m.mediaType, m.mediaProductType)} · {formatDate(m.timestamp, false)}</div>
                  {typeof m.commentsCount === "number" ? <div>{m.commentsCount.toLocaleString("en-US")} comments</div> : null}
                </div>
              </button>
            ))}
          </div>
          {cursor ? (
            <div className="center mt-3">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => load(cursor)} disabled={loading}>Load older posts</button>
            </div>
          ) : null}
        </div>
      </section>

      <aside className="card card-pad stack" style={{ position: "sticky", top: 88 }}>
        <label className="field">
          <span className="label">Or paste the post / Reel link</span>
          <input
            className="input"
            placeholder="https://www.instagram.com/reel/…"
            value={link}
            onChange={(e) => {
              setLink(e.target.value);
              setSelected(null);
            }}
            inputMode="url"
          />
          <span className="hint">Only posts on your connected account can be used.</span>
        </label>
        <label className="field">
          <span className="label">Giveaway name</span>
          <input className="input" maxLength={120} placeholder={defaultName(selected)} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {selected ? (
          <div className="alert alert-info small">Selected: {selected.caption?.slice(0, 90) ?? selected.permalink}{(selected.caption?.length ?? 0) > 90 ? "…" : ""}</div>
        ) : null}
        {error ? <div className="alert alert-error" role="alert">{error}</div> : null}
        <button className="btn btn-primary w-full" disabled={busy || !mediaRef}>
          {busy ? "Importing comments…" : "Import comments"}
        </button>
        {busy ? <p className="hint center">Large posts can take a minute: every page of comments is fetched.</p> : null}
      </aside>
    </form>
  );
}

function defaultName(m: Media | null): string {
  const month = new Date().toLocaleString("en-US", { month: "long", year: "numeric" });
  return m?.caption ? `${m.caption.replace(/^DEMO POST — /, "").split(/[.:!\n]/)[0].slice(0, 60)}` : `Giveaway — ${month}`;
}
