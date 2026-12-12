import { beforeEach, expect, test } from "bun:test";
import { addAbandoned, addRound, KEEP_WEEKS, prune, weekKey, weekTotals, type Weeks } from "../src/core/stats";

const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
(globalThis as any).document = { documentElement: {} };
const { store } = await import("../src/core/store");

beforeEach(() => mem.clear());

test("weeks start on Monday in local time, across month and year ends", () => {
  expect(weekKey(new Date(2026, 11, 7))).toBe("2026-12-07"); // Monday
  expect(weekKey(new Date(2026, 11, 13, 23, 59))).toBe("2026-12-07"); // Sunday night
  expect(weekKey(new Date(2026, 11, 14, 0, 0))).toBe("2026-12-14");
  expect(weekKey(new Date(2027, 0, 1))).toBe("2026-12-28"); // Friday, week began in the old year
});

test("a round adds up time, tries, points and the weekday; short abandoned rounds only add time", () => {
  let w = addRound(undefined, { level: 3, stars: 2, ms: 12_000, tries: 5, mistakes: 1 }, 0);
  w = addRound(w, { level: 5, stars: 3, ms: 8_000 }, 4);
  expect(w).toMatchObject({ rounds: 2, stars: 5, points: 2 * 3 * 10 + 3 * 5 * 10, ms: 20_000, tries: 6, mistakes: 1, levelSum: 8, maxLevel: 5, days: 0b10001 });
  w = addAbandoned(w, 1_000, 2);
  expect(w).toMatchObject({ abandoned: 0, ms: 21_000, days: 0b10101 });
  expect(addAbandoned(w, 9_000, 2).abandoned).toBe(1);
});

test("only the newest KEEP_WEEKS weeks are kept", () => {
  const weeks: Weeks = {};
  for (let i = 0; i < KEEP_WEEKS + 5; i++) weeks[`2020-01-${String(i).padStart(3, "0")}`] = {};
  const kept = Object.keys(prune(weeks));
  expect(kept.length).toBe(KEEP_WEEKS);
  expect(kept).toContain(`2020-01-${String(KEEP_WEEKS + 4).padStart(3, "0")}`);
  expect(kept).not.toContain("2020-01-000");
});

test("store records per profile, week and game, keeps personal bests, and totals across games", () => {
  const a = store.addProfile("A", "🦊", "kid");
  const mon = new Date(2026, 11, 7, 10);
  const base = { maxLevel: 10, startRating: 2, level: 4 };
  store.recordResult("pairs", { ...base, stars: 3, ms: 20_000, detail: { resultMs: 15_000, tries: 6, mistakes: 1 } }, mon);
  store.recordResult("pairs", { ...base, stars: 2, ms: 30_000, detail: { resultMs: 25_000 } }, new Date(2026, 11, 9)); // slower: best stays
  store.recordResult("pairs", { ...base, stars: 3, ms: 14_000, detail: { resultMs: 11_000 } }, new Date(2026, 11, 10)); // faster
  store.recordResult("line", { ...base, stars: 1, ms: 5_000 }, new Date(2026, 11, 15)); // next week
  store.recordAbandoned("line", 7_000, new Date(2026, 11, 15));
  const p = store.active()!;
  expect(p.id).toBe(a.id);
  expect(p.games.pairs.bests).toEqual({ 4: 11_000 });
  expect(p.weeks["2026-12-07"].pairs).toMatchObject({ rounds: 3, ms: 64_000, tries: 8, mistakes: 1, days: 0b0001101 });
  expect(weekTotals(p, "2026-12-07").rounds).toBe(3);
  expect(p.weeks["2026-12-14"].line).toMatchObject({ rounds: 1, abandoned: 1, ms: 12_000 });
  // a second profile starts clean
  store.addProfile("B", "🐼", "tiny");
  expect(store.active()!.weeks).toEqual({});
});

test("profiles saved before time keeping load with empty stats", async () => {
  const old = { v: 1, activeId: "x", sound: true, lang: null, profiles: [{ id: "x", name: "Old", avatar: "🦊", band: "kid", created: 1, stars: 9, games: { memory: { rating: 3, best: 4, rounds: 2, stars: 5 } } }] };
  mem.set("games:v1", JSON.stringify(old));
  const fresh = await import("../src/core/store?reload=" + Math.random());
  const p = fresh.store.active()!;
  expect(p.weeks).toEqual({});
  expect(p.games.memory.bests).toEqual({});
  expect(p.stars).toBe(9);
});

import { accuracy, daysPlayed, weekRows } from "../src/core/stats";

test("rename trims and ignores empty names; reset clears levels, stars and stats but keeps the player", () => {
  mem.clear();
  const p = store.addProfile("Old", "🦊", "teen");
  store.setWordLang("de");
  store.recordResult("pairs", { level: 3, stars: 2, maxLevel: 10, startRating: 2, ms: 9000 }, new Date(2026, 11, 9));
  store.renameProfile(p.id, "  New  ");
  expect(store.active()!.name).toBe("New");
  store.renameProfile(p.id, "   ");
  expect(store.active()!.name).toBe("New");
  store.resetProfile(p.id);
  const r = store.active()!;
  expect(r).toMatchObject({ name: "New", band: "teen", avatar: "🦊", stars: 0, games: {}, weeks: {}, wordLang: "de" });
});

test("week rows come newest first with the per-game split, and derived numbers behave on empty weeks", () => {
  mem.clear();
  store.addProfile("A", "🐼", "kid");
  store.recordResult("pairs", { level: 2, stars: 3, maxLevel: 10, startRating: 2, ms: 10_000, detail: { tries: 4, mistakes: 1 } }, new Date(2026, 11, 8));
  store.recordResult("line", { level: 2, stars: 1, maxLevel: 10, startRating: 2, ms: 50_000 }, new Date(2026, 11, 8));
  store.recordResult("pairs", { level: 2, stars: 3, maxLevel: 10, startRating: 2, ms: 5_000 }, new Date(2026, 11, 15));
  const rows = weekRows(store.active()!, 12);
  expect(rows.map(r => r.key)).toEqual(["2026-12-14", "2026-12-07"]);
  expect(rows[1].games.map(([id]) => id)).toEqual(["line", "pairs"]); // most time first
  expect(rows[1].total).toMatchObject({ rounds: 2, ms: 60_000 });
  expect(accuracy(rows[1].total)).toBeCloseTo(1 - 1 / 5);
  expect(accuracy({ tries: 0, mistakes: 0 })).toBe(1);
  expect(daysPlayed(rows[1].total)).toBe(1);
});
