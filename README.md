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
- Changes appear instantly and are corrected if Gmail refuses them

## Privacy and security

- **Silo stores no credentials.** Google's own SDK keeps the refresh token; Silo holds only the short-lived
  access token, in memory
- **Email content is treated as hostile.** Messages render with scripting off and behind a content security
  policy that blocks scripts, frames, forms and every network request
- **Tracking pixels are blocked.** Remote images load only when you ask for them
- **Senders cannot borrow a brand.** Avatars are initials, and the real address is always shown
- **Signing out clears** all cached mail

## Known limitations

- Needs a connection; offline support is next on the roadmap
- Attachments are listed but cannot be opened, and forwards leave them out
- Images embedded in a message are not shown
- Messages are written in plain text
- On web, Google issues no refresh token, so you sign in again after a reload or about an hour

## Stack

Expo SDK 57 · React Native 0.86 · React 19 · TypeScript (strict) · Expo Router · TanStack Query ·
NativeWind · Google Sign-In · Jest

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
  gmail/             API client, MIME parsing and building, safe HTML. No React, unit-tested
  hooks/             Queries and optimistic mutations
  components/        Shared UI
  utils/             Dates, dialogs
```

## Checks

```bash
npm run check
```

This runs the type-check, linter and unit tests. CI runs all three on every pull request and also builds the Android and
web bundles.

## Roadmap

1. ~~One working app, clean install, CI~~
2. ~~Token refresh, correct message parsing, real dates and unread counts, reply/forward/search~~
3. Offline-first: SQLite as the source of truth, incremental sync, queued offline actions
4. Component and end-to-end tests
5. Demo mode with sample data, dark mode, accessibility

## License

[MIT](LICENSE)
