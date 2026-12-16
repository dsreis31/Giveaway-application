import { getConnectedAccount } from "@/lib/server/account";
import { env, instagramMode, oauthConfigured } from "@/lib/server/env";
import { INSTAGRAM_SCOPES } from "@/lib/instagram/oauth";
import { Avatar, formatDate } from "@/components/ui";
import { ConnectionActions, ManualTokenForm } from "./ConnectionActions";

export const metadata = { title: "Settings" };

function Check({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return <li className={ok ? "check-ok" : "check-bad"}><span>{children}</span></li>;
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

        {mode === "demo" ? (
          <section className="card card-pad">
            <span className="chip chip-demo">Demo mode</span>
            <h2 className="h2 mt-2">No Instagram app configured yet</h2>
            <p className="muted">
              The app is running on sample data so you can try every screen. To use your real comments, create a Meta
              app with &ldquo;Instagram API with Instagram Login&rdquo; and add its ID and secret to the server
              (<code>INSTAGRAM_APP_ID</code>, <code>INSTAGRAM_APP_SECRET</code>, <code>INSTAGRAM_REDIRECT_URI</code>).
              The step-by-step guide is in <code>docs/SETUP-INSTAGRAM.md</code>.
            </p>
          </section>
        ) : account ? (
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
                Access token {daysLeft === null ? "expiry unknown yet (refreshes automatically after 24 h)" : `valid for ${daysLeft} more day${daysLeft === 1 ? "" : "s"}`}; it renews itself whenever you use the app (at most once a day).
              </Check>
              <Check ok>Token stored encrypted on the server (AES-256-GCM); it never reaches your browser.</Check>
              {account.lastError ? <Check ok={false}>{account.lastError}</Check> : null}
            </ul>
            <div className="mt-3"><ConnectionActions connected oauth={oauthConfigured()} /></div>
          </section>
        ) : (
          <section className="card card-pad">
            <h2 className="h2">Connect your Instagram account</h2>
            <p className="muted">You&apos;ll be sent to Instagram to approve read access to your posts and comments. The app never sees your password.</p>
            <div className="mt-2"><ConnectionActions connected={false} oauth={oauthConfigured()} /></div>
          </section>
        )}

        {mode === "live" ? (
          <section className="card card-pad">
            <h2 className="h3">Alternative: paste a token from the Meta dashboard</h2>
            <p className="small muted">
              In your Meta app: Instagram → API setup with Instagram login → Generate access token. Useful while the app runs
              only on your computer (Instagram requires an HTTPS address for the normal sign-in).
            </p>
            <ManualTokenForm />
          </section>
        ) : null}

        <section className="card card-pad">
          <h2 className="h3 mb-2">Server checklist</h2>
          <ul className="list-clean checklist">
            <Check ok={Boolean(env.appPassword)}>App password (<code>APP_PASSWORD</code>) {env.appPassword ? "set" : "not set — anyone with the address can open the app"}</Check>
            <Check ok={Boolean(env.instagramAppId)}>Instagram app ID (<code>INSTAGRAM_APP_ID</code>)</Check>
            <Check ok={Boolean(env.instagramAppSecret)}>Instagram app secret (<code>INSTAGRAM_APP_SECRET</code>)</Check>
            <Check ok={Boolean(env.instagramRedirectUri)}>
              Redirect URL (<code>INSTAGRAM_REDIRECT_URI</code>){env.instagramRedirectUri ? <>: <code>{env.instagramRedirectUri}</code> — must match the &ldquo;Valid OAuth redirect URIs&rdquo; in the Meta app exactly</> : null}
            </Check>
            <Check ok>Permissions requested: {INSTAGRAM_SCOPES.map((s) => <code key={s} style={{ marginRight: 6 }}>{s}</code>)}</Check>
            <Check ok>Instagram Graph API version: <code>{env.graphVersion}</code></Check>
          </ul>
        </section>
      </div>
    </main>
  );
}
