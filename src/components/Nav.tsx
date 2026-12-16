"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Giveaways", match: (p: string) => p === "/" || p.startsWith("/giveaways") },
  { href: "/new", label: "New giveaway", match: (p: string) => p === "/new" },
  { href: "/verify", label: "Verify", match: (p: string) => p === "/verify" },
  { href: "/settings", label: "Settings", match: (p: string) => p === "/settings" },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav className="nav" aria-label="Main">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} aria-current={l.match(path) ? "page" : undefined}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

export function LogoutButton() {
  return (
    <button
      className="linkbtn"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        window.location.href = "/login";
      }}
    >
      Sign out
    </button>
  );
}
