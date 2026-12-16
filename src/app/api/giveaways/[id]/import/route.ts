import { NextResponse } from "next/server";
import { api } from "@/lib/server/api";
import { importComments } from "@/lib/server/giveaways";

type Ctx = { params: Promise<{ id: string }> };

export const POST = api<Ctx>(async (_req, { params }) => {
  const result = await importComments((await params).id);
  return NextResponse.json(result);
});
