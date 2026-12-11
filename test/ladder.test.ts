import { expect, test } from "bun:test";
import { buildDeal, LEVELS, parSeconds, starsForTime } from "../src/games/ladder/logic";

test("every level deals distinct numbers in range, split into complete ordered chains", () => {
  for (const cfg of LEVELS) {
    const d = buildDeal(cfg);
    const nums = d.tiles.map(t => t.n);
    expect(new Set(nums).size).toBe(cfg.tokens);
    expect(Math.min(...nums)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...nums)).toBeLessThanOrEqual(cfg.max);
    expect(d.chains.length).toBe(cfg.colors);
    expect(d.chains.every(c => c.length > 0)).toBe(true);
    expect(d.chains.flat().sort((a, b) => a - b)).toEqual([...nums].sort((a, b) => a - b));
    expect(d.down.filter(Boolean).length).toBe(cfg.down);
    d.chains.forEach((c, i) => {
      const sorted = [...c].sort((a, b) => a - b);
      expect(c).toEqual(d.down[i] ? sorted.reverse() : sorted);
    });
  }
});

test("par grows with difficulty and stars follow time", () => {
  expect(parSeconds(LEVELS[9], "adult")).toBeGreaterThan(parSeconds(LEVELS[0], "adult") * 4);
  const par = parSeconds(LEVELS[4], "kid");
  expect([starsForTime(LEVELS[4], "kid", par), starsForTime(LEVELS[4], "kid", par * 1.8), starsForTime(LEVELS[4], "kid", par * 4)]).toEqual([3, 2, 1]);
});
