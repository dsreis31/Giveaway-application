# CLAUDE.md — DiogoScents Giveaway Manager

Private Instagram giveaway app for @diogoscents. Diogo is **not a developer**: explain in plain
language and do the technical work yourself.

## Non-negotiables

- **One entry per Instagram account.** Never add an option that weights entries by comments, tags or
  anything else. `RulesSchema.oneEntryPerParticipant` stays `z.literal(true)`.
- **Winners are chosen only on the server** in `src/lib/core/draw.ts` with `node:crypto.randomInt`.
  Never `Math.random()` for selection; never let the browser decide.
- **Drawn giveaways are immutable** (DB triggers in `src/lib/server/db.ts`). Don't add migrations
  that weaken them.
- **Never present demo data as real.** Demo giveaways keep `data_source = 'demo'` and their labels.
- **Official Instagram API only** (Instagram Login, `graph.instagram.com`). No scraping, no browser
  automation, no stored passwords.
- Changing canonical JSON or the snapshot/config/record formats breaks verification of past draws:
  add a new format version instead (`dsgm-snapshot/2`, …) and keep verifying old ones.
- Never commit `.env*`, `data/` or tokens.

## Before you finish any change

```
npm test          # all tests must pass
npx tsc --noEmit
npm run build
```

This version of Next.js (16) differs from older ones: read `node_modules/next/dist/docs/` before
using an API you're unsure of (`params` are Promises, `middleware` is now `proxy`).

## Where things are

See `docs/ARCHITECTURE.md` (code map, fairness design, security, research notes) and
`docs/SETUP-INSTAGRAM.md` / `docs/DEPLOY.md` for setup.
