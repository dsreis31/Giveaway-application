# Connecting your real Instagram account

Until this is done, the app runs in **demo mode** with sample data (clearly labelled everywhere).

> Meta renames menus often. If a button below has a slightly different name, look for the closest
> match, or ask Claude to walk you through it with a screenshot.

## What you need

- Your Instagram account set to **Professional** (Creator or Business). Instagram app →
  Settings → *Account type and tools* → *Switch to professional account*.
- A free Meta developer account: <https://developers.facebook.com> (log in with Facebook).

## Steps

1. **Create the app.** developers.facebook.com → *My Apps* → *Create app*. Choose the use case for
   **Instagram** ("Manage messaging & content on Instagram"). App type: *Business*.
2. **Open Instagram setup.** In the app dashboard: *Instagram* → *API setup with Instagram login*.
3. **Copy the Instagram app ID and secret** shown there. These are *Instagram* app credentials, not
   the Facebook app ID at the top of the page.
4. **Permissions.** Make sure these two are added:
   `instagram_business_basic` and `instagram_business_manage_comments`.
   You do **not** need App Review: you're only using your own account (Standard Access).
5. **Add your account.** In the same page, *Add account* / *Generate token* and log in as
   @diogoscents. If Meta asks for a role, add @diogoscents under *App roles → Roles → Instagram
   testers*, then accept the invite in Instagram (Settings → *Website permissions* →
   *Apps and websites* → *Tester invites*).
6. **Redirect URL** (only for the "Connect Instagram" button, needs the app online with HTTPS):
   *Business login settings* → *OAuth redirect URIs* → add
   `https://<your app address>/api/instagram/callback`.
7. **Give the values to the app** (in `.env.local`, or the hosting provider's environment settings):
   ```
   INSTAGRAM_APP_ID=…
   INSTAGRAM_APP_SECRET=…
   INSTAGRAM_REDIRECT_URI=https://<your app address>/api/instagram/callback
   ```
   Restart the app. The demo banner disappears.
8. **Connect.** Settings → *Connect Instagram* → approve.
   *Running only on your laptop?* Instagram won't redirect to `http://localhost`. Use the
   **Generate token** button in step 5 instead, then paste the token in Settings → *Alternative:
   paste a token*.

## Good to know

- The token lasts 60 days and renews itself whenever you use the app (at most once a day). If you
  don't open the app for 60 days, just reconnect.
- The app only **reads**: it never posts, replies, deletes or messages.
- Instagram doesn't give apps the profile photos of commenters, so the app shows initials instead.
- Instagram may not return every comment (hidden, deleted or restricted ones). The app shows
  Instagram's own count next to the number retrieved, so you can see any difference.
