import type { RawComment } from "@/lib/core/types";
import type { CommentFetchResult, IgMedia, IgProfile, InstagramSource } from "./types";

/**
 * DEMO DATA SOURCE — fictional accounts and comments, generated deterministically.
 * Used when no Meta app is configured. Giveaways created from it are stored with
 * data_source = 'demo' and labelled "Demo data" everywhere (including certificates).
 *
 * (The tiny seeded generator below only produces sample data. Winner selection
 * never uses it — that is crypto.randomInt in core/draw.ts.)
 */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ["scent", "oud", "amber", "musk", "vanilla", "citrus", "neroli", "vetiver", "iris", "cedar", "tonka", "bergamot", "leather", "saffron", "rose", "fig", "pepper", "smoky", "fresh", "night"];
const SECOND = ["lover", "hunter", "collector", "addict", "notes", "diaries", "daily", "guy", "girl", "club", "vibes", "journal", "nose", "drops", "trail", "fan"];
const HOST = "diogoscents";
const KEYWORD = "#DSgiveaway";

const DEMO_MEDIA: (IgMedia & { seed: number; users: number; comments: number })[] = [
  {
    id: "900000000000001",
    shortcode: "DEMOgift2026",
    permalink: "https://www.instagram.com/reel/DEMOgift2026/",
    caption: `DEMO POST — Holiday giveaway: win a full bottle from my collection. Follow, tag 2 friends and comment ${KEYWORD} to enter.`,
    mediaType: "VIDEO",
    mediaProductType: "REELS",
    timestamp: "2026-12-01T17:00:00+0000",
    seed: 11,
    users: 140,
    comments: 330,
  },
  {
    id: "900000000000002",
    shortcode: "DEMOsampler",
    permalink: "https://www.instagram.com/p/DEMOsampler/",
    caption: "DEMO POST — Sampler set giveaway. Tag a friend who needs a new signature scent.",
    mediaType: "CAROUSEL_ALBUM",
    mediaProductType: "FEED",
    timestamp: "2026-11-10T15:30:00+0000",
    seed: 23,
    users: 60,
    comments: 120,
  },
  {
    id: "900000000000003",
    shortcode: "DEMOtiny",
    permalink: "https://www.instagram.com/p/DEMOtiny/",
    caption: "DEMO POST — Small test post (a handful of comments).",
    mediaType: "IMAGE",
    mediaProductType: "FEED",
    timestamp: "2026-10-02T12:00:00+0000",
    seed: 37,
    users: 6,
    comments: 14,
  },
];

function makeUsers(rand: () => number, count: number) {
  const names = new Set<string>();
  while (names.size < count) {
    const a = FIRST[Math.floor(rand() * FIRST.length)];
    const b = SECOND[Math.floor(rand() * SECOND.length)];
    const sep = rand() < 0.5 ? "_" : ".";
    const num = rand() < 0.6 ? String(Math.floor(rand() * 99)) : "";
    names.add(`${a}${sep}${b}${num}`);
  }
  return [...names].map((username, i) => ({ username, id: String(17841400000000000 + i * 7919) }));
}

function makeComments(m: (typeof DEMO_MEDIA)[number]): RawComment[] {
  const rand = seeded(m.seed);
  const users = makeUsers(rand, m.users);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const tag = () => "@" + pick(users).username;
  const templates = [
    () => `${KEYWORD} ${tag()} ${tag()} we need this!`,
    () => `Entering! ${KEYWORD} ${tag()} ${tag()}`,
    () => `${tag()} ${tag()} 🙏 ${KEYWORD}`,
    () => `${tag()} look at this one`,
    () => `Love this scent 😍`,
    () => `${tag()} ${tag()} ${tag()} done ✅ ${KEYWORD.toLowerCase()}`,
    () => `pick me!! ${KEYWORD}`,
    () => `follow4follow`,
    () => `${KEYWORD} ${tag()} ${tag()} good luck everyone`,
  ];
  const start = Date.parse(m.timestamp!.replace("+0000", "Z"));
  const out: RawComment[] = [];
  let id = Number(m.id.slice(-4)) * 1_000_000;
  const stamp = () => new Date(start + Math.floor(rand() * 5 * 86_400_000)).toISOString();

  // Everyone comments at least once; some comment many times (duplicates).
  const authors: (typeof users)[number][] = [...users];
  while (authors.length < m.comments) authors.push(rand() < 0.3 ? users[0] : pick(users));
  for (const u of authors) {
    out.push({ id: String(++id), text: pick(templates)(), timestamp: stamp(), username: u.username, userId: u.id, parentId: null });
  }
  // Host comment + host replies, and some fan replies.
  out.push({ id: String(++id), text: "Good luck everyone! Winner announced Friday.", timestamp: stamp(), username: HOST, userId: "17841400999999999", parentId: null });
  const tops = out.filter((c) => !c.parentId);
  for (let i = 0; i < Math.max(2, Math.floor(m.comments / 15)); i++) {
    const parent = pick(tops);
    const replier = rand() < 0.3 ? { username: HOST, id: "17841400999999999" } : rand() < 0.5 ? { username: `reply.only${i}`, id: String(17841500000000000 + i) } : pick(users);
    out.push({ id: String(++id), text: `${tag()} yes!`, timestamp: stamp(), username: replier.username, userId: replier.id, parentId: parent.id });
  }
  return out;
}

export class DemoInstagramSource implements InstagramSource {
  readonly kind = "demo" as const;

  async getProfile(): Promise<IgProfile> {
    return { userId: "17841400999999999", username: HOST, name: "DiogoScents (demo)", accountType: "MEDIA_CREATOR", profilePictureUrl: null };
  }

  private strip(m: (typeof DEMO_MEDIA)[number]): IgMedia {
    const { seed: _s, users: _u, comments: _c, ...media } = m;
    return { ...media, commentsCount: makeComments(m).length, thumbnailUrl: null };
  }

  async listMedia() {
    return { items: DEMO_MEDIA.map((m) => this.strip(m)), nextCursor: null };
  }

  async getMedia(mediaId: string) {
    const m = DEMO_MEDIA.find((x) => x.id === mediaId);
    if (!m) throw new Error("Demo post not found");
    return this.strip(m);
  }

  async findMediaByShortcode(shortcode: string) {
    const m = DEMO_MEDIA.find((x) => x.shortcode === shortcode);
    return m ? this.strip(m) : null;
  }

  async fetchComments(mediaId: string): Promise<CommentFetchResult> {
    const m = DEMO_MEDIA.find((x) => x.id === mediaId);
    if (!m) throw new Error("Demo post not found");
    const comments = makeComments(m);
    return { comments, pagesFetched: Math.ceil(comments.length / 50), reportedCount: comments.length, warnings: [] };
  }
}
