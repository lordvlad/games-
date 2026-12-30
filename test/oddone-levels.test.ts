import { expect, test } from "bun:test";
import { touchTarget } from "../src/oddone-engine";
import { LEVELS, levelFor, MAX_LEVEL, parSeconds, QUESTIONS, requestFor, roundScore, slotSchedule, START_LEVELS, starsForRound, TINY_LAST_T1_LEVEL, usedCombinations, type OddLevel } from "../src/games/oddone/levels";
import { BANDS } from "../src/core/types";

/** Deterministic random numbers, so a failing case can be replayed. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const rank = (tier: string) => Number(tier.slice(1));
const L = (i: number) => LEVELS[i] as OddLevel;

test("level table: ten levels, tier and option count never fall as the level rises, T1 first and T7/T8 last, options 4 to 8", () => {
  expect(LEVELS.length).toBe(10);
  expect(MAX_LEVEL).toBe(10);
  LEVELS.forEach((l, i) => {
    expect(l.level).toBe(i + 1);
    expect(l.slots.length).toBeGreaterThan(0);
    for (const s of l.slots) {
      expect(s.n).toBeGreaterThanOrEqual(4);
      expect(s.n).toBeLessThanOrEqual(8);
      expect(s.w).toBeGreaterThan(0);
    }
  });
  const top = (i: number) => Math.max(...L(i).slots.map(s => rank(s.tier)));
  const most = (i: number) => Math.max(...L(i).slots.map(s => s.n));
  for (let i = 1; i < LEVELS.length; i++) {
    expect(top(i)).toBeGreaterThanOrEqual(top(i - 1));
    expect(most(i)).toBeGreaterThanOrEqual(most(i - 1));
    expect(L(i).par).toBeGreaterThan(L(i - 1).par);
  }
  expect(top(0)).toBe(1);
  expect(top(9)).toBe(8);
  expect(most(0)).toBe(4);
  expect(most(9)).toBe(8);
});

test("the level of a start band exists, and the youngest band starts at the first level", () => {
  for (const band of BANDS) expect(START_LEVELS[band]).toBeGreaterThanOrEqual(1);
  for (const band of BANDS) expect(START_LEVELS[band]).toBeLessThanOrEqual(MAX_LEVEL);
  expect(START_LEVELS.tiny).toBe(1);
});

test("the youngest band plays T1 then T2 with four options, never a mode that needs a frame or too few shapes at T1", () => {
  for (const l of LEVELS) {
    const t = levelFor(l, "tiny");
    expect(t.slots.length).toBeGreaterThan(0);
    for (const s of t.slots) {
      expect(s.n).toBe(4);
      expect(s.tier).toBe(l.level <= TINY_LAST_T1_LEVEL ? "T1" : "T2");
      if (s.tier === "T1") expect(["P", "PC", "CS"]).toContain(s.mode);
    }
    expect(new Set(t.slots.map(s => s.mode)).size).toBe(t.slots.length); // merged: one slot per mode
    expect(touchTarget(t.slots[0]!.tier)).toBe(64); // big targets
  }
  for (const band of ["kid", "teen", "adult"] as const) for (const l of LEVELS) expect(levelFor(l, band)).toBe(l);
  expect(touchTarget("T3")).toBe(44);
});

test("every slot a band can meet is listed once by usedCombinations", () => {
  const used = usedCombinations();
  expect(new Set(used.map(u => `${u.tier}|${u.n}|${u.mode}`)).size).toBe(used.length);
  for (const band of BANDS) for (const l of LEVELS) for (const s of levelFor(l, band).slots) expect(used.some(u => u.tier === s.tier && u.n === s.n && u.mode === s.mode)).toBe(true);
});

test("the schedule of a round fills the eight puzzles exactly and follows the weights", () => {
  for (const l of LEVELS) {
    for (const band of ["tiny", "kid"] as const) {
      const cfg = levelFor(l, band);
      const sched = slotSchedule(cfg, seeded(l.level));
      expect(sched.length).toBe(QUESTIONS);
      const total = cfg.slots.reduce((a, s) => a + s.w, 0);
      for (const s of cfg.slots) {
        const got = sched.filter(x => x === s).length;
        expect(Math.abs(got - (s.w / total) * QUESTIONS), `L${l.level} ${s.mode}`).toBeLessThan(1);
      }
    }
  }
  // order differs between seeds, the multiset does not
  const a = slotSchedule(L(3), seeded(1));
  const b = slotSchedule(L(3), seeded(2));
  expect(a.map(s => s.mode).join()).not.toBe(b.map(s => s.mode).join());
  expect([...a].sort((x, y) => x.mode.localeCompare(y.mode)).map(s => s.mode)).toEqual([...b].sort((x, y) => x.mode.localeCompare(y.mode)).map(s => s.mode));
});

test("a request names the slot's tier, options and mode, takes the seed it is given and the player's language, and accepts a limited dictionary", () => {
  const sl = L(4).slots[0]!;
  const r = requestFor(sl, 12345, "de", ["sha256:a"]);
  expect(r).toEqual({ tier: sl.tier, options: sl.n, mode: sl.mode, seed: 12345, locale: "de", exclude: ["sha256:a"], accept_limited: true });
});

test("stars: first-try accuracy decides, pace only takes a third star from very slow rounds (a clean one needs five times par, one slip two and a third)", () => {
  const par = 40;
  expect(starsForRound(8, 8, 30, par)).toBe(3);
  expect(starsForRound(8, 8, 80, par)).toBe(3);
  expect(starsForRound(8, 8, 160, par)).toBe(3);
  expect(starsForRound(8, 8, 400, par)).toBe(2);
  expect(starsForRound(7, 8, par * 2, par)).toBe(3);
  expect(starsForRound(7, 8, par, par)).toBe(3);
  expect(starsForRound(6, 8, par, par)).toBe(3);
  expect(starsForRound(4, 8, par, par)).toBe(2);
  expect(starsForRound(2, 8, par, par)).toBe(1);
  expect(starsForRound(0, 8, par, par)).toBe(1);
  expect(roundScore(8, 8, 1, par)).toBeCloseTo(1, 5);
});

test("par time grows with the level and with younger age bands", () => {
  const l = L(6);
  expect(parSeconds(l, "tiny")).toBeGreaterThan(parSeconds(l, "kid"));
  expect(parSeconds(l, "kid")).toBeGreaterThan(parSeconds(l, "teen"));
  expect(parSeconds(l, "teen")).toBeGreaterThan(parSeconds(l, "adult"));
  expect(parSeconds(L(9), "adult")).toBeGreaterThan(parSeconds(L(0), "adult"));
});
