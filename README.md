# Silo

A focused Gmail client for your work account, built with Expo and React Native. Silo asks Google
for Gmail access only, so your work mail stays separate from Drive, Photos and everything else.

[![CI](https://github.com/ChitkulLakshya/Silo/actions/workflows/ci.yml/badge.svg)](https://github.com/ChitkulLakshya/Silo/actions/workflows/ci.yml)

> **Status: in active development.** The roadmap below separates what works from what is planned.

## What it does today

- Sign in with Google; expired access tokens refresh by themselves on Android and iOS
- Inbox, Starred, Sent, Promotions and Social, grouped by day, with the real unread count
- Search across all mail
- Read, reply (kept in the same conversation), forward, star, archive and delete
- Open attachments, and see pictures embedded in the text
- Undo for archive and delete
- Light and dark, following the device
- **Demo mode.** Try everything with made-up mail and no account
- **Works offline.** The inbox opens from the device, with the newest 30 messages saved in full. Archive, star,
  delete, reply and send without a connection; it all reaches Gmail when you are back online

## Try the demo

Choose **Try the demo** on the sign-in screen, or run it in a browser with no setup:

```bash
npm ci
npm run web
```

Things to try:

1. Press **Go offline**, archive an email and reply to another. The reply waits in the Outbox.
2. Press **Go online** and watch it move to Sent.
3. Open the "URGENT" email. It carries a script and a hidden tracking image, and Silo runs neither.

Only the server is replaced: the demo uses the same database, sync engine and screens as a real account. Its mail
lives in memory, separate from any saved mail, and nothing you send goes anywhere.

### Publish it

`.github/workflows/demo.yml` publishes the web version to GitHub Pages on every push to `main`, once you choose
**GitHub Actions** as the source under Settings > Pages. Adding `?demo` to the address opens the demo directly.

## Privacy and security

- **Saved mail is encrypted** (SQLCipher), with a random key kept in the iOS Keychain or Android Keystore, and is
  left out of Android backups
- **Silo stores no Google credentials.** Google's own SDK keeps the refresh token; Silo holds only the
  short-lived access token, in memory
- **Email content is treated as hostile.** Messages render with scripting off and behind a content security
  policy that blocks scripts, frames, forms and every network request
- **Tracking pixels are blocked.** Remote images load only when you ask for them
- **Senders cannot borrow a brand.** Avatars are initials, and the real address is always shown
- **Attachments are not kept.** Opening one downloads it and hands it to the app you choose. The temporary copy is
  removed when you open another or sign out
- **Signing out erases** all saved mail, and so does signing in with a different account

## Known limitations

- Syncs while the app is open, not in the background, and has no notifications
- Saved mail is not trimmed over time; signing out clears it
- Attachments need a connection, cannot be added to a message, and are left out of forwards
- HTML email keeps its white page in dark mode, since its colours assume one
- Not yet tested on a physical device or against a live Gmail account
- Messages are written in plain text
- On web, Google issues no refresh token, so you sign in again after about an hour, and
  mail is kept in memory only, so a reload clears it

## How offline works

```text
Screens  ──read──▶  MailStore (SQLite)  ◀──write──  SyncEngine  ◀──▶  Gmail API
   └──────change──────────▲
```

Screens only ever read the on-device database, so they behave the same with or without a connection.

- **A change and its delivery are one transaction.** Archiving updates the message and queues the request to
  Gmail together, so a crash cannot leave one without the other.
- **Only differences are downloaded.** Gmail's history API reports what changed since the last sync. If that
  history has expired, Silo starts over from the first page.
- **Local changes win until delivered.** Undelivered changes are reapplied on top of whatever Gmail reports, and
  if Gmail refuses one, the message goes back to its real state.
- **Email is never sent twice.** If the connection drops after "send", there is no telling whether it worked.
  Silo sends through a Gmail draft, which Gmail deletes on sending: a retry either sends it or finds it gone.

The tests in `src/__tests__/sync.test.ts` run this SQL against a fake Gmail and cut the connection at each of
these points.

## Stack

Expo SDK 57 · React Native 0.86 · React 19 · TypeScript (strict) · Expo Router · TanStack Query · SQLite ·
NativeWind · Google Sign-In · Jest · Playwright

## Getting started

You need Node.js 22.13+, plus Android Studio or Xcode for native builds.

```bash
git clone https://github.com/ChitkulLakshya/Silo.git
cd Silo
npm install
cp .env.example .env
```

In the [Google Cloud Console](https://console.cloud.google.com/apis/credentials):

1. Enable the Gmail API, and add your account as a test user on the consent screen.
2. Create an OAuth client for each platform you want to run:
   - **Android:** package `com.chitkullakshya.zenmail` and your signing certificate's SHA-1. Nothing goes in `.env`.
   - **iOS:** bundle ID `com.chitkullakshya.zenmail`. Put the client ID in `.env`.
   - **Web:** add `http://localhost:8081` as an authorized JavaScript origin and redirect URI. Put the client
     ID in `.env`.

Google Sign-In uses native code, so Silo runs in a development build rather than Expo Go:

```bash
npm run android   # or: npm run ios, npm run web
```

## Project structure

```text
app/                 Screens and navigation (Expo Router)
src/
  auth/              Google sign-in (native and web versions), session state
  mail/              On-device database and sync engine. No React, unit-tested
  demo/              Made-up mail and an in-memory Gmail, also used by the sync tests
  gmail/             API client, MIME parsing and building, safe HTML. No React, unit-tested
  hooks/             What screens use to read and change mail
  components/        Shared UI
  theme/             Light and dark colours
  utils/             Dates, dialogs, opening files
e2e/                 Browser tests of the web app (Playwright)
```

## Checks

```bash
npm run check
```

This runs the type-check, the linter, and the unit and component tests. The browser tests run the web app from start to
finish, and scan every screen for accessibility problems in light and dark:

```bash
npx playwright install chromium
npm run e2e:build
npm run e2e
```

CI runs all of these on every pull request, and also builds the Android bundle.

## Roadmap

1. ~~One working app, clean install, CI~~
2. ~~Token refresh, correct message parsing, real dates and unread counts, reply/forward/search~~
3. ~~Offline-first: SQLite as the source of truth, incremental sync, queued offline actions~~
4. ~~Component and end-to-end tests~~
5. ~~Demo mode with sample data~~
6. ~~Dark mode, accessibility~~
7. Attachments in new mail, notifications, a published Android build

## License

[MIT](LICENSE)
