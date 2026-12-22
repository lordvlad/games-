import { expect, test } from "bun:test";
import {
  compile,
  DEFAULT_TIERS,
  FAMILY_IDS,
  generate,
  generateBatch,
  isEngineError,
  verify,
  type Compiled,
  type Dictionary,
  type EngineError,
  type Mode,
  type Puzzle,
  type Scene,
} from "../src/oddone-engine";
import { canonScene, sceneToJson } from "../src/oddone-engine/scene";
import { Brute } from "./oddone-engine-bruteforce";
import { chiSquare, chiSquareP, combos, compiled } from "./oddone-engine-helpers";
import { referenceDictionary } from "./fixtures/oddone-reference-dict";

function ok(r: Puzzle | EngineError): Puzzle {
  if (isEngineError(r)) throw new Error(`${r.error}: ${r.message}`);
  return r;
}

// A scope that is Ready for a useful set of combinations (probe with 20 trials each).
const main = compiled({ tiers: ["T1", "T2", "T3", "T4"], options: [4, 6, 8], modes: ["P", "PC", "PCS"], trials: 12 });
const readyCombos = combos(main, "Ready");

test("the reference dictionary is Ready for a useful set of combinations", () => {
  expect(readyCombos.length).toBeGreaterThanOrEqual(20);
  for (const tier of ["T1", "T2", "T3", "T4"]) expect(readyCombos.some((x) => x.tier === tier)).toBe(true);
  for (const n of [4, 6, 8]) expect(readyCombos.some((x) => x.options === n)).toBe(true);
});

// ---- the puzzle record -------------------------------------------------------------------------------------------------------

test("a puzzle has exactly the specified shape and a consistent certificate", () => {
  const p = ok(generate(main, { tier: "T3", options: 4, mode: "P", seed: 42 }));
  expect(Object.keys(p).sort()).toEqual(["answer_index", "certificate", "difficulty", "explanation", "fingerprint", "id", "mode", "option_count", "options", "provenance", "rule", "tier"]);
  expect(p.id).toMatch(/^p_[0-9a-f]{8}$/);
  expect(p.tier).toBe("T3");
  expect(p.mode).toBe("P");
  expect(p.option_count).toBe(4);
  expect(p.options).toHaveLength(4);
  expect(p.answer_index).toBeGreaterThanOrEqual(0);
  expect(p.answer_index).toBeLessThan(4);
  expect(FAMILY_IDS).toContain(p.rule.family);
  expect(typeof p.explanation).toBe("string");
  expect(p.explanation.length).toBeGreaterThan(10);
  expect(p.fingerprint).toMatch(/^sha256:[0-9a-f]{64}$/);
  expect(p.provenance).toEqual({ dictionary: "reference@1.0.0", engine: "1.0.0", seed: 42 });
  expect(Object.keys(p.certificate).sort()).toEqual(["answer_cost", "closest_rival", "rules_tested", "unique", "verifier", "winning_rule"]);
  expect(p.certificate.unique).toBe(true);
  expect(p.certificate.rules_tested).toBeGreaterThan(100);
  // the certificate is what the verifier says about the finished options, without being told the answer
  const v = verify(main, p.options, { tier: p.tier });
  expect(v.decision.accepted).toBe(true);
  expect(v.decision.answer).toBe(p.answer_index);
  expect(v.decision.answerCost).toBe(p.certificate.answer_cost);
  expect(v.rules_tested).toBe(p.certificate.rules_tested);
  expect(p.certificate.closest_rival?.cost ?? Infinity).toBeGreaterThanOrEqual(p.certificate.answer_cost + DEFAULT_TIERS.T3!.margin);
});

test("repeatable: same dictionary, request and seed give byte-identical JSON; another seed gives another puzzle", () => {
  for (const combo of readyCombos.slice(0, 12)) {
    const req = { tier: combo.tier, options: combo.options, mode: combo.mode, seed: 7 };
    const a = JSON.stringify(generate(main, req));
    const b = JSON.stringify(generate(main, req));
    expect(a).toBe(b);
    expect(JSON.stringify(generate(main, { ...req, seed: 8 }))).not.toBe(a);
  }
  // a freshly compiled copy of the dictionary behaves identically
  const again = compile(referenceDictionary(), { scope: { tiers: ["T3"], options: [4], modes: ["P"] }, probeTrials: 20 });
  if (!again.ok) throw new Error(again.message);
  const first = generate(main, { tier: "T3", options: 4, mode: "P", seed: 11 });
  const mainCombo = main.combos.get("T3|4|P");
  if (mainCombo?.status === "Ready") expect(JSON.stringify(generate(again, { tier: "T3", options: 4, mode: "P", seed: 11 }))).toBe(JSON.stringify(first));
  expect(again.hash).toBe(main.hash);
});

