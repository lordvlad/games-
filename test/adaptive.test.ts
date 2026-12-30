import { expect, test } from "bun:test";
import { levelOf, nextRating, starsFor } from "../src/core/adaptive";
import { avoidableMiss, bestFit, buildDeck, LEVELS, MAX_LEVEL, starsForRound as memoryStars } from "../src/games/memory/logic";
import { POOLS } from "../src/games/symbols";

const play = (rating: number, ...stars: (1 | 2 | 3)[]) => stars.reduce((p, s) => nextRating(p, s, 10), { rating, lows: 0 });
const levelAfter = (rating: number, ...stars: (1 | 2 | 3)[]) => levelOf(play(rating, ...stars).rating, 10);

test("a level is only left upwards after three 3-star rounds; 2 stars neither count nor reset them", () => {
  expect(levelAfter(3, 3, 3)).toBe(3);
  expect(levelAfter(3, 3, 3, 3)).toBe(4);
  expect(levelAfter(3, 3, 3, 2, 3)).toBe(4);
  expect(levelAfter(3, 3, 3, 3, 3, 3)).toBe(4); // the count starts again after climbing
  expect(levelAfter(3, 3, 3, 3, 3, 3, 3)).toBe(5);
});

test("a level is only lost to sustained struggle", () => {
  expect(levelAfter(4, 1)).toBe(4);
  expect(levelAfter(4, 1, 1)).toBe(4);
  expect(levelAfter(4, 1, 1, 1)).toBe(3);
  expect(levelAfter(4, 1, 1, 3, 1, 1)).toBe(4); // a good round clears the slate
  expect(levelAfter(4, 1, 1, 2, 1)).toBe(4); // a fair round forgives one
  expect(levelAfter(4, 1, 1, 2, 1, 1)).toBe(3); // but mostly struggling still moves down
  // one bad round keeps the collected 3-star rounds, a second in a row takes one back
  expect(levelAfter(3, 3, 3, 1, 3)).toBe(4);
  expect(levelAfter(3, 3, 3, 1, 1, 3)).toBe(3);
  // after dropping, one 3-star round climbs back
  expect(levelAfter(4, 1, 1, 1, 3)).toBe(4);
});

test("rating stays within bounds at both ends", () => {
  const top = play(1, ...Array<3>(60).fill(3));
  expect(levelOf(top.rating, 10)).toBe(10);
  expect(top.rating).toBeLessThan(11);
  expect(play(top.rating, ...Array<1>(80).fill(1)).rating).toBe(1);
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

test("memory: only misses a player could have avoided cost stars, never first looks", () => {
  const deck = buildDeck(LEVELS[3]);
  const symbol = deck[0].emoji;
  const mate = deck.findIndex((c, i) => i > 0 && c.emoji === symbol);
  const others = deck.map((_, i) => i).filter(i => i !== 0 && i !== mate);
  const [x, y] = others.filter(i => deck[i].emoji !== deck[others[0]].emoji);
  expect(avoidableMiss(deck, new Set(), others[0], y)).toBe(false); // two fresh cards: luck
  expect(avoidableMiss(deck, new Set([y]), others[0], y)).toBe(true); // second card was known already
  expect(avoidableMiss(deck, new Set([mate]), 0, x)).toBe(true); // its mate was known, yet another card was turned
  expect(avoidableMiss(deck, new Set([0]), x, y)).toBe(false);
  for (const pairs of [2, 6, 12, 21]) {
    expect(memoryStars(pairs, 0)).toBe(3);
    expect(memoryStars(pairs, 1)).toBe(3); // the odd slip keeps three stars
    expect(memoryStars(pairs, 3 * pairs)).toBe(1);
  }
  expect(memoryStars(6, 3)).toBe(2);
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

import { buildTokens as pairTokens, driftRadius, MAX_LEVEL as PAIRS_MAX, TABLE_FILL } from "../src/games/pairs/logic";

test("pairs: the moving tiers move what they say, level by level, and get harder", () => {
  expect(PAIRS_MAX).toBe(16);
  const eff = (l: number) => PAIR_LEVELS[l - 1];
  expect([11, 12, 13, 14, 15, 16].map(l => [!!eff(l).spin, !!eff(l).blink, !!eff(l).drift])).toEqual([
    [true, false, false], [false, true, false], [false, false, true], [true, true, false], [true, true, true], [true, true, true],
  ]);
  for (const cfg of PAIR_LEVELS) {
    const toks = pairTokens(cfg);
    expect(toks.every(t => (t.spin !== 0) === !!cfg.spin && (t.blink !== 0) === !!cfg.blink && (t.drift !== 0) === !!cfg.drift)).toBe(true);
    if (cfg.blink) expect(new Set(toks.map(t => t.blinkDelay)).size).toBeGreaterThan(toks.length / 3); // out of step
    if (cfg.spin) expect(toks.some(t => t.spin < 0) && toks.some(t => t.spin > 0)).toBe(true);
  }
  for (let l = 11; l <= 16; l++) expect(parSeconds(eff(l), "adult")).toBeGreaterThan(parSeconds(eff(10), "adult") * (l === 13 ? 0.9 : 1));
  expect(parSeconds(eff(15), "adult")).toBeGreaterThan(parSeconds(eff(14), "adult"));
});

test("pairs: drifting cards stay a card apart at the worst point of their laps, on any table shape", () => {
  for (const cfg of PAIR_LEVELS.filter(c => c.drift))
    for (const [w, h] of [[340, 480], [900, 420], [420, 420], [320, 560]]) {
      const table = layoutTable(w, h, cfg.tokens, 120, TABLE_FILL.drift);
      const r = driftRadius(table);
      expect(r).toBeGreaterThan(6);
      const toks = pairTokens(cfg);
      const at = toks.map((t, i) => placeToken(table, i, toks.length, t));
      for (let i = 0; i < at.length; i++)
        for (let j = i + 1; j < at.length; j++) expect(Math.hypot(at[i].x - at[j].x, at[i].y - at[j].y) - 2 * r).toBeGreaterThanOrEqual(table.d - 0.5);
    }
});
