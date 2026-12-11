# Brain Train

A small library of brain-jogging games for ages 3 to adult. Local profiles, adaptive difficulty, offline-first, no backend and no account: everything lives in the browser's `localStorage` (key `games:v1`).

Built with [Preact](https://preactjs.com/) + TypeScript, bundled by Bun. Live at <https://lordvlad.github.io/games-/>, with an Android WebView app (`braintrain.apk`) next to it.

## Languages

English and German. The UI follows the browser language on first launch; the EN/DE button (home screen, player picker, new-player form) switches it and the choice is saved in the profile data. Strings live in `src/core/i18n.ts`: add a key to both tables (the type checker enforces it). The Play listing has `android/store/en-GB/` and `android/store/de-DE/`; push one with `bun run listing --lang de-DE --email <contact>`.

## Games

| Game | Levels | Adapts |
|---|---|---|
| Memory | 10 (2x2 up to 7x6, shorter previews, look-alike faces from level 8) | grid size, preview time, flip-back delay |
| Line | 10 (90 figures sorted by effort: a V, a fish, a pentagram, Venn rings, K7 ...) | which figure; start hint and vertex dots fade out; stars from attempts (lifting the finger ends an attempt; ages 3-5 may lift and carry on) |
| Pairs | 10 (1 pair among 6 cards up to 7 pairs among 24, then turned symbols and look-alikes) | cards on the table, pairs to find; stars from speed, wrong taps cost 2 s |

## How adaptation works

Each profile keeps a `rating` per game. A round scores 1-3 stars from its efficiency; 3 stars = +1 level, 2 = +0.5, 1 = -0.75. `floor(rating)` is the next level, so players settle where they win most rounds but still have to think. The age band chosen when creating a profile (3-5, 6-9, 10-15, 16+) only sets the starting level and pacing. See `src/core/adaptive.ts`.

## Adding a game

1. Create `src/games/<id>/` with a component taking `{ profile }` wrapped in `GameShell` (`src/ui/GameShell.tsx`: header, restart, win dialog and the adaptive level loop). Your round component renders one board at the given level and calls `onDone(stars)`; see `memory/Memory.tsx` or `pairs/Pairs.tsx`.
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

`bun run android` builds the web app and wraps `dist/` in a WebView app without Gradle (SDK at `$ANDROID_HOME`, default `/data/android-sdk`), writing `dist/braintrain.apk`. The signing key `android/braintrain-debug.keystore` is gitignored and created on first build (password `android`).

## Publish

Push to `main`: `.github/workflows/pages.yml` builds the app and APK and deploys `dist/` to GitHub Pages. Set the repo secret `ANDROID_KEYSTORE_B64` (`base64 -w0 android/braintrain-debug.keystore`) so every CI build is signed with the same key and installs over the previous one; the run number is the versionCode.

## Donate heart

The heart (home screen, bottom right) sits behind a maths question for grown-ups, then links to <https://ko-fi.com/waldemarreusch>: browsers show the link in the dialog, the APK hands it to the system browser (`AndroidBridge.openUrl` only accepts that exact URL). In browsers the heart appears over HTTPS or once the service worker controls the page. No third-party script is loaded.

## Google Play

Package `com.github.lordvlad.braintrain`, default listing language en-GB.

- **Bundle:** `bun run bundle` writes `android/dist/braintrain.aab` (upload key `android/braintrain-upload.keystore` + `android/upload-key.txt`, both gitignored: back them up).
- **Check/upload by hand:** `bun run play --track internal --status draft --dry-run`, drop `--dry-run` to commit.
- **Listing as code:** `android/store/en-GB/` (texts, 512 icon, 1024x500 feature graphic, 5 phone screenshots). `bun run listing --email <contact> [--dry-run]` replaces the Play listing with it.
- **Releases:** tag a commit on `main`, `git tag -a v1.0.0-RC1 -m "<release notes>" && git push origin v1.0.0-RC1`. `vX.Y.Z` goes to production (environment `play-production`, required reviewer), any suffix to the internal track (repo variable `PLAY_TEST_TRACK` = `alpha`/`beta` to change) plus a GitHub pre-release. versionCode is `100 + run number`; the tag message is the release notes (max 500 characters).
- **Secrets:** `PLAY_UPLOAD_KEYSTORE_B64`, `PLAY_UPLOAD_KEY_PASSWORD`, `PLAY_SERVICE_ACCOUNT_JSON`, `ANDROID_KEYSTORE_B64` (the sideload APK key; Play re-signs with its own key, so the two builds cannot update each other).
- Privacy policy: <https://lordvlad.github.io/games-/privacy.html>; the console's content rating, data safety, target audience etc. have no API and stay manual. The download icon on the website opens `guide.html` (join the testers group, then install from Play, or take the APK).

## Line figures

`src/games/line/shapes.ts` holds the library: each figure is a graph (vertices, curved edges) with 0 or 2 odd vertices, so one stroke covers every line exactly once; crossings away from vertices are fine. Builders in `build.ts` generate stars `{n/k}`, complete graphs, polygons in circles, nested polygons, Sierpinski triangles, flowers, circle arrangements (Venn rings) and self-crossing curves; the rest is hand-drawn. `bun test` checks every figure is connected and drawable, its vertices are well separated, and that a wobbly simulated finger completes each one in every orientation. Levels come from sorting by effort (`effort()` in `logic.ts`) into ten equal bands. To add a figure, add it to `SHAPES`.