test("honest readiness: at least 95% of requests succeed on every Ready combination", () => {
  for (const combo of readyCombos) {
    let success = 0;
    const runs = 20;
    for (let i = 0; i < runs; i++) {
      const r = generate(main, { tier: combo.tier, options: combo.options, mode: combo.mode, seed: 1000 + i });
      if (!isEngineError(r)) success++;
    }
    expect(success / runs, `${combo.tier} n${combo.options} ${combo.mode}`).toBeGreaterThanOrEqual(0.95);
  }
}, 60000);

test("difficulty: every accepted puzzle scores inside its tier's band; options are exact; families match the tier", () => {
  let seen = 0;
  for (const combo of readyCombos) {
    for (let i = 0; i < 6; i++) {
      const p = ok(generate(main, { tier: combo.tier, options: combo.options, mode: combo.mode, seed: 50 + i }));
      const band = DEFAULT_TIERS[combo.tier]!.band;
      expect(p.difficulty).toBeGreaterThanOrEqual(band[0]);
      expect(p.difficulty).toBeLessThanOrEqual(band[1]);
      expect(p.option_count).toBe(combo.options);
      expect(p.options).toHaveLength(combo.options);
      const tier = main.ctx.ix.tierById.get(combo.tier)!;
      expect(tier.families).toContain(p.rule.family);
      for (const o of p.options) expect(o.elements.length).toBeGreaterThanOrEqual(1);
      seen++;
    }
  }
  expect(seen).toBeGreaterThan(100);
});

test("elements per option stay inside the tier's range and no two options are identical (outside identity puzzles)", () => {
  for (const combo of readyCombos) {
    const tier = DEFAULT_TIERS[combo.tier]!;
    for (let i = 0; i < 4; i++) {
      const p = ok(generate(main, { tier: combo.tier, options: combo.options, mode: combo.mode, seed: 300 + i }));
      for (const o of p.options) {
        expect(o.elements.length).toBeGreaterThanOrEqual(tier.elements[0]);
        expect(o.elements.length).toBeLessThanOrEqual(tier.elements[1]);
      }
      if (p.rule.family !== "identity") expect(new Set(p.options.map((o) => canonScene(main.ctx.ix, o)!.key)).size).toBe(p.options.length);
    }
  }
});

// ---- request handling --------------------------------------------------------------------------------------------------------

test("option counts: 4 to 8 are returned exactly, 3 and 9 and anything odd are refused", () => {
  const c = compiled({ tiers: ["T2"], options: [4, 5, 6, 7, 8], modes: ["P"], trials: 12 });
  for (const n of [4, 5, 6, 7, 8]) {
    const p = ok(generate(c, { tier: "T2", options: n, mode: "P", seed: n, accept_limited: true }));
    expect(p.option_count).toBe(n);
    expect(p.options).toHaveLength(n);
  }
  for (const bad of [3, 9, 0, -1, 4.5, 100]) {
    const r = generate(c, { tier: "T2", options: bad, mode: "P", seed: 1, accept_limited: true });
    expect(isEngineError(r) && r.error).toBe("REQUEST_INVALID");
  }
  expect((generate(c, { tier: "T2", options: [3, 5], seed: 1 }) as EngineError).error).toBe("REQUEST_INVALID");
  expect((generate(c, { tier: "T2", options: [6, 5], seed: 1 }) as EngineError).error).toBe("REQUEST_INVALID");
  // a range yields a count inside it
  const counts = new Set<number>();
  for (let s = 0; s < 40; s++) counts.add(ok(generate(c, { tier: "T2", options: [5, 7], mode: "P", seed: s, accept_limited: true })).option_count);
  expect([...counts].every((n) => n >= 5 && n <= 7)).toBe(true);
  expect(counts.size).toBeGreaterThan(1);
});

