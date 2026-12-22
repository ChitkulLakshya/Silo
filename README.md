# Silo

A focused Gmail client for your work account, built with Expo and React Native. Silo asks Google
for Gmail access only, so your work mail stays separate from Drive, Photos and everything else.

[![CI](https://github.com/ChitkulLakshya/Silo/actions/workflows/ci.yml/badge.svg)](https://github.com/ChitkulLakshya/Silo/actions/workflows/ci.yml)

> **Status: in active development.** The roadmap below separates what works from what is planned.

## What it does today

- Sign in with Google (Gmail access plus basic profile only); the token is kept in the iOS Keychain or Android Keystore
- Browse the inbox with infinite scrolling
- Open a message
- Swipe to archive, with an optimistic update that rolls back on failure
- Compose and send plain-text email

## Known limitations

- Sessions end when Google's access token expires (about an hour); there is no refresh yet
- Some messages with attachments or non-English text do not display correctly
- Times in the inbox list are placeholders, and the headline counts loaded messages rather than unread ones
- Reply, forward, search, star and the category tabs are not connected yet
- The web build is for development: sign-in lasts until reload, and message bodies need a native build

## Stack

Expo SDK 57 · React Native 0.86 · React 19 · TypeScript (strict) · Expo Router · TanStack Query ·
NativeWind · expo-secure-store

## Getting started

You need Node.js 22.13+, plus Android Studio or Xcode for native builds.

```bash
git clone https://github.com/ChitkulLakshya/Silo.git
cd Silo
npm install
cp .env.example .env
```

Fill in `.env` with OAuth client IDs from the [Google Cloud Console](https://console.cloud.google.com/apis/credentials).
Enable the Gmail API for the project and add your account as a test user on the consent screen. The
app identifier for both platforms is `com.chitkullakshya.zenmail`.

```bash
npm run android   # or: npm run ios, npm run web
```

## Project structure

```text
app/                 Screens and navigation (Expo Router)
  _layout.tsx        Providers, and the signed-in / signed-out split
  login.tsx          Sign-in
  (inbox)/           Signed-in screens: inbox list, message view, composer
src/
  components/        Login screen, inbox row, composer
  config/            Google OAuth settings
  context/           Session state
  hooks/             Gmail queries and mutations
  utils/             Gmail parsing, token storage
```

## Checks

```bash
npm run check
```

This runs the type-check and linter. CI runs both on every pull request and also builds the Android and
web bundles.

## Roadmap

1. ~~One working app, clean install, CI~~
2. Token refresh, correct message parsing, real dates and unread counts, reply/forward/search
3. Offline-first: SQLite as the source of truth, incremental sync, queued offline actions
4. Unit and end-to-end tests
5. Demo mode with sample data, dark mode, accessibility

## License

[MIT](LICENSE)
