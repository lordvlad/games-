import { expect, test } from "bun:test";
import {
  binom,
  canonicalJson,
  categoryCapacity,
  DEFAULT_TIERS,
  difficulty,
  difficultyOf,
  effectiveNumber,
  effectiveTiers,
  fingerprint,
  generate,
  identityCapacity,
  isEngineError,
  nmi,
  Rng,
  seedOf,
  sha256,
  splitCounts,
  suggestLayout,
  describeOption,
  touchTarget,
  type Puzzle,
  type Scene,
} from "../src/oddone-engine";
import { canonScene } from "../src/oddone-engine/scene";
import { safeSplits } from "../src/oddone-engine/generate/kit";
import { compiled } from "./oddone-engine-helpers";
import { referenceDictionary } from "./fixtures/oddone-reference-dict";

// ---- randomness and hashing -----------------------------------------------------------------------------------------------------

test("prng: same seed, same stream; different seeds differ; ranges are respected", () => {
  const a = new Rng(42);
  const b = new Rng(42);
  const xs = Array.from({ length: 50 }, () => a.u32());
  expect(Array.from({ length: 50 }, () => b.u32())).toEqual(xs);
  const c = new Rng(43);
  expect(Array.from({ length: 50 }, () => c.u32())).not.toEqual(xs);
  const r = new Rng(7);
  for (let i = 0; i < 2000; i++) {
    const x = r.int(7);
    expect(x >= 0 && x < 7).toBe(true);
    const f = r.next();
    expect(f >= 0 && f < 1).toBe(true);
  }
  expect(new Set(new Rng(1).sample([1, 2, 3, 4, 5, 6, 7, 8], 5)).size).toBe(5);
  expect(seedOf("a", 1)).toBe(seedOf("a", 1));
  expect(seedOf("a", 1)).not.toBe(seedOf(1, "a"));
});

test("prng: int(n) is uniform enough (no modulo bias)", () => {
  const r = new Rng(99);
  const counts = new Array(6).fill(0);
  for (let i = 0; i < 60000; i++) counts[r.int(6)]++;
  for (const c of counts) expect(Math.abs(c - 10000)).toBeLessThan(500);
});

