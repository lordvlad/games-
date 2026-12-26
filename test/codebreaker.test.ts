import { expect, test } from "bun:test";
import {
  codeSpace, consistent, cycle, EMPTY, freshRow, generate, hintCap, hintSlot, keyOf, LEVELS, levelCfg, opening, place, playOut, score, slack, starsForGuesses, threeStarGuesses, TINY_CAP,
  twoStarGuesses, type Code, type Guess,
} from "../src/games/codebreaker/logic";

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SYMBOLS = 8;
const sc = (code: Code, guess: Code) => {
  const s = score(code, guess, SYMBOLS);
  return [s.exact, s.near];
};

test("scoring: a table of known cases, repeats included", () => {
  const cases: [Code, Code, [number, number]][] = [
    // nothing in common, everything in common but in the wrong places, everything right
    [[0, 1, 2, 3], [4, 5, 6, 7], [0, 0]],
    [[0, 1, 2, 3], [1, 0, 3, 2], [0, 4]],
    [[0, 1, 2, 3], [0, 1, 2, 3], [4, 0]],
    // the code holds a symbol twice: a guess of four of it earns two pegs, not four
    [[0, 0, 1, 2], [0, 0, 0, 0], [2, 0]],
    [[0, 0, 1, 2], [3, 0, 3, 3], [1, 0]],
    [[0, 1, 2, 3], [0, 0, 0, 0], [1, 0]],
    // a symbol guessed twice that the code holds once: one peg only
    [[0, 0, 1, 2], [1, 1, 0, 0], [0, 3]],
    [[0, 1, 2, 3], [4, 4, 0, 0], [0, 1]],
    // exact matches are taken first, so they never steal a ring from a symbol that sits elsewhere
    [[0, 1, 1, 2], [1, 1, 1, 0], [2, 1]],
    [[0, 1, 2, 2], [2, 2, 2, 0], [1, 2]],
    [[0, 0, 1, 1], [0, 1, 0, 1], [2, 2]],
    // more of a symbol guessed than the code holds: rings only up to the code's count (three 1s guessed against two earn two rings)
    [[1, 1, 0, 2], [1, 0, 1, 1], [1, 2]],
    [[0, 0, 0, 1, 1], [1, 1, 1, 0, 0], [0, 4]],
    [[0, 0, 0, 1, 1], [0, 0, 1, 1, 1], [4, 0]],
  ];
  for (const [code, guess, [exact, near]] of cases) expect(sc(code, guess), `${code} vs ${guess}`).toEqual([exact, near]);
});

test("scoring: the 1296 codes of 6 symbols cut by the guess 1122 fall into Knuth's known classes", () => {
  const classes = new Map<string, number>();
  for (const c of codeSpace(levelCfg(7))) {
    const s = score(c, [0, 0, 1, 1], 6);
    const key = `${s.exact}${s.near}`;
    classes.set(key, (classes.get(key) ?? 0) + 1);
  }
  const known: Record<string, number> = { "00": 256, "01": 256, "02": 96, "03": 16, "04": 1, "10": 256, "11": 208, "12": 36, "20": 114, "21": 32, "22": 4, "30": 20, "40": 1 };
  expect(Object.fromEntries(classes)).toEqual(known);
});

test("scoring: the mask marks the exact slots, and the key of the youngest band is the mask, of the others the counts", () => {
  const s = score([0, 1, 2, 3], [0, 3, 2, 1], 4);
  expect(s.mask).toBe(0b0101);
  expect(s.exact).toBe(2);
  expect(keyOf(s, true)).toBe(0b0101);
  expect(keyOf(s, false)).toBe(2 * 8 + 2);
  // two codes that differ only in which slots are right share a classic key but not a positional one
  const a = score([0, 1, 2, 3], [0, 1, 3, 2], 4);
  const b = score([0, 1, 2, 3], [3, 1, 2, 0], 4);
  expect(keyOf(a, false)).toBe(keyOf(b, false));
  expect(keyOf(a, true)).not.toBe(keyOf(b, true));
});

