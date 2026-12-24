# Connecting @diogoscents (local install)

The app runs **only on your computer**, so you don't need hosting, an app ID or a secret. You
create a Meta app once, generate an access token in it, and paste that token into the app.
Until then the app runs in **demo mode** (sample data, labelled everywhere).

Steps checked against Meta's documentation on 24 December 2026
([Create a Meta app for the Instagram API](https://developers.facebook.com/documentation/instagram-platform/create-an-instagram-app),
[Get started](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/get-started)).
Meta renames buttons from time to time: if something looks different, send Claude a screenshot.

## Before you start

- @diogoscents is a **professional account** (Creator or Business) ✔
- The account must be **public**. Meta: *"Add an Instagram account. This account must be public."*
- A Meta developer account: go to <https://developers.facebook.com>, log in with Facebook, and
  accept the developer terms if asked (the first time it may ask you to verify a phone number or email).

## Part 1 — Create the Meta app (once, about 10 minutes)

1. Open <https://developers.facebook.com/apps> → **Create App**.
2. **Connect a business**: you can skip this for now. Meta says you can connect one "at any time";
   it's only needed to publish an app to the public, which you don't need.
3. **Use case**: select **Other** → **Next**.
4. **App type**: select **Business** → **Next**. (Meta: "Your app must be a business type app to be
   able to add the Instagram product.")
5. **App details**: name it e.g. `DiogoScents Giveaways`, add your email → **Next** / **Create app**.
6. On the app dashboard, find **Instagram** → **Set up**. "API setup with Instagram login" is added
   automatically. (Don't pick "API setup with Facebook login".)
7. Under **Generate access tokens**, click **Add account** and log in as **@diogoscents**.
   If Instagram asks you to accept a tester invitation, accept it.

You can **skip** the rest of Meta's page: webhooks, "Set up Instagram business login" (that's for
websites) and **App Review**. App Review is only for apps used by other people's accounts. Meta's
overview: *"If your app only serves your Instagram professional account or an account you manage,
Standard Access is all your app needs."*

## Part 2 — Get the token and connect (2 minutes)

1. In your Meta app: left menu **Instagram** → **API setup with Instagram login**.
2. Click **Generate token** next to @diogoscents, log in to Instagram, and **copy** the token
   (a long text that usually starts with `IGAA`).
3. Open the Giveaway Manager → **Settings** → paste it into the box → **Save token**.
4. You should see "Connected as @diogoscents" and the demo banner disappears.

Treat the token like a password: don't post it or send it in chat. The app stores it encrypted on
your computer.

## How long it lasts

Meta: *"Access tokens from the App Dashboard are long-lived and are valid for 60 days."* The app
renews it automatically (from the day after you paste it, at most once a day) every time you open
it. If you don't open the app for 60 days, generate a new token (Part 2) and paste it again: your
giveaway history is not affected.

## If something goes wrong

| What you see | What to do |
|---|---|
| "Your Instagram connection has expired or was revoked" | Generate a new token (Part 2) and paste it. |
| "missing a permission (instagram_business_manage_comments)" | In the Meta app, check Instagram → API setup → permissions include *instagram_business_manage_comments*, then generate a new token. |
| Comments import, but with no usernames | Same as above: Meta only gives usernames with *instagram_business_manage_comments*. |
| "Instagram is rate-limiting requests" | Wait 10–15 minutes and try again. |
| Fewer comments than Instagram shows | Normal for hidden/deleted/restricted comments. The app shows Instagram's own count next to the number imported. |

Meta also notes that "some features might not work properly" under Standard Access. If importing
your comments fails in a way not listed here, send Claude the message on screen.

## Optional: the "Connect Instagram" sign-in button

Only useful if you ever put the app online with an HTTPS address (see `DEPLOY.md`). It needs
`INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET` and `INSTAGRAM_REDIRECT_URI` in `.env.local`, and the same
redirect URL under *Set up Instagram business login → Business login settings → OAuth redirect URIs*.
