import { NextResponse } from "next/server";
import { api } from "@/lib/server/api";
import { listParticipantComments } from "@/lib/server/giveaways";

type Ctx = { params: Promise<{ id: string }> };

export const GET = api<Ctx>(async (req, { params }) => {
  const key = new URL(req.url).searchParams.get("participant") ?? "";
  return NextResponse.json({ comments: listParticipantComments((await params).id, key) });
});
