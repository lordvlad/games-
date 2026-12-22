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
| Pairs | 16 (1 pair among 6 cards up to 7 pairs among 24, then turned symbols and look-alikes; levels 11-16 move: symbols spin (11), blink out of step (12), cards wander in small circles (13), then combinations up to 9 pairs among 28 cards that spin, blink and wander (16); no motion with reduced-motion) | cards on the table, pairs to find, spin/blink/drift speeds; stars from speed, wrong taps cost 2 s |
| Labyrinth | 10 (4x3 rooms with wide corridors, up to ~17x13; from level 4 loops give a second route, from level 5 stars must be collected before the goal opens) | rooms, dead-end length, loops, stars; stars from time against par and from steps beyond the shortest tour, by age band |
| Opposites | 10 (ages 6+: pick the antonym of one word among 2 up to 6 options; adjectives first, nouns from level 4, verbs from level 6; look-alike wrong options from level 7) | options, word tier, parts of speech, wrong-option similarity; 8 words per round, stars from first-try answers (weighs most) and speed against a par that tightens per option; wrong picks are mistakes; English or German words (the in-game EN/DE toggle is shared with Word search) |
| Odd one out | 10 (one of 4 to 8 options differs: identical pictures at level 1, single differences, counts and picture categories at 2-5, facts, even/odd, symmetry and turned or mirrored figures above; tiers T1-T8 of the odd-one-out engine) | tier, options per puzzle (4-8), ingredients (pictures, colours, shapes); 8 puzzles per round, stars from puzzles right at the first tap (weighs most) and speed; wrong taps are mistakes |
| Binero | 10 (4x4 with 9 givens up to 12x12 with 38; dark discs and light rings, no three alike in a row, equal counts, no equal lines; one unique solution each) | grid size, givens, and the dearest deduction needed (no-three, counting, lookahead, then uniqueness from level 8); one puzzle per round, tap a cell to cycle empty, dark disc, light ring (givens are grey and fixed), rule breaks tinted on levels 1-6 (a switch later), optional hint caps the stars; stars from mistakes (against the unique solution) and speed against a par per level and age band |
| Number pyramid | 10 (3 rows with sums up to 10, picking one of 3 numbers, up to 6 rows with sums into the hundreds and fewer given bricks; from level 7 difference pyramids, product pyramids and one more tall sum pyramid) | rows, number range, blanks, rule, typing instead of picking; one pyramid per round, any blank in any order, wrong numbers are mistakes and the brick stays open; stars from mistakes and time against a par from blanks, digits, rule and age band |
| Sudoku | 10 (4x4 with colour dots, each with its own mark inside, then 4x4 and 6x6 with dots for ages 3-5 and digits for the rest, then 9x9 from easy to hard) | grid size, clues (11 of 16 down to 22 of 81), hardest technique needed (naked single, hidden single, locked candidates, naked pair), highlights on/off; one puzzle per round, stars from wrong placements (a wrong symbol is shown for a moment and taken back), hints (1 hint caps at 2 stars, 2+ at 1) and time against a par per empty cell and age band |
| Word pieces (Bruchstücke) | 10 (ages 6+: join two words of two columns into a new word, 3 pairs up to 8; extra words that fit nothing from level 4, look-alike links from level 6, the second piece on the left from level 7; levels 9-10 chain three columns into words of three pieces) | pairs, extra words, look-alike links, order, linking elements (German), compound tier by age band; stars from mistakes and speed against a par scaled per band; English or German (shared in-game EN/DE toggle) |
| Dice walk (Würfelweg) | 10 (1 roll on a 3x3 board up to 20-25 rolls with revisits on 6x6; top face only, then top / bottom / front, then any of the six places; from level 5 any of the 24 start positions, on level 10 only two faces are shown) | board size, path length, turns, crossings, which place is asked, shown faces; one puzzle per round, tap the pip face you expect (wrong taps are mistakes and grey out), the eye button rolls the die along the path and caps the stars at 1; stars from mistakes (first try 3, second 2, then 1) and time against a par that grows with the rolls, scaled per age band |
| Number path (Zahlenpfad) | 10 (12 circles, route 1 to 5, up to 60 circles, route 1 to 20; level 9 counts down or in twos / fives, level 10 also in twos) | circles, how far to count, the counting rule, how deep wrong routes run; one puzzle per round, drag or tap from a 1 along the lines to the next number, wrong neighbours are mistakes, a hint caps the stars at 2; stars from mistakes and time against a par that grows with steps and circles, scaled per age band |
| Maze friends (Freunde verbinden) | 13 (3x3 with 2 pairs of emoji friends up to 8x8 with 8-9 pairs, look-alike faces from level 5; levels 11-13: the three visible faces of a cube, 27 / 48 / 75 dots with 3-9 pairs) | grid or cube size, pairs, shortest path length, how many friends look alike; one puzzle per round, press a friend and drag through the dots to its partner so that every dot is used, a path cut by another path or a full board with dots left empty is a mistake, a hint draws 3 dots of the solution and caps the stars at 2; stars from mistakes and time against a par from dots and pairs, scaled per age band |
| Traffic jam (Autostau) | 10 (6x6 sliding-car puzzle in the style of Rush Hour: 5 vehicles and a solution of 1-3 drags up to 12 vehicles, four of them trucks, and 15+ drags) | vehicles on the board, trucks, fewest drags a solution needs; one puzzle per round, drag a car or truck along its lane (or tap it and tap where it should go) until the red car reaches the exit on the right edge, undo and "start again" buttons, no hint; stars from the drags made against the optimum (3 within par plus a slack that grows from 1 to 4 with the level, 2 within 1.6 x par, else 1); the youngest age band never gets past level 4 |

## How adaptation works

Each profile keeps a `rating` per game: `level + threes / 3`, where the fraction counts 3-star rounds collected at the current level. A level is left upwards only after three 3-star rounds there; 2 stars change nothing, 1 star takes one collected round back, and with none collected drops a level (landing one 3-star round short of climbing again). The result dialog shows the three collection dots. The age band chosen when creating a profile (3-5, 6-9, 10-15, 16+) only sets the starting level and pacing. See `src/core/adaptive.ts`.

## Adding a game

