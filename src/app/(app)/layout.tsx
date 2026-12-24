import Link from "next/link";
import { requireOwnerPage, passwordRequired } from "@/lib/server/auth";
import { env } from "@/lib/server/env";
import { instagramMode } from "@/lib/server/account";
import { LogoutButton, Nav } from "@/components/Nav";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireOwnerPage();
  const demo = instagramMode() === "demo";
  const open = !passwordRequired() && !env.localOnly;
  return (
    <>
      <header className="topbar">
        <div className="container topbar-inner">
          <Link href="/" className="brand" aria-label="DiogoScents Giveaway Manager, home">
            <span className="brand-name">DIOGOSCENTS</span>
            <span className="brand-sub">Giveaway Manager</span>
          </Link>
          <Nav />
          <div className="topbar-right">{env.appPassword ? <LogoutButton /> : null}</div>
        </div>
      </header>
      {demo ? (
        <div className="banner banner-demo" role="status">
          <div className="container">
            <strong>DEMO MODE</strong> — Instagram isn&apos;t connected yet, so every post, comment and account here is
            sample data. Nothing shown is real Instagram data. <Link href="/settings">Connect Instagram →</Link>
          </div>
        </div>
      ) : null}
      {open ? (
        <div className="banner banner-warn" role="status">
          <div className="container">
            No <code>APP_PASSWORD</code> is set, so anyone who can open this address can use the app. Fine on your own
            computer; set a password before putting it online.
          </div>
        </div>
      ) : null}
      {children}
    </>
  );
}