test("sha256 matches the standard test vectors; canonical JSON ignores key order", () => {
  expect(sha256("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  expect(sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  expect(sha256("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")).toBe("248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1");
  expect(sha256("a".repeat(1000))).toBe("41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3");
  expect(canonicalJson({ b: 1, a: { d: [1, 2], c: null } })).toBe(canonicalJson({ a: { c: null, d: [1, 2] }, b: 1 }));
});

// ---- the specification's formulas ---------------------------------------------------------------------------------------------

test("capacity: C(m, n-1) x o reproduces the specification's table (12 outsiders, recommended concept size)", () => {
  const table: [number, number, number][] = [
    [4, 6, 240],
    [5, 7, 420],
    [6, 8, 672],
    [7, 9, 1008],
    [8, 10, 1440],
  ];
  for (const [n, m, expected] of table) expect(categoryCapacity(m, 12, n)).toBe(expected);
  expect(identityCapacity(15)).toBe(210);
  expect(binom(10, 3)).toBe(120);
});

test("balance: four concepts of 6 items have effective number 4.0, 18 / 2 / 2 / 2 only 1.7 and fail 60% of 4", () => {
  expect(effectiveNumber([6, 6, 6, 6])).toBeCloseTo(4, 10);
  const skewed = effectiveNumber([18, 2, 2, 2]);
  expect(skewed).toBeCloseTo(1.714, 2);
  expect(effectiveNumber([6, 6, 6, 6]) >= 0.6 * 4).toBe(true);
  expect(skewed >= 0.6 * 4).toBe(false);
});

test("independence: normalised mutual information separates 'every fruit is red' from independent colours", () => {
  const concept = ["fruit", "fruit", "fruit", "fruit", "tool", "tool", "tool", "tool"];
  expect(nmi(concept, ["red", "red", "red", "red", "grey", "grey", "grey", "grey"])).toBeCloseTo(1, 10);
  expect(nmi(concept, ["red", "grey", "red", "grey", "red", "grey", "red", "grey"])).toBeLessThan(0.05);
  expect(nmi(concept, new Array(8).fill("red"))).toBe(0);
});

test("safe splits: counts and unsafe splits match the specification's table", () => {
  const table: Record<number, { possible: number; unsafe: string[]; safe: number }> = {
    4: { possible: 5, unsafe: ["3+1"], safe: 4 },
    5: { possible: 7, unsafe: ["4+1", "2+2+1"], safe: 5 },
    6: { possible: 11, unsafe: ["5+1", "3+2+1"], safe: 9 },
    7: { possible: 15, unsafe: ["6+1", "4+2+1", "3+3+1", "2+2+2+1"], safe: 11 },
    8: { possible: 22, unsafe: ["7+1", "5+2+1", "4+3+1", "3+2+2+1"], safe: 18 },
  };
  for (const [n, want] of Object.entries(table)) {
    const got = splitCounts(Number(n));
    expect(got.possible).toBe(want.possible);
    expect(got.safe).toBe(want.safe);
    expect(got.unsafe.map((p) => p.join("+")).sort()).toEqual([...want.unsafe].sort());
    // the generator's noise splits are the safe ones with at least two groups
    expect(safeSplits(Number(n)).length).toBe(want.safe - 1);
    for (const p of safeSplits(Number(n))) expect(p.filter((x) => x === 1).length).not.toBe(1);
  }
});

test("difficulty: the three worked examples of the specification score 2.0, 18.0 and 59.5 and fit their tiers", () => {
  const e1 = difficulty({ cost: 0.5, noiseFacets: 0, distance: 1, elements: 1, familiarity: null, options: 4 });
  const e2 = difficulty({ cost: 3, noiseFacets: 1, distance: 0.9, elements: 1, familiarity: 0.95, options: 4 });
  const e3 = difficulty({ cost: 8, noiseFacets: 2, distance: 0.2, elements: 5, familiarity: null, options: 6 });
  expect(e1).toBe(2);
  expect(e2).toBe(18);
  expect(e3).toBe(59.5);
  const inBand = (t: string, d: number) => d >= DEFAULT_TIERS[t]!.band[0] && d <= DEFAULT_TIERS[t]!.band[1];
  expect(inBand("T1", e1)).toBe(true);
  expect(inBand("T2", e2) && inBand("T3", e2)).toBe(true);
  expect(inBand("T7", e3)).toBe(true);
  expect(inBand("T1", e3)).toBe(false);
  expect(difficultyOf({ R: 1, N: 1, S: 1, C: 1, K: 1, M: 1 })).toBe(100);
  // moving from 4 to 8 options adds 5 points directly
  const base = { cost: 3, noiseFacets: 1, distance: 0.5, elements: 3, familiarity: 0.9 };
  expect(difficulty({ ...base, options: 8 }) - difficulty({ ...base, options: 4 })).toBeCloseTo(5, 10);
});

test("tiers are configuration: the dictionary can edit a tier and add another", () => {
  const dict = referenceDictionary();
  dict.policy = { tiers: { T3: { margin: 2 }, T9: { label: "Extra", band: [90, 100], options: [8, 8], new_families: [] } } };
  const tiers = effectiveTiers(dict);
  expect(tiers.map((t) => t.id)).toEqual(["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9"]);
  expect(tiers.find((t) => t.id === "T3")!.margin).toBe(2);
  expect(tiers.find((t) => t.id === "T9")!.rank).toBe(9);
  // a tier may use every family introduced earlier
  expect(tiers.find((t) => t.id === "T4")!.families).toContain("category");
  expect(tiers.find((t) => t.id === "T1")!.families).toEqual(["identity"]);
  expect(DEFAULT_TIERS.T6!.margin).toBe(2);
  expect(DEFAULT_TIERS.T8!.noise).toEqual([3, 5]);
});

// ---- scenes ------------------------------------------------------------------------------------------------------------------

test("symmetry: a turned square is the same square; turns and mirrors are reduced by the glyph's symmetry", () => {
  const c = compiled({ tiers: ["T1"], options: [4], modes: ["P"], skipProbe: true });
  const ix = c.ctx.ix;
  const key = (s: Scene) => canonScene(ix, s)!.key;
  const sq = (turn: number, extra: object = {}): Scene => ({ arrangement: "single", elements: [{ glyph: "square", turn, ...extra }] });
  expect(key(sq(90))).toBe(key(sq(0)));
  expect(key(sq(180))).toBe(key(sq(0)));
  expect(key(sq(45))).not.toBe(key(sq(0))); // a square turned 45 degrees is a diamond
  // a circle looks the same in every turn, a mirrored circle too
  expect(key({ arrangement: "single", elements: [{ glyph: "circle", turn: 135, mirror: true }] })).toBe(key({ arrangement: "single", elements: [{ glyph: "circle" }] }));
  // stripes have order two: 90 degrees shows, 180 does not
  expect(key(sq(90, { fill: "striped" }))).not.toBe(key(sq(0, { fill: "striped" })));
  expect(key(sq(180, { fill: "striped" }))).toBe(key(sq(0, { fill: "striped" })));
  // a one-sided shape shows its turn and its mirror image
  const l = (extra: object): Scene => ({ arrangement: "single", elements: [{ glyph: "lshape", ...extra }] });
  expect(key(l({ turn: 90 }))).not.toBe(key(l({})));
  expect(key(l({ mirror: true }))).not.toBe(key(l({})));
  // a symmetric shape has no mirror image of its own
  expect(key({ arrangement: "single", elements: [{ glyph: "triangle", mirror: true }] })).toBe(key({ arrangement: "single", elements: [{ glyph: "triangle" }] }));
  // a pictogram recoloured to its only natural colour is just the pictogram
  expect(key({ arrangement: "single", elements: [{ glyph: "apple", colour: "red" }] })).toBe(key({ arrangement: "single", elements: [{ glyph: "apple" }] }));
});

test("scene canonical form: unordered arrangements ignore element order and slots", () => {
  const c = compiled({ tiers: ["T1"], options: [4], modes: ["P"], skipProbe: true });
  const a: Scene = { arrangement: "row", elements: [{ glyph: "apple", slot: 0 }, { glyph: "pear", slot: 1 }] };
  const b: Scene = { arrangement: "row", elements: [{ glyph: "pear", slot: 0 }, { glyph: "apple", slot: 1 }] };
  expect(canonScene(c.ctx.ix, a)!.key).toBe(canonScene(c.ctx.ix, b)!.key);
  expect(canonScene(c.ctx.ix, { arrangement: "nested", elements: [{ glyph: "circle" }, { glyph: "apple" }] })!.key).not.toBe(canonScene(c.ctx.ix, { arrangement: "nested", elements: [{ glyph: "apple" }, { glyph: "circle" }] })!.key);
});

// ---- rendering and accessibility data ------------------------------------------------------------------------------------------------

test("layout suggestions follow the specification: 2x2, 3+2, 3x2, 4+3, 4x2", () => {
  expect([4, 5, 6, 7, 8].map((n) => suggestLayout(n).rows)).toEqual([[2, 2], [3, 2], [3, 3], [4, 3], [4, 4]]);
  expect(() => suggestLayout(3)).toThrow();
  expect(() => suggestLayout(9)).toThrow();
  expect(touchTarget("T1")).toBe(64);
  expect(touchTarget("T2")).toBe(64);
  expect(touchTarget("T5")).toBe(44);
});

test("option descriptions come from the labels, in both locales, and never say what is odd", () => {
  const c = compiled({ tiers: ["T2"], options: [4], modes: ["PC"], skipProbe: true });
  const scene: Scene = { arrangement: "single", elements: [{ glyph: "chair", colour: "red", size: "large" }] };
  const en = describeOption(c, scene, "en");
  const de = describeOption(c, scene, "de");
  expect(en).toContain("red");
  expect(en).toContain("chair");
  expect(de).toContain("Stuhl");
  expect(en).not.toMatch(/odd|different|answer/i);
  expect(describeOption(c, { arrangement: "row", elements: [{ glyph: "apple" }, { glyph: "pear" }] }, "en")).toContain("apple");
});

// ---- fingerprints ---------------------------------------------------------------------------------------------------------------

test("fingerprint: option order does not matter, content does", () => {
  const c = compiled({ tiers: ["T2"], options: [4], modes: ["P"], skipProbe: true });
  const p = generate(c, { tier: "T2", options: 4, mode: "P", seed: 5, accept_limited: true });
  expect(isEngineError(p)).toBe(false);
  const puzzle = p as Puzzle;
  const reversed = [...puzzle.options].reverse();
  expect(fingerprint(c, reversed)).toBe(puzzle.fingerprint);
  expect(fingerprint(c, puzzle.options)).toBe(puzzle.fingerprint);
  const changed = puzzle.options.map((o, i) => (i === 0 ? { ...o, elements: o.elements.map((e) => ({ ...e, size: "small" as const })) } : o));
  expect(fingerprint(c, changed)).not.toBe(puzzle.fingerprint);
});