1. Create `src/games/<id>/` with a component taking `{ profile }` wrapped in `GameShell` (`src/ui/GameShell.tsx`: header, restart, win dialog and the adaptive level loop). Your round component renders one board at the given level and calls `onDone(stars)`; see `memory/Memory.tsx` or `pairs/Pairs.tsx`.
2. Add an entry to `GAMES` in `src/games/registry.ts` (name/hint strings go in `src/core/i18n.ts`).
3. Size boards with `useSize` + a fit function so they follow window resizes and orientation.

## Develop

```bash
bun install
bun run dev        # build + serve on http://localhost:8790 (PORT to change)
bun run check      # bun --check (type check)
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

## Sudoku puzzles

`src/games/sudoku/logic.ts` makes every puzzle: a random full grid (randomised backtracking), then holes are dug in random order and a hole is kept only while a person's technique solver can still finish the puzzle with the level's techniques (naked single, hidden single, locked candidates = pointing and claiming, naked pair; always the easiest one that makes progress). That also proves the solution unique; `generate` double-checks with the exact backtracking solver (`countSolutions`, counted up to 2) and re-rolls unless the clue count and the hardest technique needed fall inside the level's range (`LEVELS`). Levels 1-4 are 4x4 (2x2 boxes), 5-6 are 6x6 (2x3 boxes), 7-10 are 9x9; ratings: levels 1-5 and 7 need naked singles only, 6 and 8 need hidden singles, 9 locked candidates, 10 a naked pair. Clue counts alone do not set the difficulty (full pencil marks make even 24 clues solvable by singles), so the technique is the main axis and the clues the second. Notes (pencil marks) exist on 9x9 only; highlights (row, column, box, same symbol, what a wrong symbol clashes with) start on up to level 8 and off on 9-10, and can be toggled. `bun test` checks unique solutions at every level over many seeds, the clue and technique ranges, solver results on known grids and the star rules. Method background: the usual technique order and the "hardest technique needed" rating used by sudoku sites and the SE rating; no third-party puzzle data is used.

## Word search vocabulary

The shared dictionary (`src/dict/`, see `docs/dictionary.md`) holds English and German words per part of speech in four tiers (`src/games/words/lexicon.ts` is the Word search view of it): 1 (ages 3-5: short picturable nouns, shown with an emoji), 2 (6-9), 3 (10-15), 4 (16+). The age band sets a vocabulary floor (tiny 1, kid 2, teen 3, adult 3) that holds at every level, so a teenager never gets "cat"; tiers reach up one more step from level 5, and lists relax step by step if a length range runs out. Older bands also get a larger minimum grid (5/6/8/8). The level table follows puzzle-maker and teacher guidance (no formal norms exist): pre-K 5x5 across only, 6-8 year olds across/down on about 10x10, diagonals from 7-8, backward words from about 10, grid size as the main difficulty dial. Teens, adults and anyone from level 6 can switch the word language (EN/DE, saved per profile) in the game; younger players get words in the UI language. Letters are a-z plus ä ö ü, no ß. Add words to the lists in `vocab.ts`; the tests check letters, duplicates and minimum counts per tier.

## Money games

Change and Shopping share `src/games/money.ts`: amounts are whole cents, the currency follows the UI language (USD for English, EUR for German; the arithmetic is the same), products are emoji with random play-money prices on the level's step. Change asks for the change (and from level 5 first for the total); Shopping generates a budget from a hidden subset of the shelf, so a solution always exists.

## Labyrinth

`src/games/maze/logic.ts` generates every maze procedurally (no data, no third-party material): a growing-tree carver where `bias` is the chance to extend the newest room (long winding dead ends, like a recursive backtracker) versus any room (many short stubs, like Prim), then a double sweep picks start and goal as the two ends of the longest corridor. Loops open walls whose rooms are far apart through the maze and whose cycle crosses the solution, so there really are two routes; stars sit off every shortest route, dead ends first. The grid shape follows the board (a portrait phone gets the maze turned 90 degrees). The pen is a point on the corridor centre lines, so walls stop it instead of failing the round, and a lifted pen can be grabbed again where it stopped. Stars: time against par (looking time plus ~0.45 s per room of the shortest tour, scaled 3x/1.8x/1.2x/1x for ages 3-5/6-9/10-15/16+) times an efficiency factor for steps beyond the shortest tour; tries are 1 plus detours (turning back) and wall bumps, mistakes the detours and bumps.

## Maze friends

A Number Link / Flow Free puzzle ("ABC Bağlamaca" in the printed book): a board of dots, some of them holding an emoji friend, each friend twice. Join every pair with a path along the lines between neighbouring dots; paths never touch or cross, and **every dot is used** (the book rule, on all thirteen levels). Levels 1-10 are square grids; levels 11-13 put the dots on the **three visible faces of a cube** (see "The cube tiers" below). Everything is generated (`src/games/friends/`, no puzzle data, no third-party material): the engine (`logic.ts`) works on an adjacency graph (`graph.ts`), so the grid and the cube are two instances of the same solver, generator and pen.

- **Layout first, then proof.** The usual Number Link generators build a complete cover first and keep only the ends of its paths as clues, then run a solver that counts solutions and throw the puzzle away when there is a second one (see the Puzzlemadness write-up "How we make Numberlink puzzles" and Thomas Ahle's `numberlink`). `layout()` grows paths one after another from the free dot with the fewest free neighbours (dead ends first), stepping mostly to the neighbour with the fewest free neighbours of its own; a path that leaves the free dots in pieces too small for a path is grown again, path ends swallow leftover dots, and two spare paths are joined where their ends touch. Paths may not touch themselves (the convention of the printed books and of Ahle's solver): a path running alongside itself can nearly always be rerouted, so this one rule lifts the share of unique boards from about 1 % to about 80 % at 7x7 with 7 pairs. On a graph the rule reads: a path is an *induced* path, non-consecutive dots of one path are never adjacent (on the cube that also covers the corner triangle and the folds).
- **Solver.** `countSolutions` reads the board as a choice of edges: a friend takes one edge, every other dot two, the chosen edges form no loop and never join two different pairs' friends. Unit propagation does most of the work (a dot with all its edges drops the rest; a dot with only as many edges left as it needs takes them all, so a dot with two ways in is a forced stretch of path; an edge that would close a loop or join two pairs is dropped); it branches on the dot with the fewest edges to spare, preferring one already on a path, counts up to 2 and gives up on a layout after 1500 nodes. `generate` keeps a layout only when the count is exactly 1, so **every board on every level has one solution**; no uniqueness is relaxed for the youngest levels. Tests cross-check the solver against a brute force and a second, colouring-based counter on grids and on the cube, and re-prove uniqueness for generated boards of every level over many seeds. The edge solver is 5-20 times faster than the older path-head search (8x8 with 8 pairs: about 1 ms instead of 15 ms), which is what makes the 75-dot cube possible.
- **Rule set: cover on every level.** The brief allowed "not every dot needs to be used" (Flow Free style) for levels 7-10. It stays out: uniqueness under that rule needs a second solver without the cover constraint, such boards are rarely unique (most generated Flow Free boards are unique only when every dot must be filled), and a single rule is easier to learn. Difficulty comes from size and pairs instead.
- **The check is a validity check.** `validate` accepts any set of paths that joins every pair, with steps between neighbouring dots (across the folds on the cube), no dot used twice and no dot left over (`missing` / `shape` / `cross` / `gap` say what is wrong); it never compares with the stored solution. With a unique solution the two are the same; the stored solution only feeds hints.
- **The pen** (Flow Free behaviour; pure functions `press` / `drag` / `release` / `nextCell` / `pickNeighbour`). Pressing a friend starts that pair's path afresh (a tap on a friend clears it); pressing the body of a path keeps it up to that dot and goes on from there, and letting go without moving clears the whole path; moving onto an empty dot extends, back onto the path's own dot retracts; moving onto another path **cuts it back to just before that dot** (a mistake); other friends are never overwritten; reaching the partner joins the pair, and a joined path only retracts. On the grid the finger snaps to the next dot in the dominant direction (it must be 0.6 dots from the tip's centre, so a wobble never skips a dot or flaps between two); on the cube `pickNeighbour` takes the neighbour whose screen direction best matches the finger's movement (largest cosine) and asks for the same 0.6 of that step, and a press grabs the nearest dot within 0.62 cell edges. A fast finger is followed one dot at a time. Completed pairs get a stronger tint, a soft pop and a check on their chip.
- **Mistakes and stars.** A mistake is a path cut by another path (at most once per path per stroke) or a board that joins every pair but leaves dots empty (they pulse pink). Up to `1 + floor((level - 1) / 3)` mistakes still earn 3 stars, up to three times as many 2; time counts against a par of `(4 + dots + 1.5 * pairs)` seconds times 3 / 1.8 / 1.3 / 1 for ages 3-5 / 6-9 / 10-15 / 16+ (3 stars up to about twice the par); the hint draws the next 3 dots of the solution for the pair that needs the fewest more (cutting what stands in its way) and caps the round at 2 stars. Tries are strokes that moved.
- **Friends and colours.** Levels 1-4 use clearly different animals and fruit; from level 5 a growing number of friends are look-alikes (cat / tiger / lion, dog / wolf / fox, mouse / hamster / rabbit, bear / panda / koala, ...: 2 at level 5 up to 8 at level 10, 3 / 6 / 8 on the cube levels). Each pair also gets one of nine pastel colours, so the friend is the second cue for colour-blind players. The grid board is the largest square that fits; a dot is at least 44 px at 5x5 on a 360 px phone and about 33 px at 8x8 in a landscape phone.
- **The cube tiers (levels 11-13).** The board is the surface graph of the cube: three faces (top, left, right) of n x n cells, 3 n^2 dots, two dots adjacent when their cells share an edge, *including across the three folds* (6 n(n-1) edges inside the faces, 3 n across the folds: 6 n^2 - 3 n in all; the hidden faces are not part of the puzzle, so the silhouette cells have 3 neighbours, the three outer corners 2). At the near corner, where all three faces meet, the three cells touching it are pairwise adjacent: a triangle, so the graph is **not bipartite** and has a cone-like singularity. That is the structural part of the new difficulty: flat-grid habits break (colour / parity counting of a checkerboard says nothing, an odd cycle exists, "straight on" turns into a different screen direction at a fold, and at the corner the four neighbours of a cell lie in four different directions, two of them only 60 degrees apart). The perceptual part is the picture: classic 30 degree isometric view, every cell a rhombus with unit edges in one of three tints (top lightest, left blue, right lilac), cells across a fold drawn touching so that paths bend naturally across them, a sheared outline instead of a square. Measured with the solver on unique boards of equal dot and pair count the cube needs roughly twice as much search (median nodes 68 vs 26 at 48 vs 49 dots with 5 pairs, 19 vs 7 with 6; propagation alone solves 14 % vs 28 % and 27 % vs 42 %), so it is a bit harder than a flat board of the same size, not just a different picture; the larger jump is the size: the cube levels have fewer pairs per dot than the flat top levels (9.4 dots per pair at level 13, 8 at level 10: median 77-381 solver nodes at level 13 against 5-10 at level 10).

| Level | Board | Pairs | Shortest path | Look-alikes |
|---|---|---|---|---|
| 1 | 3x3 | 2 | 3 dots | 0 |
| 2 | 4x4 | 3 | 3 | 0 |
| 3 | 4x4 | 4 | 3 | 0 |
| 4 | 5x5 | 4 | 3 | 0 |
| 5 | 5x5 | 5 | 2 | 2 |
| 6 | 6x6 | 5-6 | 2 | 3 |
| 7 | 6x6 | 6 | 2 | 4 |
| 8 | 7x7 | 6-7 | 2 | 5 |
| 9 | 7x7 / 8x8 | 7-8 | 2 | 6 |
| 10 | 8x8 | 8-9 | 2 | 8 |
| 11 | cube 3 (27 dots) | 3-4 | 2 | 3 |
| 12 | cube 4 (48 dots) | 5-6 | 2 | 6 |
| 13 | cube 5 (75 dots) | 8-9 | 2 | 8 |

Generation time (desktop, 400 seeds per level, p99): levels 1-10 at most 5 ms, level 11 7 ms, level 12 10 ms, level 13 34 ms (means 1 / 1.5 / 5 ms). Level 13 uses 8-9 pairs instead of 7-8: on 75 dots with 7 pairs a unique solution is so rare that generation took about 140 ms (p99), 30 ms on average; 8 and 9 pairs have p99 values of 40 and 15 ms. On the 360 px wide phone the cube is width-limited: a friend disc is 31 px at n = 5 (the board area is square-ish; a landscape phone only has about 230 px of height, which gives 19 px discs at level 13 and 27 px at level 12 on an 844x390 screen).

## Word pieces

A sheet is a page of the puzzle book "Bruchstücke": words in two columns (three at levels 9-10), join a left word with a right word so that a new word appears (BRIEF + KASTEN = Briefkasten). Drag from one card to the other or tap one and then the other; a good link stays drawn in a soft colour and the new word shows below, a wrong one shakes and counts as a mistake, tapping a joined card loosens it again. Short windows (a phone held sideways) move the formed words into the scrolling sheet.

`src/dict/data/{en,de}/combos.ts` hold the compounds, written by hand (no third-party data), in tiers like the word search: 2 (6-9), 3 (10-15), 4 (16+); about 100-150 pairs and 20-25 chains of three per language and tier set. `a+b` is "ab", `a+b+c` a chain. Bands use floor/ceiling 2-3 (kid) and 3-4 (teen, adult); levels reach up one tier from level 4 and two from level 7.

- **Validity lookup, not the intended pairing:** two cards fit when the dataset has their compound in either order (`joinWords`; Haus + Tür and Tür + Haus both work, the finished word shown is the dataset's). Sheets are built so that a complete assignment exists. Levels 1-5 have no other valid link at all (checked against the dataset); from level 6 some left words also make a word with a second right word (a look-alike). Those are fine to link, but if the choice leaves another word without any partner (`completable` runs a matching) it counts as one mistake, the cards turn amber and a hint says to tap a joined card to undo.
- **Extra words** (levels 4+) sit in the right column and make no word with anything on the left.
- **German linking elements** are part of the join, never of a card: `arbeit/s+zimmer` shows the plain cards ARBEIT and ZIMMER and the finished word "Arbeitszimmer" with the -s- coloured; `schule/-e+hof` drops the e (Schulhof); `sonne/n+blume`, `hund/e+hütte`, `friede/ns+taube`. The linked or cut forms (`arbeits`, `schul`) are no cards and no words (`joinWords("de","arbeits","zimmer")` is null). From level 4 sheets contain 1-3 such compounds.
- Cards are shown in capitals by CSS, so German `ß` becomes SS on screen only; the data keeps real spelling (`fuß`). Pieces are lower case; finished German words are shown with their capital.
- **Chains** (levels 9-10): a link is accepted when it belongs to some chain of three; once the middle word is tied to one neighbour, the other link must close exactly that chain. `bun test` checks that no sheet has a link that belongs to two chains and that every sheet can be finished.
- Stars: mistakes weigh `0.34 / sqrt(pairs / 3)` each (a stranded word counts like a wrong word) and speed against a par of about 2.4 s per pair (4 s per chain) plus 3 s, times 1.6 / 1.2 / 1 for the bands 6-9, 10-15, 16+.

## Opposites word list

`src/dict/data/{en,de}/antonyms.ts` hold about 200 English and 208 German antonym pairs, written by hand (no third-party data), per part of speech (`a` also holds adverbs and prepositions such as up / down, `n`, `v`) and tier: 2 (ages 6-9, hot / cold, push / pull), 3 (10-15, generous / stingy, ankommen / abfahren), 4 (16+, ephemeral / permanent, Tugend / Laster). Tier 1 does not exist: the game needs reading and starts at age 6. Each word sits in exactly one pair and both words of a pair are asked. Bands use the word-search tier floors (kid 2, teen 3, adult 3; ceilings kid 3, teen 4, adult 4), levels reach up one tier from level 5 and two from level 8, and higher tiers weigh more.

Wrong options must never be a second valid answer. Every word is excluded from sharing a question with the members of the clusters in `src/dict/data/{en,de}/kin.ts` it is on: each line is one meaning field of near-synonyms and loose second opposites ("hot cold freezing boiling summer winter"). Wrong options are drawn from other pairs only (at most one word per pair), from any word at levels 1-2, from the prompt's part of speech at levels 3-6, and from the same part of speech and tier with a length close to the answer's from level 7 on. German keeps `ß` (words are shown as written, never upper-cased) and the capital of its nouns. A new pair goes into `pairs.ts`; if it has near-synonyms or a second plausible opposite among the existing words, add them to a related line. `bun test` checks letters, duplicates, tier sizes, that related lines only name known words, and that no wrong option is ever related to the prompt or its answer (for every word, level and band).

## Odd one out

Every puzzle is made and proved by the odd-one-out engine (`src/oddone-engine`, see "Odd-one-out engine" below): exactly one of 4 to 8 options differs, and the engine's independent verifier has checked that no other option can be singled out by an equally good argument. The game is the engine's host: it builds the engine's dictionary, maps levels to requests, draws the scenes and keeps the stars.

- **Dictionary** (`engine-dict.ts`, built per language from the shared word dictionary, see `docs/dictionary.md`). Pictograms are the emoji pictures of `src/dict/data/pictures.ts` (about 200: name in both languages, dominant colour, handedness); a name that is a noun of the word dictionary borrows its spelling, its tier (-> familiarity 0.97 / 0.92 / 0.78 / 0.6) and its tags. Concepts are the tag tree (groups super, tags basic, sub tags sub; siblings disjoint), their on-screen names `data/tag-labels.ts`. Facts ("found in the sky / water / on the road / in the garden / on the farm") are one small shared table, `data/relations.ts`. Colours (12, with warm / cool / neutral families, every pair at least CIEDE2000 20 apart and 10 under simulated colour blindness) and shapes (25, symmetry measured from the outline by the engine) are in `palette.ts`, grown from the first game's five hues and six shapes. There are two compiled dictionaries per language because a shape frames a picture in the modes with pictures (PS, PCS: only eight compact frames, so a nested picture stays legible) and is a figure of its own in S and CS (all 25 shapes, no pictures).
- **Levels** (`levels.ts`). A level is a list of slots (tier, options, mode, weight); a round (8 puzzles) spreads the slots by weight in random order. Modes: P pictures, C colours, S shapes and their combinations. The youngest band plays T1 (levels 1-3) and T2 (4-10) with four options and 64 px touch targets whatever the level; every other band follows the table. The rule family inside a tier is the engine's choice.

| Level | Tier | Options | Modes | What the engine asks |
|---|---|---|---|---|
| 1 | T1 | 4 | P PC CS | one picture or shape differs from three identical ones (only words of dictionary tier 1) |
| 2 | T2 | 4 | P PC S CS PS | colour, shape, size or fill differs; a different count; a picture of another category |
| 3 | T2 | 5 | P PC PS PCS S CS | the same with five options |
| 4 | T3 | 5 | P PC PS PCS S CS | finer categories (a mammal among birds), more noise |
| 5 | T3 | 6 | P PC PS PCS S CS | the same with six options |
| 6 | T4 | 6 | P PC PS PCS S | facts (found in the sky ...) |
| 7 | T5 | 6 | P PS PCS S CS | even and odd number of pictures or sides, same inner and outer colour |
| 8 | T6 | 6 | P PC PS PCS | symmetry and regions, figures that are only turned |
| 9 | T7 | 7 | P PC PS PCS S CS | mirror images among more noise |
| 10 | T7 + T8 | 8 | P PS PCS CS (T7), S (T8) | the same with eight options, plus the expert shape puzzles of T8 |

  Starting levels stay as before (tiny 1, kid 2, teen 4, adult 5). Combinations the dictionary check does not call Ready are not used: colour-only puzzles (12 colours give too few distinct ones), S at T1, PS/PCS at T1 (one element per option), CS at T4, PC at T5 and T7 with eight options, S and CS at T6, and T8 with pictures (the engine finds no puzzle inside the T8 difficulty band for them).
- **Readiness** (`readiness.ts`, generated). `bun scripts/oddone-dict-report.ts [--write]` runs the engine's full validation (eight checks plus the probe of 200 trial puzzles per combination) for every slot the levels use, in both languages, and prints the matrix; `--write` stores status, surviving rule families and probe numbers. All 52 slots are Ready with 192-200 of 200 distinct puzzles. At runtime the game compiles only the level's combinations without the probe (some tens of milliseconds) and asks for exactly the stored families; a test fails when the data changed and the table is stale (`ODD_SEEDS=200 bun test test/oddone-engine-dict.test.ts` generates 200 seeds per slot and language; the default is 25).
- **Scenes** (`scene-layout.ts` pure geometry, `SceneSvg.tsx`). Every arrangement of the engine is drawn (single, row, scatter, ring, grid, nested, overlap, linked, split) with glyph, colour, fill (solid, outline, striped), size, turn and mirror, each element at least as large as the engine assumed when it proved the puzzle. Pictures keep their own artwork when the scene says so; a picture in another palette colour, or one without a colour of its own (vehicles, clothes, tools: neutral ink), is drawn as a duotone of that colour (an SVG filter) so no platform emoji colour leaks into a puzzle. Every option sits in the same white square tile (`board.ts`: the engine's suggested layouts 2x2, 3+2, 3x2, 4+3, 4x2, transposed for portrait, the larger tiles win; 44 px minimum, 64 px for T1-T2; each tile's `aria-label` is the engine's neutral description from the labels).
- **Explanations.** A wrong tap shakes and dims the tile. After a puzzle that needed more than one try (not for the youngest band, who cannot read) the engine's explanation, in the player's language, is shown under the board until the player taps on; reading time does not count towards the pace.
- **Tests.** `test/oddone-engine-dict.test.ts` (pictures table, palette, dictionary builder, readiness table, every slot generates in both languages, independent verification, descriptions and explanations), `test/oddone-levels.test.ts` (level table, tiny band, schedule, stars, par), `test/oddone-render.test.ts` (scene layout, board layout).

## Binero

`src/games/binero/logic.ts` (Binero / Binairo / Takuzu, no third-party data): fill the grid with dark discs and light rings so that no more than two alike touch in a row or column, every row and column has as many discs as rings, and no two rows and no two columns are equal. Symbols differ in colour and shape (filled vs hollow), so colour blindness is no obstacle. Puzzles are generated: a random complete grid (rows drawn from the table of balanced, triple-free lines, checked against the columns), then cells are emptied in random order for as long as the rest can still be solved by a *person-style* solver without guessing; `solutions()` (propagation over all lines plus branching, counting up to 2) double-checks that exactly one solution is left, and `bun test` repeats that over 30 seeds per level, against a brute-force solver on small boards. The solver rates a puzzle by the dearest technique it needed: 1 no three alike (pairs and gaps), 2 counting (a line with all its n/2 of one symbol), 3 lookahead (list every way to finish one line, keep what they share), 4 uniqueness (ways that would copy a finished line are crossed out too; this is where the "no equal lines" rule is used as a deduction). The generator accepts a level's puzzle only if it needs at least the level's floor and at most its ceiling.

| Level | Grid | Givens (empty) | Technique needed |
|---|---|---|---|
| 1 | 4x4 | 9 (7) | no three alike only |
| 2 | 4x4 | 6 (10) | up to counting |
| 3 | 6x6 | 16 (20) | up to counting |
| 4 | 6x6 | 12 (24) | counting, lookahead |
| 5 | 8x8 | 26 (38) | counting, lookahead |
| 6 | 8x8 | 20 (44) | lookahead |
| 7 | 10x10 | 34 (66) | lookahead |
| 8 | 10x10 | 28 (72) | uniqueness |
| 9 | 12x12 | 50 (94) | uniqueness |
| 10 | 12x12 | 38 (106) | uniqueness |

Touch scheme: a tap on a cell cycles it empty, dark disc, light ring, empty. Because cycling passes through the wrong symbol on the way to the right one, a symbol only counts as a mistake once it has stayed on its cell for 1.2 s. Given cells and hint cells are fixed. Rule breaks (three alike, too many of a symbol in a line, two equal finished lines) are tinted as they appear on levels 1-6; from level 7 they are off and an eye button switches them on (a full board that is wrong always shows them). A symbol left standing that differs from the unique solution is a mistake, silently: the board only ever says which rules are broken, never which cell is wrong. The bulb fills the first cell a person could deduce from the correct cells on the board (wrong cells count as empty); one or two hints cap the round at two stars, more at one. Stars: mistakes weigh more on small boards (`1 / (1 + mistakes / (2 + empty / 16))`), time counts only beyond a par of `(4 + empty * (1.2 + 0.15 * level))` seconds scaled per age band (3 / 1.8 / 1.2 / 1), down to a factor 0.5 at three times par. Grid cells stay near 28 px on a 390 px wide phone at 12x12 (the gaps shrink, not the cells).

## Number pyramid

`src/games/pyramid/logic.ts` (Zahlenmauer, no third-party data; level steps follow German primary-school practice: 3 rows to 10/20 in year 1, 4 rows to 100 in year 3, 5 rows to 1000): a brick is the sum of the two bricks under it. Puzzles are generated from a random complete pyramid whose bottom neighbours differ, then bricks are hidden one at a time in a random (or bottom-first, or apex-first) order and a hiding is kept only if the rest can still be **worked out by deduction** (`deduce`): starting from the shown bricks, any triple "brick + its two supports" with two members known (or narrowed to a few candidates, which is how difference pyramids need a second look) tells the third. If every brick ends with one candidate the solution is unique among whole numbers >= 0 and every blank is a step-by-step deduction, never a guess. `bun test` cross-checks this against an independent brute force over all bottom rows, the rank of the shown bricks for sum pyramids, and a random soundness test.

| Level | Rows | Rule | Largest brick | Blanks |
|---|---|---|---|---|
| 1 | 3 | sum, bottom row shown, pick of 3 | 10 | 3 |
| 2 | 3 | sum, pick of 3 | 20 | 3 |
| 3 | 4 | sum | 40 | 4-5 |
| 4 | 4 | sum | 100 | 5-6 |
| 5 | 5 | sum | 200 | 7-9 |
| 6 | 5 | sum, apex shown, bottom row mostly hidden | 300 | 8-10 |
| 7 | 4 | difference (sign-free) | 40 | 5-6 |
| 8 | 4 | product, factors 2-4 | 2500 | 4-6 |
| 9 | 5 | difference | 50 | 6-9 |
| 10 | 6 | sum | 999 | 11-15 |

A pyramid with n bottom bricks needs at least n shown bricks (the generator takes what it can get). The first blank is selected; a correct number moves to the next blank (bottom row first, then up), a tap picks any other blank. Levels 1-2 offer three numbers to tap, later levels a keypad (the keyboard works too). The player's own numbers are drawn in a handwriting face on pale paper so they differ from the printed givens.

## Dice walk

Modelled on the puzzle-book page "Logikrätsel - Der Würfel": a die stands on a square board, a red path with arrows leads over it to a shaded end cell, and the die is tipped 90 degrees in the direction of every arrow (rolled over its edge like a real die, not slid). Which number is on top at the end? Everything is generated (no third-party data).

- **The die** (`src/games/dice/logic.ts`): a standard die, opposite faces add up to 7, with one fixed handedness: 1, 2, 3 run counterclockwise round their corner seen from outside (a "right-handed" die, the usual Western one; the mirror die is never used). `Orient` says which pip count lies on each of the six places (up, down, N, E, S, W); `roll` moves the values round a four-cycle per direction. There are 24 legal positions (`ALL_ORIENTS`). `matrixOf` turns an orientation into the CSS `matrix3d` of the cube, so the 3D die on screen is rigid: pips, hand and all.
- **The view** is the book's: the board turned 45 degrees and tilted 52 degrees (`rotateX(52deg) rotateZ(45deg)`, no perspective, so it is isometric), the NW corner at the top, north up-right, east down-right. A die at rest shows top, front-left (south) and front-right (east). Below the board the start position is shown again as a large die, next to a small see-through die with the asked place painted (top, bottom, front-left, front-right, back-left, back-right) and the six pip faces to tap. Rolling is a CSS 3D animation: the cube turns 90 degrees about the bottom edge it tips over (the cube is smaller than the cell, so it slides the rest), and at the end of each roll the finished pose replaces the animation, so no pop. "Show me" (eye) reveals every face and rolls the die along the path (about 0.6 s per step), capping the round at 1 star; after a correct answer a quick replay runs, unless "show me" already was used.
- **Puzzles**: a random walk over grid lines that never uses a line twice (so arrows never overlap; cells may be crossed again and again) and never ends on its start cell, then a random start position and a random question; rejected until the level's turns and revisits are met.

| Level | Board | Rolls | Path | Asked | Start |
|---|---|---|---|---|---|
| 1 | 3x3 | 1 | straight | top; the answer is one of the numbers shown | smallest visible number on top |
| 2 | 3x3 | 2 | straight or one turn | top | smallest visible number on top |
| 3 | 3x3 | 3-4 | 1+ turn | top | smallest visible number on top |
| 4 | 4x4 | 4-5 | 2+ turns | top | smallest visible number on top |
| 5 | 4x4 | 6-7 | 3+ turns | top, bottom, front | any of the 24 |
| 6 | 5x5 | 7-9 | 3+ turns | top, bottom, front | any |
| 7 | 5x5 | 10-12 | winding, 1+ cell crossed again | any of the six places | any |
| 8 | 5x5 | 12-14 | 2+ cells crossed again | any | any |
| 9 | 5x5 | 15-19 | 3+ cells crossed again | any | any |
| 10 | 6x6 | 20-25 | 4+ cells crossed again | any | any, only two faces shown (the third shows "?") |

Level 10 hides one of the three visible faces. The two shown faces plus the opposite-sum rule leave the die fixed only up to its mirror image, so the generator re-runs the path on the mirror die (the hidden pair swapped) and keeps the puzzle only if the answer is the same: the player never has to know which hand a die has. Level 1 needs no opposite-sum reasoning at all for a 5-year-old.

Stars: mistakes (first try 3, second 2, then 1), and time against a par of `(4 + 2 * rolls + 2 if the asked place is not the top) * pace` seconds with pace 3 / 1.8 / 1.25 / 1 for the bands 3-5 / 6-9 / 10-15 / 16+: at par or better costs nothing, about twice par drops to 2 stars, well beyond to 1. The lower of the two counts; "show me" caps at 1. `test/dice.test.ts` checks the generator against an independent re-implementation of the die (3x3 rotation matrices), opposite sums and hand in every position, path adjacency and step ranges, turns and revisits, the question sets per level, the mirror check of level 10 and the star rules.

## Number path

Modelled on the "Hidden Number Path" puzzle (Math = Love, printable in many versions; "Zahlen verbinden" for pre-schoolers is a different, dot-to-dot puzzle): circles holding numbers are joined by lines and exactly one route leads from a 1 along the lines to a neighbouring 2, then a 3, and so on up to N, each circle used once. Everything is generated (no third-party data), in `src/games/numpath/logic.ts`:

- **Circles:** blue-noise scatter (best-candidate sampling, then repulsion until no two centres are closer than 2.7 radii) inside a board shape |x|^p + |y|^p = 1: a circle (p = 2) up to level 5, bending towards a rounded square (p = 3.6 at level 10) so that 60 circles stay big (diameter 8.4 of 100 board units, about 28 px on a 360 px phone, 33 px on 390 px; level 1 has 16 units).
- **Lines:** the Gabriel graph of the points (an edge stays if no third point lies in the circle on its diameter), which is planar by construction and only has short lines, then the longest lines go while both ends keep 3+ lines and the network stays in one piece (mean 3.0 lines per circle at level 1, 3.9 at level 10). `bun test` checks that no two lines cross and none runs through a circle.
- **Numbers:** a random self-avoiding route of N circles is planted, then every other circle gets a number such that the number of complete routes stays at exactly one. The solver is a dynamic programme over (circle, step): numbers strictly follow the rule, so a walk can never reuse a circle and counting walks is counting routes; it is cheap enough to try every candidate number of every circle (about 40 ms for the biggest puzzle). Candidates that would continue a wrong route are preferred, as are neighbours in the sequence and equal numbers side by side (`twins`), so wrong turns run deep and end in dead ends (`decoy` = longest wrong route, kept between `minDecoy` and `maxDecoy`). Each number occurs at most `ceil(circles / N) + 1` times. Rules that skip numbers (twos, fives) also scatter numbers the rule never visits (24, 41 ...).

| Level | Circles | Route | Wrong route at most |
|---|---|---|---|
| 1 | 12 | 1 to 5 | 3 circles |
| 2 | 16 | 1 to 6 | 4 |
| 3 | 20 | 1 to 7 | 5 |
| 4 | 26 | 1 to 8 | 6 |
| 5 | 32 | 1 to 9 | 8 |
| 6 | 40 | 1 to 10 (the printed puzzle) | 9 |
| 7 | 48 | 1 to 12 | 11 |
| 8 | 54 | 1 to 15 | 14 |
| 9 | 50 | 14 down to 1, or 2 to 24 in twos, or 5 to 50 in fives | 13 |
| 10 | 60 | 1 to 20, 20 down to 1, or 2 to 30 in twos | 19 |

The rule is one instruction: the first and the last number, an arrow with the step (+1, -1, +2, +5) and the number the pen needs next in a big bubble. Touch: press and drag from a first number (or tap circle by circle); a circle is accepted for the right number within 1.55 radii, a neighbour with the wrong number counts as a mistake only when the finger is on the circle itself, two slips within 0.6 s are one mistake, and the finger's path is walked in small steps so a fast swipe cannot skip a circle. Lifting keeps the route; dragging back over the previous circle or tapping any earlier circle steps back (the way out of a dead end); tapping another first number replaces a route that is only its start. The bulb lights the next circle of the solution (or, after a wrong turn, the last circle still on it) and caps the round at 2 stars. Stars: 0 mistakes 3, up to `2 + floor((level - 1) / 3)` mistakes 2, more 1, against time par `(5 + 2.2 * N + 0.2 * circles) * pace` seconds with pace 3 / 1.8 / 1.25 / 1 for the bands 3-5 / 6-9 / 10-15 / 16+; the lower of the two counts.

## Traffic jam

The sliding-car puzzle known as Rush Hour (the generator and the solver are original; only the idea is the classic): a 6x6 lot with cars (2 cells) and trucks (3 cells), each lying across or along and sliding only along its lane. The red car must reach the exit gap on the right edge of its row. Everything is generated, in `src/games/traffic/logic.ts`:

- **Board:** a vehicle is `{ lane, len, horiz }` and a position is one number (the first cell it covers along its lane), so a whole board is two small arrays and a board state is one integer (every vehicle a digit in its own radix, so even twelve cars are a number below 2^30 and a cheap hash key). The red car is vehicle 0, in row 3 or 4 (mirrored at random); no other vehicle lies along its row.
- **Moves:** one drag of any distance is one move; that is also what the solver counts. Dragging a vehicle out and back to where it began is no move; undo takes the last move back but the counter keeps it (an undone move was still made), and "start again" puts every vehicle back and keeps the count, so a puzzle cannot be explored for free. Touch: pointer events, the vehicle follows the finger and stops at the next vehicle or wall (one soft "miss" sound when pushed against a block), and snaps to a cell on release; a tap selects a vehicle and shows the cells it can reach as dots, a second tap on one of them moves it there.
- **Solver and generator:** breadth-first search over board states from a random *solved* board. Moves are reversible, so the states reachable from it form one component; a second search from all solved states of the component at once gives every state its optimal solution length. So one search tells the best length of every board of a layout, and the generator picks the start among the boards at a distance inside the level's window (a distance first, then a board at it). A layout whose deepest board is still too easy is changed by a hill climb: one vehicle is swapped for another random one (starting from the deepest board of the layout) and the change is kept when the new layout is at least as deep; after 18 changes without gain the climb restarts from a new layout; after 70 changes the deepest board seen is used (`inWindow` is false then). Components above 8000 boards are dropped without finishing (crowded boards, which make the deep puzzles, have small ones). `test/traffic.test.ts` checks the search against an independent solver working on the drawn text of the board, hand-made boards with known optima, legal boards, windows, the move rules and the star rules.
- **Stars:** moves against par (the optimum): 3 stars up to par + slack, with slack 1 at levels 1-3, 2 at 4-6, 3 at 7-9 and 4 at level 10; 2 stars up to 1.6 x par (at least one more than the 3-star limit); otherwise 1. The 3-star limit is shown next to the counter (a small flag). Time does not count. Tries are the moves made and mistakes the moves beyond par, which feeds the accuracy figure of the session summary.
- **Age bands:** start levels 1 / 2 / 4 / 5 for ages 3-5 / 6-9 / 10-15 / 16+. The 3-5 band keeps the climbing rating but is dealt boards of level 4 at most (par 6-8 with 8-10 vehicles); the board scales to the screen, so touch targets are as large as the screen allows.
- **Look:** soft top-down cars and trucks in pastel colours chosen to stay apart in lightness as well as hue (so that colour-blindness does not merge them), the red car with a white star and an orange arrow gap in the wall at the exit; driving off is a short animation before the result dialog. The next board is made while the dialog is up, so the higher levels do not stall.

| Level | Vehicles | Trucks at most | Fewest drags (window) | Measured: boards inside the window | Generation mean / median / 95th percentile |
|---|---|---|---|---|---|
| 1 | 5-6 | 0 | 1-3 | 100% (1: 52%, 2: 27%, 3: 21%) | 4 / 2 / 15 ms |
| 2 | 6-8 | 1 | 3-4 | 100% | 8 / 5 / 30 ms |
| 3 | 8-9 | 2 | 5-6 | 100% | 25 / 13 / 89 ms |
| 4 | 8-10 | 2 | 6-8 | 100% | 39 / 22 / 143 ms |
| 5 | 9-10 | 3 | 8-10 | 100% | 46 / 28 / 178 ms |
| 6 | 10-11 | 3 | 9-11 | 100% | 60 / 44 / 175 ms |
| 7 | 10-12 | 3 | 11-12 | 97% | 81 / 65 / 215 ms |
| 8 | 11-12 | 4 | 12-13 | 95% | 87 / 63 / 245 ms |
| 9 | 11-12 | 4 | 13-15 | 96% | 98 / 77 / 288 ms |
| 10 | 11-12 | 4 | 15 or more | 80% (the rest 9-14, mostly 13-14) | 146 / 120 / 354 ms |

The figures are 100 boards per level on a desktop machine (Bun); a phone will be slower (not measured), which is why the next board is generated while the result dialog is up. The windows were set from such runs: a level 10 window starting at 18 drags fell back to the deepest board found in about half of the cases with an earlier version of the climb, so it starts at 15.

## Settings (grown-ups)

The player picker (reached from the avatar on the home screen) carries the download and donate buttons and a gear that opens the settings after the same multiplication question the donate heart uses (`src/ui/Gate.tsx`). Settings lists every profile with: week-to-week stats (time, rounds, stars, accuracy, days played, newest first with the per-game split of an opened week), rename, reset (clears levels, stars and stats; keeps name, avatar, age group and word language) and delete; reset and delete need a second tap. The home screen itself no longer shows the download or donate buttons.

## Sessions and home screen

Every game runs as a short session: six rounds by default (fewer where one round already holds several questions or is long; see `src/ui/session.ts`), with dots in the footer for progress, then a summary (stars out of the maximum, each round's level and stars, total time, accuracy, level journey) where the player plays again or goes back to pick another game. Restarting a board does not use up a round. The home screen groups the games by category (`src/games/categories.ts`: memory and attention, logic and puzzles, words, numbers and money) in small tiles, three across on a phone and more on a tablet, each with the player's current level in the corner.

## Shared dictionary

`docs/dictionary.md` describes the one dictionary all four word games read (words with tiers, antonyms, related words, tags and pictures for odd-one-out, compound combinations, each in its own file); `src/dict/` implements it. To add or fix a word, edit `src/dict/data/<lang>/`.

## Odd-one-out engine

`src/oddone-engine/` is a pure library (no Preact, DOM, clock or `Math.random`; a seeded PRNG) that turns a dictionary of pictograms, colours, shapes, concepts and facts into odd-one-out puzzles for eight tiers (T1 age 3 to T8 adult expert) with 4 to 8 options; Odd one out is its host (see above). The specification is `tmp/Odd-one-out engine specification.html` (kept untracked). Five operations (`src/oddone-engine/index.ts`): `validate` (the eight checks, a Ready / Limited / Blocked status per tier, option count and mode, findings with code, severity, path, affects, measured, required and fix), `compile` (validate plus content hash, or a refusal), `generate` / `generateBatch` (one puzzle or a balanced batch, or a typed error) and `verify` (every option that can be singled out, by which rule, at what cost, plus the four acceptance tests; also for hand-made puzzles).

- **One answer.** `verify.ts` groups the options by the value of every facet (colour, size, count, concept partitions, "shows at least one X", relation facts, within-option matches, symmetry, regions, turns, conditional pairs ...). A single-member group beside a group of n - 1 is a *strong* rival, any other single-member group a *weak* one (cost + 2), conditional rules count as weak; unknown facts are completed every possible way and a rival they could create rejects the puzzle. The generator builds from a planted rule and is accepted only if this verifier, which sees the scenes and the dictionary but not the rule, finds exactly that option (`generate/engine.ts`: 50 repairs per attempt, 20 restarts, then `GENERATION_EXHAUSTED` naming the top rejection).
- **Extending.** A rule family is a `RuleFamily` (`rules.ts`, `defineFamily`): its facets and rules, evaluation to true / false / unknown, cost, explanation templates; register it in `families/index.ts` and give it a realiser in `generate/realisers.ts`. Tiers, thresholds and family prices are configuration (`policy` in the dictionary).
- **Tests.** `test/oddone-engine-*.test.ts` run on the reference dictionary `test/fixtures/oddone-reference-dict.ts` and cross-check the verifier with `test/oddone-engine-bruteforce.ts`, a separately written checker that shares no code with the engine. `bun scripts/oddone-soak.ts` is the specification's soak run (100,000 puzzles against the brute-force checker, 10,000 planted rivals, hidden rivals made by deleting facts, answer-position chi-square, timings); `--puzzles 2000 --planted 1000 --hidden 200` is a reduced pass.
- **Not covered by the proof:** arguments outside the engine's facets (a pun on item names), and the reference sheets of the specification that need full-resolution originals (only the shaded-triangles fixture is encoded).
