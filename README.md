# Brain Train

A small library of brain-jogging games for ages 3 to adult. Local profiles, adaptive difficulty, offline-first, no backend and no account: everything lives in the browser's `localStorage` (key `games:v1`).

Built with [Preact](https://preactjs.com/) + TypeScript, bundled by Bun. Live at <https://lordvlad.github.io/games-/>, with an Android WebView app (`braintrain.apk`) next to it.

## Languages

English and German. The UI follows the browser language on first launch; the EN/DE button (home screen, player picker, new-player form) switches it and the choice is saved in the profile data. Strings live in `src/core/i18n.ts`: add a key to both tables (the type checker enforces it). The Play listing has `android/store/en-GB/` and `android/store/de-DE/`; push one with `bun run listing --lang de-DE --email <contact>`.

## Games

| Game | Levels | Adapts |
|---|---|---|
| Memory | 10 (2x2 up to 7x6, shorter previews, look-alike faces from level 8) | grid size, preview time, flip-back delay |
| Change | 10 (one item with whole-dollar prices, pick from 3 answers; then keypad, cents, up to 5 items, and from level 5 also "how much in total?") | basket size, price precision (1.00 down to 0.01), total, answer mode; 5 questions per round, stars from answers right first time |
| Shopping | 10 (pick 2 of 4 products that cost exactly your money, up to 5 of 12 with cent prices) | products to pick and on the shelf, price precision; 3 lists per round, going over the money counts as a mistake |
| Word search | 10 (5x5 with 3 short words across only, up to 14x14 with 14 words in all 8 directions; nouns, adjectives from level 5, verbs from level 7) | grid size, word count and length, directions; word tiers by age band; stars from speed |
| Number ladder | 10 (4 tokens up to 9, then up to 99; 2-3 colours, each its own ladder; from level 8 some colours count down, marked with a small arrow) | tokens, number range, colours, direction; stars from speed, wrong taps cost 2 s |
| Line | 10 (116 everyday figures sorted by effort: a heart, a fish, a house, a snail, a butterfly, a train ...) | which figure; start hint and vertex dots fade out; stars from attempts (lifting the finger ends an attempt; ages 3-5 may lift and carry on); an outline can be started anywhere on its line |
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

`src/games/line/shapes.ts` holds the library: food, plants, animals, household things, buildings and vehicles. Each figure is written as free strokes (SVG path data, circles, petals) in a 100x100 box; `fig()` in `build.ts` turns them into a graph, making a vertex wherever strokes cross, touch or end on each other (ends within 2.5 units are joined) and dropping plain bends. A figure must end up with 0 or 2 odd vertices to be drawable in one stroke: an outline is free, a line from outline to outline adds two odd ends, a loop hanging on one point (leaf, flame) and a circle crossing an outline are free; eyes and spots go in `dots`. `bun test` checks every figure is connected and drawable, its vertices are at least 7 units apart, and that a wobbly simulated finger completes each one in every orientation. Levels come from sorting by effort (`effort()` in `logic.ts`) into ten equal bands.

## Time keeping and stats

Every profile keeps activity counters per **calendar week** (local time, Monday key like `2026-12-07`) and per game: `profile.weeks[weekKey][gameId]` (`WeekStats` in `src/core/stats.ts`). Counters, not a round log: rounds, abandoned rounds, stars, points (`stars * level * 10`), active time in ms, tries, mistakes, level sum and max, and a weekday bitmask (for streaks and "days played"). That is about 150 bytes per game per active week, every update is O(1), and the newest 104 weeks are kept, so years of history stay far below the localStorage limit. Averages are derived (`levelSum / rounds`, accuracy `1 - mistakes / tries`); `weekTotals()` sums games. Personal bests for speed games live in `profile.games[id].bests[level]` (ms, penalties included).

Active time comes from a stopwatch in `GameShell` that pauses while the page is hidden. Time on a round that is restarted or left via back counts as time and, past 3 s, as an abandoned round. Games report `{ tries, mistakes, resultMs }` through `onDone(stars, detail)`. Profiles saved before this existed migrate to empty stats on load. No stats screen yet: read the data through `store.active().weeks`.

## Word search vocabulary

`src/games/words/vocab.ts` has English and German lists per part of speech in four tiers: 1 (ages 3-5: short picturable nouns, shown with an emoji), 2 (6-9), 3 (10-15), 4 (16+). The age band sets a vocabulary floor (tiny 1, kid 2, teen 3, adult 3) that holds at every level, so a teenager never gets "cat"; tiers reach up one more step from level 5, and lists relax step by step if a length range runs out. Older bands also get a larger minimum grid (5/6/8/8). The level table follows puzzle-maker and teacher guidance (no formal norms exist): pre-K 5x5 across only, 6-8 year olds across/down on about 10x10, diagonals from 7-8, backward words from about 10, grid size as the main difficulty dial. Teens, adults and anyone from level 6 can switch the word language (EN/DE, saved per profile) in the game; younger players get words in the UI language. Letters are a-z plus ä ö ü, no ß. Add words to the lists in `vocab.ts`; the tests check letters, duplicates and minimum counts per tier.

## Money games

Change and Shopping share `src/games/money.ts`: amounts are whole cents, the currency follows the UI language (USD for English, EUR for German; the arithmetic is the same), products are emoji with random play-money prices on the level's step. Change asks for the change (and from level 5 first for the total); Shopping generates a budget from a hidden subset of the shelf, so a solution always exists.
