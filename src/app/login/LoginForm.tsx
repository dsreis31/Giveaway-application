"use client";
import { useState } from "react";

export function LoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const res = await fetch("/api/auth/login", { method: "POST", body: new FormData(e.currentTarget) });
        if (res.ok) window.location.href = "/";
        else {
          setError((await res.json().catch(() => ({}))).error ?? "Sign-in failed.");
          setBusy(false);
        }
      }}
    >
      <label className="field" style={{ textAlign: "left" }}>
        <span className="label" style={{ color: "var(--ivory)" }}>Password</span>
        <input className="input" type="password" name="password" autoComplete="current-password" required autoFocus />
      </label>
      {error ? <div className="alert alert-error" role="alert">{error}</div> : null}
      <button className="btn btn-gold w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
