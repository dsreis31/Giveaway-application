# Putting the app online (optional)

> You don't need this: the app is set up to run privately on your computer (see README).
> This page is only for the future, if you ever want it reachable from your phone or anywhere.

The app is one Node.js server plus one SQLite file. Any host that runs a Docker image **and keeps a
persistent disk** works. Serverless hosts that wipe the disk (e.g. Vercel) are **not** suitable,
because the giveaway history lives in the database file.

Good fits: **Railway**, **Render** (with a Disk), **Fly.io** (with a Volume).

## Railway (simplest)

1. railway.app → *New project* → *Deploy from GitHub repo* → `dsreis31/Giveaway-application`.
   Railway finds the `Dockerfile`.
2. *Add volume* → mount path **`/data`**.
3. *Variables*: `APP_PASSWORD`, `SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, `INSTAGRAM_APP_ID`,
   `INSTAGRAM_APP_SECRET`, `INSTAGRAM_REDIRECT_URI`. Generate the two secrets with
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` (twice).
4. *Settings → Networking → Generate domain*. Your redirect URI is then
   `https://<that-domain>/api/instagram/callback`; put it in the variable **and** in the Meta app.
5. Open the domain, sign in with `APP_PASSWORD`, go to Settings → *Connect Instagram*.

Keep `TOKEN_ENCRYPTION_KEY` safe: if it changes, the stored Instagram token can't be decrypted and
you'll simply need to reconnect (giveaway history is not affected).

## Backups

Everything is in `/data/giveaways.db`. Download it from time to time (the draw records are what you'd
want if anyone ever questions a result; the verification files you downloaded are also proof).

## Running on your own computer

```
npm install
npm run setup     # choose a password, writes .env.local
npm run dev       # http://localhost:3000
```
