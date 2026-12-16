import { NextResponse } from "next/server";
import { z } from "zod";
import { api, readJson } from "@/lib/server/api";
import { createGiveaway } from "@/lib/server/giveaways";

export const POST = api(async (req) => {
  const body = z
    .object({ name: z.string().trim().min(1).max(120), mediaRef: z.string().trim().min(1).max(500) })
    .parse(await readJson(req));
  const id = await createGiveaway(body);
  return NextResponse.json({ id });
});
