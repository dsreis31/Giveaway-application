import { NextResponse } from "next/server";
import { api } from "@/lib/server/api";
import { getInstagramSource } from "@/lib/server/account";

export const GET = api(async (req) => {
  const cursor = new URL(req.url).searchParams.get("cursor");
  const source = await getInstagramSource();
  const page = await source.listMedia(cursor);
  return NextResponse.json({ ...page, source: source.kind });
});
