import { expect, test } from "bun:test";
import { buildQuestion, LEVELS as CHANGE, starsForAnswers } from "../src/games/change/logic";
import { fmtMoney, parseMoney } from "../src/games/money";
import { buildPuzzle, freeOvershoots, LEVELS as SHOP, starsForPuzzles, sumOf } from "../src/games/shopping/logic";

test("money formats per language and parses either decimal mark", () => {
  expect(fmtMoney(1340, "en").replace(/\s/g, "")).toBe("$13.40");
  expect(fmtMoney(1340, "de").replace(/\s/g, " ").replace(/ /g, "")).toBe("13,40€");
  expect(fmtMoney(500, "en", false)).toBe("$5");
  expect([parseMoney("3,45"), parseMoney("3.45"), parseMoney("0.29"), parseMoney("7"), parseMoney("")]).toEqual([345, 345, 29, 700, null]);
});

test("change questions are consistent at every level: change = paid - total, prices on the level's step, choices contain the answer once", () => {
  for (const cfg of CHANGE)
    for (let i = 0; i < 200; i++) {
      const q = buildQuestion(cfg);
      expect(q.items.length).toBe(cfg.items);
      expect(q.items.every(it => it.price % cfg.step === 0 && it.price >= cfg.step)).toBe(true);
      expect(q.total).toBe(q.items.reduce((n, it) => n + it.price, 0));
      expect(q.total).toBeLessThanOrEqual(Math.max(cfg.maxTotal, cfg.step * cfg.items));
      expect(q.paid).toBeGreaterThan(q.total);
      expect(q.change).toBe(q.paid - q.total);
      if (cfg.keypad) expect(q.options).toEqual([]);
      else {
        expect(q.options.length).toBe(3);
        expect(new Set(q.options).size).toBe(3);
        expect(q.options.filter(o => o === q.change).length).toBe(1);
        expect(q.options.every(o => o > 0)).toBe(true);
      }
    }
  // one bad question is one slip, however often it was tried
  expect([0, 1, 2, 3].map(slips => starsForAnswers(5, slips))).toEqual([3, 3, 2, 1]);
  expect([0, 1, 2, 3, 4, 5].map(slips => starsForAnswers(10, slips))).toEqual([3, 3, 3, 2, 2, 1]);
});

test("every shopping list can be paid exactly with some products, and the sum helper adds up", () => {
  for (const cfg of SHOP)
    for (let i = 0; i < 200; i++) {
      const p = buildPuzzle(cfg);
      expect(p.shelf.length).toBe(cfg.shelf);
      expect(new Set(p.shelf.map(s => s.emoji)).size).toBe(cfg.shelf);
      expect(p.solution.length).toBe(cfg.pick);
      expect(sumOf(p, p.solution)).toBe(p.budget);
      expect(p.shelf.every(s => s.price % cfg.step === 0 && s.price <= Math.max(cfg.maxPrice, cfg.step))).toBe(true);
    }
  for (const cfg of SHOP) {
    const free = freeOvershoots(cfg);
    expect([starsForPuzzles(cfg, 3, 0), starsForPuzzles(cfg, 3, free + 1), starsForPuzzles(cfg, 3, free + 2), starsForPuzzles(cfg, 3, free + 6)], `level ${cfg.level}`).toEqual([3, 3, 2, 1]);
  }
  // bigger shelves are searched, so they forgive more overshoots; the ladder never gets easier
  for (let i = 1; i < SHOP.length; i++) expect(freeOvershoots(SHOP[i])).toBeGreaterThanOrEqual(freeOvershoots(SHOP[i - 1]));
});
