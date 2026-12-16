import { NextResponse } from "next/server";
import { api, readJson } from "@/lib/server/api";
import { updateRules } from "@/lib/server/giveaways";

type Ctx = { params: Promise<{ id: string }> };

export const PUT = api<Ctx>(async (req, { params }) => {
  const g = updateRules((await params).id, await readJson(req));
  return NextResponse.json({ stats: g.stats, rules: g.rules });
});