test("code spaces have the size of the level: arrangements without repeats, symbols^slots with them", () => {
  const sizes = LEVELS.map(l => codeSpace(l).length);
  expect(sizes).toEqual([6, 6, 24, 24, 120, 360, 1296, 720, 16807, 32768]);
  for (const l of LEVELS.slice(0, 8)) {
    const all = codeSpace(l);
    expect(new Set(all.map(c => c.join(""))).size).toBe(all.length);
    if (!l.repeats) for (const c of all) expect(new Set(c).size).toBe(l.slots);
    for (let i = 1; i < all.length; i++) expect(all[i - 1].join("") < all[i].join("")).toBe(true);
  }
});

test("consistent set: exactly the codes that would have scored the same, and the code itself always stays", () => {
  const cfg = levelCfg(7);
  const code = [2, 0, 2, 5];
  const guesses: Guess[] = [[0, 0, 1, 1], [2, 2, 3, 3], [2, 0, 4, 5]].map(g => ({ code: g, score: score(code, g, cfg.symbols) }));
  let left = codeSpace(cfg);
  const sizes: number[] = [left.length];
  for (let n = 1; n <= guesses.length; n++) {
    left = consistent(codeSpace(cfg), guesses.slice(0, n), cfg.symbols, false);
    sizes.push(left.length);
    expect(left.some(c => c.join() === code.join())).toBe(true);
    for (const c of left) for (const g of guesses.slice(0, n)) expect(keyOf(score(c, g.code, cfg.symbols), false)).toBe(keyOf(g.score, false));
  }
  // an independent count of the first cut: codes that score the same against 0011 as the code does
  const mine = score(code, [0, 0, 1, 1], 6);
  const brute = codeSpace(cfg).filter(c => {
    const s = score(c, [0, 0, 1, 1], 6);
    return s.exact === mine.exact && s.near === mine.near;
  });
  expect(consistent(codeSpace(cfg), guesses.slice(0, 1), cfg.symbols, false).length).toBe(brute.length);
  // every clue narrows the set down, and three clues leave a handful
  expect(sizes[1]).toBeLessThan(sizes[0]);
  expect(sizes[2]).toBeLessThan(sizes[1]);
  expect(sizes[3]).toBeLessThanOrEqual(3);
});

test("tiny band feedback: the mask pins the right slots, so it leaves fewer codes than counts and keeps the code", () => {
  const cfg = levelCfg(3);
  const code = [3, 0, 2];
  const guess = [3, 1, 2];
  const g: Guess = { code: guess, score: score(code, guess, cfg.symbols) };
  expect(g.score.mask).toBe(0b101);
  // right in slots 0 and 2, wrong in slot 1: the only symbol left for slot 1 is 0
  expect(consistent(codeSpace(cfg), [g], cfg.symbols, true)).toEqual([[3, 0, 2]]);
  // counts alone (2 right, none elsewhere) also allow the guess with another slot wrong
  const counts = consistent(codeSpace(cfg), [g], cfg.symbols, false).map(c => c.join(""));
  expect(counts).toContain("302");
  expect(counts).toContain("310");
  expect(counts.length).toBeGreaterThan(1);
});

test("the reference player wins, uses only guesses that agree with all feedback, and never repeats itself", () => {
  const rng = seeded(7);
  for (const cfg of LEVELS.slice(0, 8)) {
    const all = codeSpace(cfg);
    for (let i = 0; i < 40; i++) {
      const code = all[Math.floor(rng() * all.length)];
      for (const positional of [false, true]) {
        const made = playOut(code, cfg, positional);
        expect(made[0]).toEqual([...opening(cfg)]);
        expect(made[made.length - 1]).toEqual([...code]);
        expect(new Set(made.map(g => g.join())).size).toBe(made.length);
        made.forEach((g, n) => {
          const before: Guess[] = made.slice(0, n).map(p => ({ code: p, score: score(code, p, cfg.symbols) }));
          expect(consistent([g], before, cfg.symbols, positional).length, `${cfg.level} step ${n}`).toBe(1);
        });
      }
    }
  }
});

test("every code of levels 1-8 is solved by the reference player within the level's guess limit, with room to spare", () => {
  for (const cfg of LEVELS.slice(0, 8)) {
    let worst = 0;
    for (const c of codeSpace(cfg)) worst = Math.max(worst, playOut(c, cfg, false).length);
    expect(worst, `level ${cfg.level}`).toBeLessThanOrEqual(cfg.guesses - 2);
  }
});

