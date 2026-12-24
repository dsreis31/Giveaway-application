# DiogoScents Giveaway Manager

A private app for running fair Instagram giveaways on **@diogoscents**: import the comments from one
of your posts or Reels, set the rules, draw the winner(s) with a tasteful reveal, and keep a
certificate and a verification record for every giveaway.

![Winner reveal](docs/screenshots/winner-reveal.jpg)

## The fairness promise

- **One entry per Instagram account.** @john commenting 15 times = 1 entry. Enforced in the
  database, and the setting can't be switched off.
- **The server picks the winner** with a cryptographically secure random generator
  (`crypto.randomInt`). The animation only reveals the winner that was already chosen.
- **Each giveaway can be drawn once.** The record is locked afterwards.
- **Anyone can check it.** The participant list gets a fingerprint (SHA-256) that is shown *before*
  the draw and printed on the certificate. If one name changed afterwards, the fingerprint wouldn't match.

## How a giveaway works

1. **New giveaway** → pick the post (or paste its link) → comments are imported.
2. **Rules**: exclude yourself (on by default), replies (off by default), require tags, a keyword or
   hashtag, excluded accounts or words, number of winners (1) and backups (2).
3. **Draw** → confirm → the reveal.
4. **Results**: winners, backups in order, stats, certificate (save as PDF), CSV files and the
   verification file.

| Participants & rules | Results | Certificate |
|---|---|---|
| ![](docs/screenshots/participants-and-rules.jpg) | ![](docs/screenshots/results.jpg) | ![](docs/screenshots/certificate.jpg) |

*(Screenshots use the built-in demo data: fictional accounts.)*

## Getting started (Windows, runs only on your computer)

You need **Node.js** (LTS, from <https://nodejs.org>) and **Git** (already installed with Claude Code).

**First time** — open *Git Bash* and run:

```bash
cd ~/Documents
git clone https://github.com/dsreis31/Giveaway-application.git
```

The repository is private, so Git opens a GitHub sign-in window the first time: sign in as dsreis31.

**Every time** — open `Documents\Giveaway-application` and double-click
**`Start Giveaway Manager.bat`**. The first start installs and prepares everything (a few minutes);
after that it opens in seconds. Your browser opens the app; keep the black window open while you
use it and close it to stop the app.

**Updates** — in Git Bash: `cd ~/Documents/Giveaway-application && git pull`. Your giveaways are kept
(they live in the `data` folder, which updates never touch).

The app only answers on your own computer (127.0.0.1): nobody else on your Wi-Fi can open it, so it
doesn't need a password. Until you connect Instagram it runs in **demo mode**: a gold banner and
"Demo data" labels everywhere, and certificates watermarked "DEMO · NOT REAL".

- Connect @diogoscents: [docs/SETUP-INSTAGRAM.md](docs/SETUP-INSTAGRAM.md)
- How it's built, research notes, security: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Optional, if you ever want it online: [docs/DEPLOY.md](docs/DEPLOY.md)

**Back up** the `data` folder now and then (copy it to OneDrive/Google Drive): it holds every
giveaway and draw record.

## Commands

| Command | What it does |
|---|---|
| `npm run local` | Same as the .bat file: run privately on this computer |
| `npm run dev` | Developer mode with live reload |
| `npm test` | Run the automated tests |
| `npm run build` / `npm start` | Production build / server |
| `npm run verify -- file.json` | Check a verification file without the app |

## Limits (honest list)

- Uses Meta's official **Instagram API with Instagram Login**: works for posts on your own
  professional (Creator/Business) account. No scraping, no password storage.
- Instagram doesn't share commenters' profile photos with apps, so participants show initials.
- Instagram may not return every comment (e.g. hidden or deleted ones); the app shows Instagram's own
  count next to the number it retrieved.
- Following or liking can't be checked: the API doesn't expose who follows you or who liked a post.
