import { expect, test } from "bun:test";
import { roundsFor, summarize, type RoundLog } from "../src/ui/session";

const r = (level: number, next: number, stars: 1 | 2 | 3, ms: number, tries = 4, mistakes = 0): RoundLog => ({ level, next, stars, ms, tries, mistakes });

test("a session summarises stars, time, accuracy and the level journey", () => {
  const s = summarize([r(3, 4, 3, 20_000, 4, 0), r(4, 4, 2, 30_000, 6, 2), r(4, 3, 1, 40_000, 5, 3)]);
  expect(s).toMatchObject({ rounds: 3, stars: 6, maxStars: 9, ms: 90_000, from: 3, to: 3 });
  expect(s.accuracy).toBeCloseTo(1 - 5 / 15);
  expect(summarize([r(2, 3, 3, 1000)]).to).toBe(3);
});

test("games with multi-question rounds get fewer rounds; everything else six; a game can override", () => {
  expect([roundsFor("pairs"), roundsFor("change"), roundsFor("memory"), roundsFor("brand-new"), roundsFor("pairs", 8)]).toEqual([6, 1, 4, 6, 8]);
});
