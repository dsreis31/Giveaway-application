import { redirect } from "next/navigation";
import { isOwner, passwordRequired } from "@/lib/server/auth";
import { env } from "@/lib/server/env";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (!passwordRequired() || (await isOwner())) redirect("/");
  return (
    <main className="stage" style={{ minHeight: "100vh" }}>
      <div className="container">
        <div className="stage-center">
          <div style={{ width: "min(400px, 100%)" }}>
            <div className="brand-name" style={{ fontSize: "1.6rem", letterSpacing: "0.12em" }}>DIOGOSCENTS</div>
            <div className="eyebrow mt-1">Giveaway Manager</div>
            <hr className="gold-rule" />
            {env.appPassword ? (
              <LoginForm />
            ) : (
              <p className="muted">
                This app is locked because <code>APP_PASSWORD</code> is not set on the server. Add it to the environment
                variables and restart.
              </p>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
