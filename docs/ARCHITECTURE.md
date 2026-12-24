# Architecture — DiogoScents Giveaway Manager

A private web app for @diogoscents: import the comments from one of your own Instagram posts or
Reels, apply eligibility rules, draw winners fairly on the server, and keep a verifiable record.

## 1. Research summary (December 2026)

### Reference repositories

| Repo | License | How it gets comments | Winner picking | What we took |
|---|---|---|---|---|
| [o-mago/ig-giveaway](https://github.com/o-mago/ig-giveaway) | MIT | Facebook Graph API v19 (Facebook Login scopes) + one **unofficial** web endpoint | `math/rand`; `Random()` can pick the same winner twice; with "multiple entries" a user gets more chances per tag | Idea only: minimum-tag rule, blocklist, rolling-names animation |
| [andresayac/instapick](https://github.com/andresayac/instapick) | **No LICENSE file** (README says MIT, but no license file = all rights reserved by default) | **Scraping** Instagram's private GraphQL, optional logged-in session cookie | In frontend JS (not reviewed) | Nothing copied. Noted its risks: open image proxy / SSRF, hard-coded internal query IDs |
| [Janjiran/ig-comment-picker](https://github.com/Janjiran/ig-comment-picker) | **No license** | Third-party paid Apify scrapers | `Math.random` Fisher–Yates; comment-weighted when "unique users" is off | Idea only: audit summary, CSV export, keyword/mention filters |

**No code was copied from any of them.** Two have no license, so their code cannot be reused; the MIT
one is written in Go and uses the older Facebook Login permissions. All three either scrape Instagram
or use a non-cryptographic random generator; this app does neither.

### Meta / Instagram API

The app uses the **Instagram API with Instagram Login** (Business Login for Instagram), host
`graph.instagram.com`. It does not use the older Facebook Login permissions (`instagram_basic`,
`pages_read_engagement`, …), which are a different product.

Facts confirmed from Meta's documentation (first via search excerpts, then on 24 Dec 2026 by
reading the pages themselves: Instagram Platform overview, Create a Meta app, Get started, Business
Login, IG Comment and IG Media Comments references):

- Scopes: `instagram_business_basic`, `instagram_business_manage_comments`. These replaced the old
  `business_*` scope names, which were deprecated on 27 January 2025.
- Authorization code is valid **1 hour** and **single use**. Code → short-lived token by POST to the
  token endpoint with app ID, app secret and redirect URI; the response includes the token, the
  Instagram-scoped user ID and the granted permissions.
- Short-lived → long-lived token via `graph.instagram.com/access_token?grant_type=ig_exchange_token`
  (server-side only, uses the app secret). Long-lived tokens last **60 days**.
- Refresh via `graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token`: only when the
  token is **at least 24 hours old** and not expired; the refreshed token is valid 60 days from the
  refresh. Tokens not refreshed within 60 days expire for good.
- `GET /{media-id}/comments` returns **top-level comments only**; replies only through field
  expansion of `replies`. **Max 50 comments per query.** Results are reverse-chronological (v3.2+).
  Comments can't be filtered by time.
- Since 27 August 2024 the comment `username` field requires `instagram_business_manage_comments`.
- `comments_count` on the media includes replies and excludes the caption.
- **Standard Access** is enough for accounts you own or manage. Advanced Access (App Review +
  Business Verification) is only needed to serve other people's accounts. → No App Review for this app.
- Comment `from` = `{ id, username }`, where `id` is the commenter's **Instagram-scoped ID (IGSID)**:
  a stable per-account identifier, used as the dedupe key.
- **App Dashboard "Generate token" tokens are long-lived, valid 60 days** (login-flow tokens are
  short-lived, 1 hour). Current API version in Meta's examples: **v27.0** (the app's default).
- Meta's *Get started* example shows `/me` wrapped as `{"data":[{…}]}`; other pages show a flat
  object. The client accepts both.
- Meta app setup: use case **Other** → app type **Business** → add the **Instagram** product
  ("API setup with Instagram login"); the Instagram account added for tokens must be public.

Not confirmed from the docs (handled defensively in code, flagged here so nobody treats them as fact):

- That `from` is always returned under Standard Access. If Instagram rejects the field, the client
  retries without it and dedupes by normalised username (and says so on screen).
- **Commenter profile pictures are not available** from the comments endpoint (only the username).
  The app shows tasteful monogram avatars instead of pretending.
- Exact rate-limit numbers. The client retries with back-off on rate-limit errors (codes 4, 17, 32,
  613, 80002, HTTP 429) and stops with a clear message if they persist.
- No endpoint turns a post URL into a media ID, so the app walks the connected account's own media
  list and matches the shortcode (which also guarantees the post is yours).

## 2. Stack

| Layer | Choice | Why |
|---|---|---|
| App | **Next.js 16** (App Router, React 19, TypeScript) | One project for UI + server routes; server-only secrets |
| Database | **SQLite** via `better-sqlite3` (one file) | No database server to run; constraints & triggers enforce the rules |
| Validation | `zod` | Every rules payload validated on write and on read |
| Randomness | `node:crypto.randomInt` | Cryptographically secure, rejection-sampled (no modulo bias) |
| Hashing | SHA-256 over canonical JSON (Node `crypto` on the server, WebCrypto in the browser) | Anyone can recompute |
| Tests | Vitest | 61 automated tests |
| Fonts | Instrument Serif (headlines, from the DiogoScents brand fonts) + Inter (interface) | Editorial + clean |

## 3. Code map

```
src/lib/core/            pure logic, no I/O (unit-tested)
  normalize.ts           usernames, @mentions, whole-word keyword matching
  eligibility.ts         group comments → unique participants → apply rules
  rules.ts               rule schema + defaults (oneEntryPerParticipant is literally `true`)
  draw.ts                partial Fisher–Yates with crypto.randomInt
  canonical.ts           canonical JSON + SHA-256 (works in Node and browsers)
  verification.ts        snapshot / config / record formats + verifyBundle()
  csv.ts                 CSV with spreadsheet-formula protection
src/lib/instagram/       official API client, OAuth helpers, URL parser, demo data source
src/lib/server/          database, auth, token encryption, giveaway service
src/app/                 pages and API routes
scripts/verify.mjs       standalone verifier (no app code) for verification files
```

## 4. How fairness is guaranteed

1. **One entry per account, in the database.** Comments are grouped by Instagram account ID
   (`from.id`), falling back to the lower-cased username. `participants` has
   `PRIMARY KEY (giveaway_id, participant_key)` plus a unique index on the account ID, so a second
   row for the same person cannot exist. The rule setting is a literal `true` in the schema: it can't
   be turned off, even by a crafted request.
2. **Eligibility per person, not per comment.** All of a person's comments are checked; they qualify
   if at least one comment meets every rule. All original comments are stored for audit.
3. **The server draws.** `POST /api/giveaways/:id/draw` runs one SQLite *IMMEDIATE* transaction:
   re-evaluates from stored comments → builds the eligible snapshot (sorted by key) → checks it
   matches the fingerprint that was on screen → `crypto.randomInt` partial Fisher–Yates for winners,
   then backups (picked people are removed from the pool) → writes the draw record → marks the
   giveaway drawn. The browser only animates towards the result it receives.
4. **Only once.** `draws.giveaway_id` is a primary key; triggers make draw records immutable and
   freeze comments, participants and rules once drawn; drawn giveaways cannot be deleted.
5. **Verifiable.** Three SHA-256 fingerprints: participant snapshot, configuration (rules, post,
   counts), and the draw record (timestamp, algorithm version, both fingerprints, winner IDs). The
   snapshot fingerprint is shown on the draw screen **before** the draw. The verification file can be
   checked on the Verify page (in the browser, nothing uploaded) or with `npm run verify`.

What verification proves and doesn't: it proves the list, rules and winners weren't changed after the
draw and that every winner was on the list once. It cannot replay the random choice (that would need a
public randomness beacon or commit-reveal seed; a possible future upgrade).

## 5. Security

**Local install (the default for @diogoscents):** `Start Giveaway Manager.bat` → `scripts/local.mjs`
starts the server on **127.0.0.1 only** with `LOCAL_ONLY=1`, so other devices can't connect and no
password is required. `src/proxy.ts` additionally rejects any request whose `Host` isn't
localhost/127.0.0.1, which blocks DNS-rebinding attacks from malicious websites. The Instagram
connection is made by pasting a Dashboard token, so no app secret is stored at all.

**If ever put online:**

- Whole app behind `APP_PASSWORD`; session = HMAC-signed, httpOnly, SameSite=Lax cookie (Secure in
  production); login brute-force brake; production refuses to run unlocked.
- Every API route checks the session; state-changing requests also check the `Origin` header.
- OAuth `state` parameter (random, httpOnly cookie, constant-time compare).
- Instagram token encrypted at rest with AES-256-GCM; never sent to the browser, logged or exported.
- App secret only used server-side. Pagination URLs are only followed on `https://graph.instagram.com`.
- Input validation with zod; parameterised SQL only; CSV formula-injection protection.
- Security headers: `X-Frame-Options: DENY`, `nosniff`, strict referrer policy, no `X-Powered-By`.
- `.env*`, `data/` and the database are git-ignored. Secrets never committed.
- Not done yet: a Content-Security-Policy header (needs nonces with Next.js inline scripts).

## 6. Phases — status

| Phase | Status |
|---|---|
| 1. Design system, dashboard, navigation, responsive UI | Done. Checked at 1360 px and on iPhone 14 size |
| 2. Instagram connection + official API | Local mode: pasted Dashboard token (no app secret). OAuth sign-in kept for an online install. Unit-tested against simulated Meta responses matching the current docs. **Not yet run against the real API**: needs your Meta app + token |
| 3. Comment retrieval, pagination, normalisation, dedupe | Done (comment + reply pagination, `from` fallback, missing-comment warnings) |
| 4. Eligibility filters + participant management | Done (table, search, filters, per-person comment history, CSV) |
| 5. Secure random drawing engine | Done (crypto.randomInt, chi-square uniformity tests) |
| 6. Winner animation + results | Done |
| 7. History, exports, certificates, verification | Done (certificate → PDF via print, results/participants CSV, verification JSON, Verify page, CLI verifier) |
| 8. Security review, tests, deployment | Review + 61 tests done. Deployment needs a host account (see DEPLOY.md) |