test("typed errors: unknown tier, mode, locale, family, seed and an empty family list", () => {
  const code = (r: Puzzle | EngineError) => (isEngineError(r) ? r.error : "puzzle");
  const base = { tier: "T2", options: 4, mode: "P" as Mode, seed: 1, accept_limited: true };
  expect(code(generate(main, { ...base, tier: "T0" }))).toBe("REQUEST_INVALID");
  expect(code(generate(main, { ...base, mode: "X" as Mode }))).toBe("REQUEST_INVALID");
  expect(code(generate(main, { ...base, locale: "fr" }))).toBe("REQUEST_INVALID");
  expect(code(generate(main, { ...base, seed: 1.5 }))).toBe("REQUEST_INVALID");
  expect(code(generate(main, { ...base, families: { allow: ["nonsense" as never] } }))).toBe("REQUEST_INVALID");
  // T1 only knows identity: asking for category leaves no family
  expect(code(generate(main, { tier: "T1", options: 4, seed: 1, families: { allow: ["category"] } }))).toBe("REQUEST_INVALID");
  expect(code(generate(main, { tier: "T1", options: 4, seed: 1, families: { exclude: ["identity"] } }))).toBe("REQUEST_INVALID");
  // a combination outside what was validated is blocked
  const blocked = generate(main, { tier: "T8", options: 4, mode: "P", seed: 1 });
  expect(isEngineError(blocked) && blocked.error).toBe("COMBINATION_BLOCKED");
});

test("limited combinations need accept_limited", () => {
  const c = compiled({ tiers: ["T2"], options: [4], modes: ["P"], skipProbe: true });
  // without a probe nothing is better than Limited
  expect(c.combos.get("T2|4|P")?.status).toBe("Limited");
  const refused = generate(c, { tier: "T2", options: 4, mode: "P", seed: 1 });
  expect(isEngineError(refused) && refused.error).toBe("COMBINATION_LIMITED");
  expect(isEngineError(generate(c, { tier: "T2", options: 4, mode: "P", seed: 1, accept_limited: true }))).toBe(false);
});

test("families can be allowed or excluded per request, and the rule family follows", () => {
  const combo = readyCombos.find((x) => x.tier === "T3" && x.mode === "P" && x.options === 4)!;
  for (let s = 0; s < 8; s++) {
    const p = ok(generate(main, { tier: "T3", options: 4, mode: "P", seed: s, families: { allow: ["category"] } }));
    expect(p.rule.family).toBe("category");
    const q = ok(generate(main, { tier: "T3", options: 4, mode: "P", seed: s, families: { exclude: ["category", "finer_category"] } }));
    expect(["category", "finer_category"]).not.toContain(q.rule.family);
  }
  expect(combo.families.length).toBeGreaterThan(1);
});

test("locale: explanations come in the requested language", () => {
  const en = ok(generate(main, { tier: "T2", options: 4, mode: "P", seed: 3, families: { allow: ["category"] }, locale: "en" }));
  const de = ok(generate(main, { tier: "T2", options: 4, mode: "P", seed: 3, families: { allow: ["category"] }, locale: "de" }));
  expect(en.explanation).toContain("The others");
  expect(de.explanation).toContain("Die anderen");
  expect(en.options).toEqual(de.options);
});

// ---- pool and attempt budget -----------------------------------------------------------------------------------------------------

test("POOL_EXHAUSTED when every reachable puzzle is excluded; fingerprints from earlier puzzles are never repeated", () => {
  const tiny: Dictionary = {
    meta: { id: "tiny", version: "1.0.0", schema_version: "1", locales: ["en"], default_locale: "en" },
    colours: { red: { hex: "#D62828", family: "warm", name: { en: "red" } }, blue: { hex: "#1D5FBF", family: "cool", name: { en: "blue" } } },
    labels: { en: {} },
  };
  const c = compile(tiny, { skipProbe: true, scope: { tiers: ["T1"], options: [4], modes: ["C"] } });
  if (!c.ok) throw new Error(c.message);
  const req = { tier: "T1", options: 4, mode: "C" as Mode, seed: 1, accept_limited: true };
  const seen: string[] = [];
  let last: Puzzle | EngineError = generate(c, req);
  while (!isEngineError(last) && seen.length < 6) {
    expect(seen).not.toContain(last.fingerprint);
    seen.push(last.fingerprint);
    last = generate(c, { ...req, exclude: seen });
  }
  expect(seen.length).toBe(2); // three red and one blue, three blue and one red
  expect(isEngineError(last) && last.error).toBe("POOL_EXHAUSTED");
});

test("GENERATION_EXHAUSTED names the most frequent rejection reason and never loosens a rule", () => {
  const dict = referenceDictionary();
  dict.policy = { banned_rules: [{ facet: "identity" }] };
  const c = compile(dict, { skipProbe: true, scope: { tiers: ["T1"], options: [4], modes: ["P"] } });
  if (!c.ok) throw new Error(c.message);
  const r = generate(c, { tier: "T1", options: 4, mode: "P", seed: 1, accept_limited: true });
  expect(isEngineError(r) && r.error).toBe("GENERATION_EXHAUSTED");
  expect(isEngineError(r) && r.message).toContain("rule_banned");
  // banning a whole family leaves no family at all
  const dict2 = referenceDictionary();
  dict2.policy = { banned_rules: [{ family: "identity" }] };
  const c2 = compile(dict2, { skipProbe: true, scope: { tiers: ["T1"], options: [4], modes: ["P"] } });
  if (!c2.ok) throw new Error(c2.message);
  expect((generate(c2, { tier: "T1", options: 4, mode: "P", seed: 1, accept_limited: true }) as EngineError).error).toBe("REQUEST_INVALID");
});

