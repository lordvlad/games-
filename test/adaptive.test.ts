import { expect, test } from "bun:test";
import { levelOf, nextRating, starsFor } from "../src/core/adaptive";
import { bestFit, buildDeck, LEVELS, MAX_LEVEL } from "../src/games/memory/logic";
import { POOLS } from "../src/games/memory/emoji";

test("rating climbs on clean rounds, drops on struggles, stays within bounds", () => {
  let r = 1;
  for (let i = 0; i < 20; i++) r = nextRating(r, 3, 10);
  expect(levelOf(r, 10)).toBe(10);
  for (let i = 0; i < 40; i++) r = nextRating(r, 1, 10);
  expect(levelOf(r, 10)).toBe(1);
  // two decent rounds earn one level; one struggle after a level-up costs it back
  expect(levelOf(nextRating(nextRating(3, 2, 10), 2, 10), 10)).toBe(4);
  expect(levelOf(nextRating(4, 1, 10), 10)).toBe(3);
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