test("sampled codes of levels 9 and 10 are solved within the limit (only the rarest, worst codes come close to it)", () => {
  const rng = seeded(99);
  for (const cfg of LEVELS.slice(8)) {
    const all = codeSpace(cfg);
    for (let i = 0; i < 250; i++) expect(playOut(all[Math.floor(rng() * all.length)], cfg, false).length).toBeLessThanOrEqual(cfg.guesses);
  }
});

test("levels grow monotonically in the reference player's mean guesses", () => {
  const rng = seeded(5);
  const means = LEVELS.map(cfg => {
    const all = codeSpace(cfg);
    const sample = all.length <= 1296 ? all : Array.from({ length: 400 }, () => all[Math.floor(rng() * all.length)]);
    return sample.reduce((n, c) => n + playOut(c, cfg, false).length, 0) / sample.length;
  });
  for (let i = 1; i < means.length; i++) expect(means[i], `level ${i + 1} vs ${i}`).toBeGreaterThan(means[i - 1]);
  // the measured figures of the README (exhaustive for levels 1-8)
  expect(means.slice(0, 8).map(m => Math.round(m * 100) / 100)).toEqual([2.17, 2.5, 3.08, 3.67, 3.98, 4.15, 5.02, 5.04]);
});

test("par and stars: three within the slack, two up to 1.6 par, else one; hints cap; a lost round is one star", () => {
  expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(slack)).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 4]);
  expect(threeStarGuesses(5, 1)).toBe(6);
  expect(threeStarGuesses(5, 10)).toBe(9);
  expect(twoStarGuesses(5, 1)).toBe(8);
  // a small par: the two-star bound still lies above the three-star one
  expect(twoStarGuesses(1, 1)).toBe(3);
  expect(twoStarGuesses(2, 1)).toBe(4);
  const stars = (g: number, par = 5, level = 4, hints = 0) => starsForGuesses(g, true, par, level, hints);
  expect(stars(5)).toBe(3);
  expect(stars(7)).toBe(3);
  expect(stars(8)).toBe(2);
  expect(stars(9)).toBe(1);
  expect(stars(1)).toBe(3);
  expect(stars(5, 5, 4, 1)).toBe(2);
  expect(stars(5, 5, 4, 2)).toBe(2);
  expect(stars(5, 5, 4, 3)).toBe(1);
  expect(stars(8, 5, 4, 1)).toBe(2);
  expect(stars(9, 5, 4, 1)).toBe(1);
  expect(starsForGuesses(10, false, 5, 4, 0)).toBe(1);
  expect(hintCap(0)).toBe(3);
  expect(hintCap(1)).toBe(2);
});

test("generate: a random code of the level, repeat-free where the level says so, par from the reference player", () => {
  const rng = seeded(3);
  for (const cfg of LEVELS) {
    for (let i = 0; i < 25; i++) {
      const p = generate(cfg.level, rng);
      expect(p.cfg).toBe(cfg);
      expect(p.positional).toBe(false);
      expect(p.code.length).toBe(cfg.slots);
      for (const s of p.code) {
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThan(cfg.symbols);
      }
      if (!cfg.repeats) expect(new Set(p.code).size).toBe(cfg.slots);
      expect(p.par).toBe(playOut(p.code, cfg, false).length);
      expect(p.par).toBeLessThanOrEqual(cfg.guesses);
    }
  }
  // repeats really do occur on the levels that allow them, and the same seed gives the same code
  const repeating = Array.from({ length: 60 }, () => generate(7, rng).code).filter(c => new Set(c).size < c.length);
  expect(repeating.length).toBeGreaterThan(10);
  expect(generate(6, seeded(11)).code).toEqual(generate(6, seeded(11)).code);
});

test("tiny band: levels stop at the cap, no repeats, feedback tells the slots apart, and every code is solvable by it", () => {
  expect(TINY_CAP).toBe(3);
  const rng = seeded(21);
  for (const level of [1, 2, 3, 4, 7, 10]) {
    const p = generate(level, rng, "tiny");
    expect(p.level).toBe(Math.min(level, TINY_CAP));
    expect(p.positional).toBe(true);
    expect(p.cfg.repeats).toBe(false);
    expect(p.cfg.slots).toBeLessThanOrEqual(3);
    expect(p.par).toBe(playOut(p.code, p.cfg, true).length);
  }
  for (const cfg of LEVELS.slice(0, TINY_CAP)) for (const c of codeSpace(cfg)) expect(playOut(c, cfg, true).length).toBeLessThanOrEqual(cfg.guesses);
  // the other bands are never told per slot
  expect(generate(10, rng, "adult").positional).toBe(false);
  expect(generate(10, rng, "kid").level).toBe(10);
});