test("policy can disable and reprice a family", () => {
  const dict = referenceDictionary();
  dict.policy = { families: { category: { enabled: false }, single_attribute: { scale: 2 } } };
  const c = compile(dict, { skipProbe: true, scope: { tiers: ["T2"], options: [4], modes: ["P"] } });
  if (!c.ok) throw new Error(c.message);
  for (let s = 0; s < 12; s++) {
    const p = ok(generate(c, { tier: "T2", options: 4, mode: "P", seed: s, accept_limited: true }));
    expect(p.rule.family).not.toBe("category");
    if (p.rule.family === "single_attribute") expect(p.certificate.answer_cost).toBeGreaterThanOrEqual(2);
  }
});

// ---- batches ---------------------------------------------------------------------------------------------------------------------

test("generate_batch returns distinct puzzles with balanced answer positions and mixed families", () => {
  const out = generateBatch(main, { tier: "T2", options: [4, 4], mode: "P", seed: 9 }, 48);
  if (isEngineError(out)) throw new Error(out.message);
  expect(out).toHaveLength(48);
  expect(new Set(out.map((p) => p.fingerprint)).size).toBe(48);
  const positions = [0, 0, 0, 0];
  for (const p of out) positions[p.answer_index]!++;
  expect(Math.max(...positions) - Math.min(...positions)).toBeLessThanOrEqual(1);
  expect(new Set(out.map((p) => p.rule.family)).size).toBeGreaterThanOrEqual(2);
  // repeatable as a whole
  expect(JSON.stringify(generateBatch(main, { tier: "T2", options: [4, 4], mode: "P", seed: 9 }, 48))).toBe(JSON.stringify(out));
  // fingerprints already shown are kept out
  const next = generateBatch(main, { tier: "T2", options: 4, mode: "P", seed: 9, exclude: out.slice(0, 20).map((p) => p.fingerprint) }, 20);
  if (isEngineError(next)) throw new Error(next.message);
  const shown = new Set(out.slice(0, 20).map((p) => p.fingerprint));
  for (const p of next) expect(shown.has(p.fingerprint)).toBe(false);
});

test("answer position: chi-square over the options of generated puzzles gives p above 0.01", () => {
  for (const n of [4, 5, 8]) {
    const combo = combos(compiled({ tiers: ["T2"], options: [n], modes: ["P"], skipProbe: true }), "Limited")[0];
    expect(combo).toBeDefined();
    const c = compiled({ tiers: ["T2"], options: [n], modes: ["P"], skipProbe: true });
    const counts = new Array(n).fill(0);
    const runs = 40 * n;
    for (let s = 0; s < runs; s++) counts[ok(generate(c, { tier: "T2", options: n, mode: "P", seed: 5000 + s, accept_limited: true })).answer_index]++;
    const p = chiSquareP(chiSquare(counts), n - 1);
    expect(p, `n=${n} counts ${counts.join(",")}`).toBeGreaterThan(0.01);
  }
});

// ---- symmetry ---------------------------------------------------------------------------------------------------------------------

test("symmetry: turning and mirroring every shape and pictogram never shows an invisible difference", () => {
  const ix = main.ctx.ix;
  const glyphs = [...ix.sIds, ...ix.pIds];
  for (const glyph of glyphs) {
    const def = ix.shapes[ix.sIdx.get(glyph) ?? -1] ?? ix.pictos[ix.pIdx.get(glyph) ?? -1]!;
    const keys = new Set<string>();
    for (let turn = 0; turn < 360; turn += 45) for (const mirror of [false, true]) keys.add(canonScene(ix, { arrangement: "single", elements: [{ glyph, turn, mirror }] })!.key);
    // visible turns among the eight multiples of 45 degrees: distinct angles modulo 360 / rotation order
    const period = def.rotation_order === "inf" ? Infinity : 360 / def.rotation_order;
    const turns = new Set<number>();
    for (let t = 0; t < 360; t += 45) turns.add(period === Infinity ? 0 : Math.round((t % period) * 1e6) / 1e6);
    const sided = def.mirror_axes === 0 ? 2 : 1;
    expect(keys.size, glyph).toBe(turns.size * sided);
  }
});

