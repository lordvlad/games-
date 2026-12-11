# Brain Jog

A small library of brain-jogging games for ages 3 to adult. Local profiles, adaptive difficulty, offline-first, no backend and no account: everything lives in the browser's `localStorage` (key `games:v1`).

Built with [Preact](https://preactjs.com/) + TypeScript, bundled by Bun. Live at <https://lordvlad.github.io/games-/>, with an Android WebView app (`games.apk`) next to it.

## Games

| Game | Levels | Adapts |
|---|---|---|
| Memory | 10 (2x2 up to 7x6, shorter previews, look-alike faces from level 8) | grid size, preview time, flip-back delay |

## How adaptation works

Each profile keeps a `rating` per game. A round scores 1-3 stars from its efficiency; 3 stars = +1 level, 2 = +0.5, 1 = -0.75. `floor(rating)` is the next level, so players settle where they win most rounds but still have to think. The age band chosen when creating a profile (3-5, 6-9, 10-15, 16+) only sets the starting level and pacing. See `src/core/adaptive.ts`.

## Adding a game

1. Create `src/games/<id>/` with a component taking `{ profile }` (look at `memory/Memory.tsx`: it plays rounds, calls `store.recordResult(id, { level, stars, maxLevel, startRating })`).
2. Add an entry to `GAMES` in `src/games/registry.ts` (name/hint strings go in `src/core/i18n.ts`).
3. Size boards with `useSize` + a fit function so they follow window resizes and orientation.

## Develop

```bash
bun install
bun run dev        # build + serve on http://localhost:8790 (PORT to change)
bun run check      # tsc
bun test
```

Everything under `public/` is copied into `dist/` by `scripts/build.ts`. `public/sw.js` precaches `ASSETS` (add new files there); CI stamps its cache name with the commit hash.

## Android

`bun run android` builds the web app and wraps `dist/` in a WebView app without Gradle (SDK at `$ANDROID_HOME`, default `/data/android-sdk`), writing `dist/games.apk`. The signing key `android/games-debug.keystore` is gitignored and created on first build (password `android`).

## Publish

Push to `main`: `.github/workflows/pages.yml` builds the app and APK and deploys `dist/` to GitHub Pages. Set the repo secret `ANDROID_KEYSTORE_B64` (`base64 -w0 android/games-debug.keystore`) so every CI build is signed with the same key and installs over the previous one; the run number is the versionCode.