test("hint: reveals one hidden slot, with the code's own symbol, from the slot where most is still open", () => {
  const rng = seeded(8);
  for (const level of [2, 4, 6, 7, 9]) {
    const p = generate(level, rng);
    const guesses: Guess[] = [];
    const revealed: number[] = [];
    let row: Code = opening(p.cfg);
    for (let n = 0; n < p.cfg.slots - 1; n++) {
      const k = hintSlot(p, guesses, revealed, rng);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThan(p.cfg.slots);
      expect(revealed).not.toContain(k);
      revealed.push(k);
      if (n === 0) guesses.push({ code: row, score: score(p.code, row, p.cfg.symbols) });
      // whatever is revealed, the code still agrees with everything the board shows
      expect(consistent([p.code], guesses, p.cfg.symbols, false).length).toBe(1);
    }
    expect(revealed.length).toBe(p.cfg.slots - 1);
    expect(new Set(revealed).size).toBe(revealed.length);
  }
  // a mask that settles slot 0 (one symbol possible there) sends the hint to a slot that is still open
  const tiny = generate(3, seeded(1), "tiny");
  const open = { ...tiny, code: [3, 0, 2] };
  const guess: Code = [3, 1, 0];
  const known: Guess = { code: guess, score: score(open.code, guess, 4) };
  expect(known.score.mask).toBe(0b001);
  for (let seed = 1; seed <= 20; seed++) expect([1, 2]).toContain(hintSlot(open, [known], [], seeded(seed)));
  // the last hidden slot is the only choice
  expect(hintSlot(open, [], [0, 1], seeded(1))).toBe(2);
});

test("filling a row: place, swap without repeats, toggle, cycle, revealed slots stay", () => {
  const noRep = levelCfg(4);
  const rep = levelCfg(7);
  const row = [EMPTY, EMPTY, EMPTY, EMPTY];
  const a = place(row, 0, 2, noRep, []);
  expect(a).toEqual([2, EMPTY, EMPTY, EMPTY]);
  // moving a used symbol swaps with what the target holds, so the row never holds it twice
  expect(place([2, 1, EMPTY, EMPTY], 1, 2, noRep, [])).toEqual([1, 2, EMPTY, EMPTY]);
  expect(place([2, EMPTY, EMPTY, EMPTY], 3, 2, noRep, [])).toEqual([EMPTY, EMPTY, EMPTY, 2]);
  // with repeats the symbol is simply set again
  expect(place([2, 1, EMPTY, EMPTY], 1, 2, rep, [])).toEqual([2, 2, EMPTY, EMPTY]);
  // the same symbol again takes it out
  expect(place(a, 0, 2, noRep, [])).toEqual(row);
  // revealed slots are never changed, and their symbol cannot be taken away
  expect(place([2, 1, EMPTY, EMPTY], 0, 3, noRep, [0])).toEqual([2, 1, EMPTY, EMPTY]);
  expect(place([2, 1, EMPTY, EMPTY], 2, 2, noRep, [0])).toEqual([2, 1, EMPTY, EMPTY]);
  // cycling: empty, then 0..n-1, then empty; without repeats it skips symbols used elsewhere
  expect(cycle(row, 0, rep, [])).toEqual([0, EMPTY, EMPTY, EMPTY]);
  expect(cycle([5, EMPTY, EMPTY, EMPTY], 0, rep, [])).toEqual([EMPTY, EMPTY, EMPTY, EMPTY]);
  expect(cycle([EMPTY, 0, 1, EMPTY], 0, noRep, [])).toEqual([2, 0, 1, EMPTY]);
  expect(cycle([3, 0, 1, 2], 0, noRep, [])).toEqual([EMPTY, 0, 1, 2]);
  expect(cycle([2, 1, EMPTY, EMPTY], 0, noRep, [0])).toEqual([2, 1, EMPTY, EMPTY]);
  expect(freshRow(4, [3, 1, 0, 2], [1, 3])).toEqual([EMPTY, 1, EMPTY, 2]);
});
