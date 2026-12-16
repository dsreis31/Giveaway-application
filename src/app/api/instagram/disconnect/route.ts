import { NextResponse } from "next/server";
import { api } from "@/lib/server/api";
import { disconnectAccount } from "@/lib/server/account";

export const POST = api(async () => {
  disconnectAccount();
  return NextResponse.json({ ok: true });
});
