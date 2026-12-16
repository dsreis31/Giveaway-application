"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function ConnectionActions({ connected, oauth }: { connected: boolean; oauth: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <div className="row">
      {oauth ? (
        <a className={`btn ${connected ? "btn-ghost" : "btn-accent"}`} href="/api/instagram/connect">{connected ? "Reconnect" : "Connect Instagram"}</a>
      ) : (
        <span className="small muted">Add <code>INSTAGRAM_REDIRECT_URI</code> on the server to enable the Instagram sign-in button.</span>
      )}
      {connected ? (
        <button
          className="btn btn-danger"
          disabled={busy}
          onClick={async () => {
            if (!confirm("Disconnect Instagram? The stored access token will be deleted. Past giveaways are kept.")) return;
            setBusy(true);
            await fetch("/api/instagram/disconnect", { method: "POST" });
            router.refresh();
            setBusy(false);
          }}
        >
          Disconnect
        </button>
      ) : null}
    </div>
  );
}

export function ManualTokenForm() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="stack mt-2"
      style={{ ["--gap" as string]: "10px" }}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        const res = await fetch("/api/instagram/token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
        const body = await res.json().catch(() => ({}));
        setBusy(false);
        if (!res.ok) return setMsg({ ok: false, text: body.error ?? "That token didn't work." });
        setToken("");
        setMsg({ ok: true, text: `Connected as @${body.username}.` });
        router.refresh();
      }}
    >
      <input className="input mono" type="password" autoComplete="off" placeholder="IGAA…" value={token} onChange={(e) => setToken(e.target.value)} aria-label="Instagram access token" />
      <div><button className="btn btn-primary btn-sm" disabled={busy || token.length < 20}>{busy ? "Checking…" : "Save token"}</button></div>
      {msg ? <div className={`alert ${msg.ok ? "alert-ok" : "alert-error"} small`}>{msg.text}</div> : null}
    </form>
  );
}