test("symmetry: generated options only carry the visible form of turns and mirrors", () => {
  let checked = 0;
  for (const combo of readyCombos) {
    const p = ok(generate(main, { tier: combo.tier, options: combo.options, mode: combo.mode, seed: 77 }));
    for (const o of p.options) {
      const canon = sceneToJson(canonScene(main.ctx.ix, o)!);
      expect(canon).toEqual(o);
      checked++;
    }
  }
  expect(checked).toBeGreaterThan(100);
});

// ---- independent brute force and planted rivals -----------------------------------------------------------------------------------

function sample(c: Compiled, perCombo: number, seed0 = 0): Puzzle[] {
  const out: Puzzle[] = [];
  for (const combo of combos(c, "Ready")) {
    for (let i = 0; i < perCombo; i++) {
      const r = generate(c, { tier: combo.tier, options: combo.options, mode: combo.mode, seed: seed0 + i });
      if (!isEngineError(r)) out.push(r);
    }
  }
  return out;
}

const puzzles = sample(main, 9);

test("one answer: an independently written brute-force checker agrees with the verifier on every accepted puzzle", () => {
  const brute = new Brute(main.dict);
  expect(puzzles.length).toBeGreaterThan(200);
  let disagreements = 0;
  for (const p of puzzles) {
    const strong = brute.strong(p.options);
    const found = [...strong.keys()];
    // scenes with a cut shape hold arguments about regions that the checker does not model: it may only find nobody else
    // a conditional puzzle has no strong answer by design: the checker must find nobody
    const agrees = p.rule.family === "conditional" ? found.length === 0 : Brute.hasSplit(p.options) ? found.every((i) => i === p.answer_index) : found.length === 1 && found[0] === p.answer_index;
    if (!agrees) disagreements++;
    const v = verify(main, p.options, { tier: p.tier, intended: p.answer_index });
    if (!v.decision.accepted) disagreements++;
  }
  expect(disagreements).toBe(0);
}, 60000);

test("planted rivals: a second valid answer injected into accepted puzzles is always rejected", () => {
  const bruteForce = new Brute(main.dict);
  let rejected = 0;
  let strong = 0;
  let total = 0;
  for (const p of puzzles) {
    const j = (p.answer_index + 1) % p.options.length;
    // everything but option j is made the same size; j is made another size: a new strong argument for j
    const planted: Scene[] = p.options.map((o, i) => ({ ...o, elements: o.elements.map((e) => ({ ...e, size: i === j ? ("small" as const) : ("medium" as const) })) }));
    if (p.rule.family === "single_attribute" && p.rule.attribute === "size") continue;
    const v = verify(main, planted, { tier: p.tier, intended: p.answer_index });
    total++;
    if (!v.decision.accepted) rejected++;
    if (v.decision.reason === "strong_rival") strong++;
    // the brute-force checker also sees two strong answers (or none for the planted answer)
    const b = bruteForce.strong(planted);
    expect(b.has(j)).toBe(true);
  }
  expect(total).toBeGreaterThan(150);
  expect(rejected).toBe(total);
  expect(strong / total).toBeGreaterThan(0.8);
}, 60000);

test("certificates are reproducible and the winning rule singles out the answer", () => {
  for (const p of puzzles.slice(0, 80)) {
    const v = verify(main, p.options, { tier: p.tier, intended: p.answer_index });
    expect(v.decision.accepted).toBe(true);
    const winning = v.singled.find((s) => s.index === p.answer_index && s.cost === p.certificate.answer_cost);
    expect(winning).toBeDefined();
    expect(v.decision.closestRival?.cost ?? null).toBe(p.certificate.closest_rival?.cost ?? null);
  }
});

test("colour-free puzzles use no colour at all: no colour rule, no colour noise", () => {
  const c = compiled({ tiers: ["T2", "T3"], options: [4, 6], modes: ["P", "S", "PS"], trials: 12 });
  let n = 0;
  for (const tier of ["T2", "T3"]) {
    for (let s = 0; s < 25; s++) {
      const r = generate(c, { tier, options: [4, 6], mode: "any", seed: s, colour_free: true, accept_limited: true });
      if (isEngineError(r)) continue;
      n++;
      expect(r.mode.includes("C")).toBe(false);
      for (const o of r.options) for (const e of o.elements) expect(e.colour).toBeUndefined();
      expect(JSON.stringify(r.rule)).not.toContain("colour");
    }
  }
  expect(n).toBeGreaterThan(20);
  expect((generate(c, { tier: "T2", options: 4, mode: "C", seed: 1, colour_free: true, accept_limited: true }) as EngineError).error).toBe("REQUEST_INVALID");
});
