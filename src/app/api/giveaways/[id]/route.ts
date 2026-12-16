import { NextResponse } from "next/server";
import { z } from "zod";
import { api, readJson } from "@/lib/server/api";
import { deleteGiveaway, renameGiveaway } from "@/lib/server/giveaways";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = api<Ctx>(async (req, { params }) => {
  const { id } = await params;
  const { name } = z.object({ name: z.string() }).parse(await readJson(req));
  renameGiveaway(id, name);
  return NextResponse.json({ ok: true });
});

export const DELETE = api<Ctx>(async (_req, { params }) => {
  deleteGiveaway((await params).id);
  return NextResponse.json({ ok: true });
});
