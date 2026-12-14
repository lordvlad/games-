import { expect, test } from "bun:test";
import { levelOf, nextRating, starsFor } from "../src/core/adaptive";
import { bestFit, buildDeck, LEVELS, MAX_LEVEL } from "../src/games/memory/logic";
import { POOLS } from "../src/games/symbols";

test("a level is only left upwards after three 3-star rounds; 2 stars hold; 1 star takes one back, then drops a level", () => {
  const step = (r: number, ...stars: (1 | 2 | 3)[]) => stars.reduce((x, s) => nextRating(x, s, 10), r);
  expect(levelOf(step(3, 3, 3), 10)).toBe(3);
  expect(levelOf(step(3, 3, 3, 3), 10)).toBe(4);
  expect(levelOf(step(3, 3, 2, 3, 2, 3), 10)).toBe(4); // 2 stars neither count nor reset
  expect(levelOf(step(3, 2, 2, 2, 2), 10)).toBe(3);
  // lucky streak is undone by a struggle before it pays off
  expect(levelOf(step(3, 3, 3, 1, 3), 10)).toBe(3);
  // at no collected threes a struggle drops a level, landing one short of climbing back
  const dropped = step(4, 1);
  expect(levelOf(dropped, 10)).toBe(3);
  expect(levelOf(nextRating(dropped, 3, 10), 10)).toBe(4);
  // after climbing, the count starts again
  expect(levelOf(step(3, 3, 3, 3, 3, 3), 10)).toBe(4);
  expect(levelOf(step(3, 3, 3, 3, 3, 3, 3), 10)).toBe(5);
});

test("rating stays within bounds at both ends", () => {
  let r = 1;
  for (let i = 0; i < 60; i++) r = nextRating(r, 3, 10);
  expect(levelOf(r, 10)).toBe(10);
  expect(r).toBeLessThan(11);
  for (let i = 0; i < 80; i++) r = nextRating(r, 1, 10);
  expect(r).toBe(1);
});

test("star thresholds", () => {
  expect([starsFor(1), starsFor(0.5), starsFor(0.2)]).toEqual([3, 2, 1]);
});

test("every level deals exact pairs, a free centre card only on odd boards", () => {
  for (const cfg of LEVELS) {
    const deck = buildDeck(cfg);
    expect(deck.length).toBe(cfg.cols * cfg.rows);
    const free = deck.filter(c => c.free);
    expect(free.length).toBe(deck.length % 2);
    const counts = new Map<string, number>();
    for (const c of deck.filter(c => !c.free)) counts.set(c.emoji, (counts.get(c.emoji) ?? 0) + 1);
    expect([...counts.values()].every(n => n === 2)).toBe(true);
    if (cfg.lookAlike) {
      const pool = Object.values(POOLS).find(p => [...counts.keys()].every(e => p.includes(e)));
      expect(pool).toBeDefined();
    }
  }
  expect(MAX_LEVEL).toBe(LEVELS.length);
});

test("board fit flips orientation to use the available shape", () => {
  const wide = bestFit(900, 300, 3, 5, 8);
  expect(wide.cols).toBe(5);
  const tall = bestFit(300, 900, 5, 3, 8);
  expect(tall.cols).toBe(3);
  expect(bestFit(900, 300, 5, 3, 8).size).toBeGreaterThan(0);
});

import { buildTokens, layoutTable, LEVELS as PAIR_LEVELS, parSeconds, placeToken, starsForTime } from "../src/games/pairs/logic";

test("pairs: exactly `pairs` symbols appear twice, the rest once, and cards never overlap on any table shape", () => {
  for (const cfg of PAIR_LEVELS) {
    const tokens = buildTokens(cfg);
    const counts = new Map<string, number>();
    tokens.forEach(t => counts.set(t.symbol, (counts.get(t.symbol) ?? 0) + 1));
    expect(tokens.length).toBe(cfg.tokens);
    expect([...counts.values()].filter(n => n === 2).length).toBe(cfg.pairs);
    expect([...counts.values()].filter(n => n === 1).length).toBe(cfg.tokens - 2 * cfg.pairs);
    expect([...counts.values()].every(n => n <= 2)).toBe(true);
    for (const [w, h] of [[340, 480], [900, 420], [420, 420]]) {
      const table = layoutTable(w, h, tokens.length);
      expect(table.d).toBeGreaterThan(0);
      const at = tokens.map((t, i) => placeToken(table, i, tokens.length, t));
      for (let i = 0; i < at.length; i++) {
        expect(at[i].x).toBeGreaterThanOrEqual(0);
        expect(at[i].x + table.d).toBeLessThanOrEqual(w + 1);
        expect(at[i].y + table.d).toBeLessThanOrEqual(h + 1);
        for (let j = i + 1; j < at.length; j++) expect(Math.hypot(at[i].x - at[j].x, at[i].y - at[j].y)).toBeGreaterThanOrEqual(table.d - 0.5);
      }
    }
  }
});

test("pairs: par grows with table size and age-band pace; stars follow time", () => {
  expect(parSeconds(PAIR_LEVELS[9], "adult")).toBeGreaterThan(parSeconds(PAIR_LEVELS[0], "adult"));
  expect(parSeconds(PAIR_LEVELS[3], "tiny")).toBeGreaterThan(parSeconds(PAIR_LEVELS[3], "adult"));
  const par = parSeconds(PAIR_LEVELS[3], "kid");
  expect([starsForTime(PAIR_LEVELS[3], "kid", par), starsForTime(PAIR_LEVELS[3], "kid", par * 1.8), starsForTime(PAIR_LEVELS[3], "kid", par * 4)]).toEqual([3, 2, 1]);
});
