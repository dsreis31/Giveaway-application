import { NextResponse, type NextRequest } from "next/server";

/**
 * Local-only installs (LOCAL_ONLY=1, no password) accept requests only for
 * localhost / 127.0.0.1. This blocks "DNS rebinding", where a malicious website
 * points its own domain at 127.0.0.1 to make your browser talk to this app.
 */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function proxy(request: NextRequest) {
  if (process.env.LOCAL_ONLY !== "1") return NextResponse.next();
  const host = (request.headers.get("host") ?? "").replace(/:\d+$/, "").toLowerCase();
  if (!LOCAL_HOSTS.has(host)) return new NextResponse("This app only accepts requests from this computer.", { status: 403 });
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
