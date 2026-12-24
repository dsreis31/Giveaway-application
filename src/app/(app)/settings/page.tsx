import { getConnectedAccount, instagramMode } from "@/lib/server/account";
import { demoForced, env, oauthConfigured } from "@/lib/server/env";
import { INSTAGRAM_SCOPES } from "@/lib/instagram/oauth";
import { Avatar, formatDate } from "@/components/ui";
import { ConnectionActions, ManualTokenForm } from "./ConnectionActions";

export const metadata = { title: "Settings" };

function Check({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return <li className={ok ? "check-ok" : "check-bad"}><span>{children}</span></li>;
}

function TokenSteps() {
  return (
    <ol className="small" style={{ paddingLeft: 20, margin: "12px 0 0", display: "grid", gap: 6 }}>
      <li>Open <a href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer noopener">developers.facebook.com/apps</a> and open your app.</li>
      <li>Left menu: <strong>Instagram</strong> → <strong>API setup with Instagram login</strong>.</li>
      <li>Click <strong>Generate token</strong> next to @diogoscents and log in to Instagram.</li>
      <li>Copy the token and paste it below. It lasts 60 days and renews itself whenever you use this app.</li>
    </ol>
  );
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ error?: string; connected?: string }> }) {
  const sp = await searchParams;
  const mode = instagramMode();
  const account = getConnectedAccount();
  const daysLeft = account?.tokenExpiresAt ? Math.round((Date.parse(account.tokenExpiresAt) - Date.now()) / 86_400_000) : null;

  return (
    <main className="page">
      <div className="container stack" style={{ ["--gap" as string]: "28px", maxWidth: 900 }}>
        <div>
          <div className="eyebrow">Settings</div>
          <h1 className="h1 mt-1">Instagram connection</h1>
        </div>
        {sp.error ? <div className="alert alert-error" role="alert">{sp.error.slice(0, 300)}</div> : null}
        {sp.connected ? <div className="alert alert-ok">Connected as @{sp.connected.slice(0, 40)}.</div> : null}

        {account ? (
          <section className="card card-pad">
            <div className="row-between" style={{ alignItems: "center" }}>
              <div className="row" style={{ gap: 16 }}>
                <Avatar name={account.username} src={account.profilePictureUrl} size={64} />
                <div>
                  <div className="h2">@{account.username}</div>
                  <div className="small muted">{account.accountType === "MEDIA_CREATOR" ? "Creator account" : account.accountType === "BUSINESS" ? "Business account" : account.accountType ?? "Professional account"} · connected {formatDate(account.connectedAt, false)}</div>
                </div>
              </div>
              <span className={`chip ${account.lastError ? "chip-out" : "chip-ok"}`}>{account.lastError ? "Needs attention" : "Connected"}</span>
            </div>
            <hr className="divider" />
            <ul className="list-clean checklist">
              <Check ok={daysLeft === null || daysLeft > 7}>
                {daysLeft === null
                  ? "Access token valid for about 60 days from when you generated it. From tomorrow it renews itself whenever you use the app."
                  : `Access token valid for ${daysLeft} more day${daysLeft === 1 ? "" : "s"}; it renews itself whenever you use the app (at most once a day).`}
              </Check>
              <Check ok>Token stored encrypted on this computer (AES-256-GCM); it never reaches the browser.</Check>
              {account.lastError ? <Check ok={false}>{account.lastError}</Check> : null}
            </ul>
            <div className="mt-3"><ConnectionActions connected oauth={oauthConfigured()} /></div>
            <details className="mt-3">
              <summary className="small" style={{ cursor: "pointer" }}>Replace the token</summary>
              <TokenSteps />
              <ManualTokenForm />
            </details>
          </section>
        ) : demoForced() ? (
          <section className="card card-pad">
            <span className="chip chip-demo">Demo mode</span>
            <p className="muted">Demo mode is forced by the server setting <code>INSTAGRAM_MODE=demo</code>.</p>
          </section>
        ) : (
          <section className="card card-pad">
            <h2 className="h2">Connect @diogoscents</h2>
            <p className="muted mt-1">
              Until you connect, the app runs on sample data (demo mode). You need a Meta app first: the full
              walkthrough is in <code>docs/SETUP-INSTAGRAM.md</code>. Then:
            </p>
            <TokenSteps />
            <ManualTokenForm />
            {oauthConfigured() ? (
              <>
                <hr className="divider" />
                <p className="small muted">Or sign in through Instagram:</p>
                <ConnectionActions connected={false} oauth />
              </>
            ) : null}
          </section>
        )}

        <section className="card card-pad">
          <h2 className="h3 mb-2">About this install</h2>
          <ul className="list-clean checklist">
            <Check ok={mode === "live"}>Data source: {mode === "live" ? "official Instagram API" : "demo data (sample accounts)"}</Check>
            {env.localOnly ? (
              <Check ok>Private to this computer: the app only answers on 127.0.0.1, so other devices can&apos;t open it.</Check>
            ) : (
              <Check ok={Boolean(env.appPassword)}>App password (<code>APP_PASSWORD</code>) {env.appPassword ? "set" : "not set: anyone who can reach this address can open the app"}</Check>
            )}
            <Check ok>Permissions used: {INSTAGRAM_SCOPES.map((s) => <code key={s} style={{ marginRight: 6 }}>{s}</code>)} (read-only use)</Check>
            <Check ok>Instagram API version: <code>{env.graphVersion}</code></Check>
          </ul>
        </section>
      </div>
    </main>
  );
}
