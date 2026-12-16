import { NextResponse } from "next/server";
import { z } from "zod";
import { api, readJson } from "@/lib/server/api";
import { performDraw } from "@/lib/server/giveaways";

type Ctx = { params: Promise<{ id: string }> };

/**
 * The ONLY place winners are chosen. The browser animation receives the result
 * from here and just reveals it.
 */
export const POST = api<Ctx>(async (req, { params }) => {
  const { expectedSnapshotHash } = z
    .object({ expectedSnapshotHash: z.string().regex(/^[0-9a-f]{64}$/) })
    .parse(await readJson(req));
  const result = performDraw((await params).id, expectedSnapshotHash);
  return NextResponse.json(result);
});
