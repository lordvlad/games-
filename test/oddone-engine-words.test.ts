/**
 * Words in the odd-one-out engine (modes W and WC): the switch, the valid modes, determinism, one answer proved twice (the engine's verifier
 * and the independent brute-force checker), the locked part of speech, the pig case (a word with two tags), planted rivals, hidden fact rivals,
 * and the validation of the word modes.
 */
import { expect, test } from "bun:test";
import { compile, describeOption, generate, generateBatch, isEngineError, validate, verify, type Compiled, type FamilyId, type Mode, type Puzzle, type Request, type Scene } from "../src/oddone-engine";
import { Brute } from "./oddone-engine-bruteforce";
import { referenceDictionary } from "./fixtures/oddone-reference-dict";
import { UNKNOWN_FACTS, wordDictionary, wordRows } from "./fixtures/oddone-word-dict";

const TIERS = ["T3", "T4", "T5", "T6", "T7"];
const COUNTS = [4, 5, 6, 7, 8];
const MODES: Mode[] = ["W", "WC"];

let all: Compiled | null = null;
/** The word fixture compiled for every word combination from T3 on (no probe: requests accept the limited status that skipping it leaves). */
function words(): Compiled {
  if (!all) {
    const c = compile(wordDictionary(), { skipProbe: true, scope: { tiers: ["T1", "T2", ...TIERS, "T8"], options: COUNTS, modes: MODES } });
    if (!c.ok) throw new Error(c.message);
    all = c;
  }
  return all;
}

function make(c: Compiled, req: Omit<Request, "accept_limited">): Puzzle {
  const p = generate(c, { ...req, accept_limited: true });
  if (isEngineError(p)) throw new Error(`${req.tier} ${req.options} ${req.mode} seed ${req.seed}: ${p.error} ${p.message}`);
  return p;
}

function posOf(id: string): string {
  const word = wordDictionary().pictograms?.[id]?.word;
  if (!word) throw new Error(`${id} is not a word`);
  return word.pos;
}
const glyphs = (p: Puzzle): string[] => p.options.flatMap((o) => o.elements.map((e) => e.glyph));
const scene = (...w: string[]): Scene => ({ arrangement: w.length === 1 ? "single" : "row", elements: w.map((x, i) => ({ glyph: `w.${x}`, slot: i })) });

// ---- the switch and the valid modes -----------------------------------------------------------------------------------------------

test("the switch is policy.words: without it a word mode is refused and the report holds no word combination; the word glyphs only leave a note", () => {
  const c = compile(wordDictionary({ words: false }), { skipProbe: true, scope: { tiers: ["T3"], options: [5], modes: ["P", "W"] } });
  expect(c.ok).toBe(true);
  if (!c.ok) return;
  const out = generate(c, { tier: "T3", options: 5, mode: "W", seed: 1, accept_limited: true });
  expect(isEngineError(out) && out.error).toBe("REQUEST_INVALID");
  expect(isEngineError(out) && out.message).toMatch(/policy\.words/);
  expect(c.report.findings.some((f) => f.code === "WORDS_NOT_SWITCHED_ON" && f.severity === "note")).toBe(true);
  // the dictionary without word glyphs and without the switch: no word mode in the report unless a scope names one, "any" never names one
  const ref = validate(referenceDictionary(), { tiers: ["T3"], options: [5] }, { skipProbe: true });
  expect(new Set(ref.combinations.map((x) => x.mode))).toEqual(new Set(["P", "C", "S", "PC", "PS", "CS", "PCS"]));
  const named = validate(referenceDictionary(), { tiers: ["T3"], options: [5], modes: ["W"] }, { skipProbe: true });
  expect(named.combinations.map((x) => x.status)).toEqual(["Blocked"]);
  expect(named.findings.some((f) => f.code === "WORDS_MISSING")).toBe(true);
});

test("valid modes are W and WC; a word never mixes with pictures or shapes (PW, WS, PWC, WCS are unknown modes); colour-free requests keep W", () => {
  const c = words();
  for (const mode of ["PW", "WS", "PWC", "WCS", "PCW", "CW"]) {
    const out = generate(c, { tier: "T3", options: 5, mode: mode as Mode, seed: 1, accept_limited: true });
    expect(isEngineError(out) && out.error, mode).toBe("REQUEST_INVALID");
  }
  for (const mode of MODES) expect(isEngineError(generate(c, { tier: "T4", options: 5, mode, seed: 3, accept_limited: true })), mode).toBe(false);
  const free = make(c, { tier: "T3", options: 5, mode: "any", seed: 4, colour_free: true });
  expect(free.mode).toBe("W");
});

test("mode any includes the word modes only when the dictionary switched them on; a words-only dictionary then makes word puzzles", () => {
  const c = words();
  const seen = new Set<string>();
  for (let s = 1; s <= 30; s++) seen.add(make(c, { tier: "T4", options: 6, mode: "any", seed: s }).mode);
  expect(seen).toEqual(new Set(["W", "WC"]));
});

test("T1 and T2 never use words: the engine refuses them and the report says why; the first tier is configurable", () => {
  const c = words();
  for (const tier of ["T1", "T2"]) {
    const out = generate(c, { tier, options: 4, mode: "W", seed: 1, accept_limited: true });
    expect(isEngineError(out) && out.error, tier).toBe("COMBINATION_BLOCKED");
    const cb = c.report.combinations.filter((x) => x.tier === tier);
    expect(cb.length).toBeGreaterThan(0);
    for (const x of cb) expect(x.status).toBe("Blocked");
  }
  expect(c.report.findings.find((f) => f.code === "WORDS_TIER_TOO_YOUNG")?.severity).toBe("blocking");
  const later = wordDictionary();
  (later.policy as NonNullable<typeof later.policy>).words = { from_tier: "T5" };
  const r = validate(later, { tiers: ["T3", "T4", "T5"], options: [5], modes: ["W"] }, { skipProbe: true });
  expect(r.combinations.map((x) => `${x.tier}:${x.status === "Blocked"}`)).toEqual(["T3:true", "T4:true", "T5:false"]);
});

// ---- generation -----------------------------------------------------------------------------------------------------------------

test("word puzzles are deterministic and made for every tier from T3, option count 4-8 and word mode: text glyphs only, one word set per line, at most four lines", () => {
  const c = words();
  const dict = wordDictionary();
  let made = 0;
  for (const tier of TIERS) {
    for (const n of COUNTS) {
      for (const mode of MODES) {
        for (let seed = 1; seed <= 4; seed++) {
          const req = { tier, options: n, mode, seed } as const;
          const p = make(c, req);
          expect(make(c, req), `${tier} ${n} ${mode} ${seed}`).toEqual(p);
          expect(p.mode).toBe(mode);
          expect(p.option_count).toBe(n);
          expect(p.options.length).toBe(n);
          expect(p.answer_index).toBeGreaterThanOrEqual(0);
          expect(p.answer_index).toBeLessThan(n);
          for (const o of p.options) {
            expect(o.arrangement === "single" || o.arrangement === "row").toBe(true);
            expect(o.elements.length).toBeGreaterThanOrEqual(1);
            expect(o.elements.length).toBeLessThanOrEqual(4);
            for (const e of o.elements) {
              expect(dict.pictograms?.[e.glyph]?.word, e.glyph).toBeTruthy();
              expect(e.turn ?? 0).toBe(0);
              expect(e.mirror ?? false).toBe(false);
              expect(e.size ?? "medium").toBe("medium");
              expect(e.fill ?? "solid").toBe("solid");
              if (mode === "W") expect(e.colour).toBeUndefined();
            }
          }
          expect(p.explanation).not.toMatch(/[{}]|undefined|NaN/);
          made++;
        }
      }
    }
  }
  expect(made).toBe(TIERS.length * COUNTS.length * MODES.length * 4);
});

test("the tier's word window is kept: T3 draws only on words of familiarity 0.9 and above", () => {
  const c = words();
  const fam = new Map(wordRows().map((r) => [r.id, wordDictionary().pictograms?.[r.id]?.familiarity as number]));
  for (let s = 1; s <= 40; s++) for (const g of glyphs(make(c, { tier: "T3", options: 5, mode: "W", seed: s }))) expect(fam.get(g) as number).toBeGreaterThanOrEqual(0.9);
  let low = 0;
  for (let s = 1; s <= 40; s++) for (const g of glyphs(make(c, { tier: "T7", options: 6, mode: "W", seed: s }))) if ((fam.get(g) as number) < 0.9) low++;
  expect(low).toBeGreaterThan(0);
});

test("every puzzle has one answer: the engine's verifier accepts the planted option and the independent brute-force checker finds no other strong argument", () => {
  const c = words();
  const brute = new Brute(wordDictionary());
  let checked = 0;
  for (const tier of TIERS) {
    for (const n of COUNTS) {
      for (const mode of MODES) {
        for (let seed = 11; seed <= 13; seed++) {
          const p = make(c, { tier, options: n, mode, seed });
          const v = verify(c, p.options, { tier, intended: p.answer_index });
          expect(v.problems, `${tier} ${n} ${mode} ${seed}`).toEqual([]);
          expect(v.decision.accepted, `${tier} ${n} ${mode} ${seed} ${v.decision.reason}`).toBe(true);
          expect(v.decision.answer).toBe(p.answer_index);
          const strong = brute.strong(p.options);
          for (const idx of strong.keys()) expect(idx, `${p.id} ${[...(strong.get(idx) ?? [])].join(",")}`).toBe(p.answer_index);
          expect(strong.has(p.answer_index), p.id).toBe(true);
          checked++;
        }
      }
    }
  }
  expect(checked).toBe(TIERS.length * COUNTS.length * MODES.length * 3);
});

test("a batch of word puzzles is distinct and spreads the answer over the positions", () => {
  const c = words();
  const batch = generateBatch(c, { tier: "T4", options: 5, mode: "W", seed: 9, accept_limited: true }, 40);
  expect(isEngineError(batch)).toBe(false);
  if (isEngineError(batch)) return;
  expect(new Set(batch.map((p) => p.fingerprint)).size).toBe(40);
  const at = Array<number>(5).fill(0);
  for (const p of batch) at[p.answer_index] = (at[p.answer_index] as number) + 1;
  for (const k of at) expect(k).toBeGreaterThanOrEqual(5);
});

// ---- part of speech --------------------------------------------------------------------------------------------------------------

test("all words of a puzzle share one part of speech, and nouns, adjectives and verbs all come up; in German a puzzle never mixes capitals with lower case", () => {
  const c = words();
  const seen = new Set<string>();
  const d = wordDictionary();
  for (let s = 1; s <= 120; s++) {
    const p = make(c, { tier: s % 2 ? "T4" : "T5", options: 5, mode: "W", seed: s, locale: "de" });
    const pos = new Set(glyphs(p).map(posOf));
    expect(pos.size, p.id).toBe(1);
    seen.add([...pos][0] as string);
    const caps = new Set(glyphs(p).map((g) => {
      const label = (d.labels.de as Record<string, string>)[g] as string;
      return label[0] === (label[0] as string).toUpperCase();
    }));
    expect(caps.size, `${p.id} ${glyphs(p).join(" ")}`).toBe(1);
    expect(caps.has(true)).toBe(pos.has("n"));
  }
  expect(seen).toEqual(new Set(["n", "a", "v"]));
});

test("the verifier refuses a puzzle that mixes parts of speech or words with pictures: the part of speech is a locked facet, not an argument", () => {
  const c = words();
  const mixed = verify(c, [scene("fox"), scene("bear"), scene("wolf"), scene("lion"), scene("happy")], { tier: "T3", intended: 4 });
  expect(mixed.problems.join(" ")).toMatch(/part of speech/);
  expect(mixed.decision.accepted).toBe(false);
  expect(mixed.singled).toEqual([]);
  // a scene that frames a word, or mixes it with a swatch, is no scene
  const framed = verify(c, [{ arrangement: "nested", elements: [{ glyph: "w.fox" }, { glyph: "w.bear" }] }, scene("bear"), scene("wolf"), scene("lion")], { tier: "T3" });
  expect(framed.problems.join(" ")).toMatch(/framed/);
  const swatch = verify(c, [{ arrangement: "row", elements: [{ glyph: "w.fox" }, { glyph: "swatch", colour: "red" }] }, scene("bear"), scene("wolf"), scene("lion")], { tier: "T3" });
  expect(swatch.problems.join(" ")).toMatch(/words or pictures/);
  expect(verify(c, [scene("fox", "bear", "wolf", "lion", "tiger"), scene("bear"), scene("wolf"), scene("lion")], { tier: "T3" }).problems.join(" ")).toMatch(/at most 4/);
});

// ---- rule families ---------------------------------------------------------------------------------------------------------------

const FAMILIES: Record<string, { modes: Mode[]; tier: string }> = {
  identity: { modes: ["W", "WC"], tier: "T3" },
  count: { modes: ["W", "WC"], tier: "T3" },
  category: { modes: ["W", "WC"], tier: "T3" },
  finer_category: { modes: ["W", "WC"], tier: "T4" },
  relation: { modes: ["W", "WC"], tier: "T4" },
  number_property: { modes: ["W", "WC"], tier: "T5" },
  single_attribute: { modes: ["WC"], tier: "T3" },
};

test("the families that make sense for text work through the same paths: identity, count of words, category, finer category, relation, number, colour of WC", () => {
  const c = words();
  const brute = new Brute(wordDictionary());
  for (const [family, { modes, tier }] of Object.entries(FAMILIES)) {
    for (const mode of modes) {
      let made = 0;
      for (let seed = 1; seed <= 40 && made < 6; seed++) {
        const out = generate(c, { tier, options: 6, mode, seed, accept_limited: true, families: { allow: [family as FamilyId] } });
        if (isEngineError(out)) continue;
        expect(out.rule.family as string, `${family} ${mode}`).toBe(family);
        const v = verify(c, out.options, { tier, intended: out.answer_index });
        expect(v.decision.accepted, `${family} ${mode} ${v.decision.reason}`).toBe(true);
        for (const idx of brute.strong(out.options).keys()) expect(idx, `${family} ${mode}`).toBe(out.answer_index);
        made++;
      }
      expect(made, `${family} in ${mode}`).toBeGreaterThanOrEqual(3);
    }
  }
});

test("families that need pictures, shapes, frames or turns are not offered for words: the request is blocked, the combination lists none of them", () => {
  const c = words();
  for (const family of ["symmetry_regions", "turn_mirror", "within_option_match", "conditional"] as FamilyId[]) {
    const out = generate(c, { tier: "T8", options: 6, mode: "WC", seed: 1, accept_limited: true, families: { allow: [family] } });
    expect(isEngineError(out) && out.error, family).toBe("COMBINATION_BLOCKED");
  }
  for (const x of c.report.combinations.filter((cb) => cb.mode === "W" && cb.tier !== "T1" && cb.tier !== "T2")) expect(x.families).not.toContain("single_attribute");
  for (const x of c.report.combinations.filter((cb) => cb.mode.includes("W") && cb.tier === "T8")) {
    for (const f of ["symmetry_regions", "turn_mirror", "within_option_match", "conditional"] as FamilyId[]) expect(x.families, `${x.mode} ${x.options}`).not.toContain(f);
  }
});

test("the count rule counts words: options show the same number of words, one a different number; the explanation says words", () => {
  const c = words();
  let seen = 0;
  for (let s = 1; s <= 30; s++) {
    const out = generate(c, { tier: "T4", options: 5, mode: "W", seed: s, accept_limited: true, families: { allow: ["count"] } });
    if (isEngineError(out)) continue;
    const sizes = out.options.map((o) => o.elements.length);
    const others = sizes.filter((_, i) => i !== out.answer_index);
    expect(new Set(others).size).toBe(1);
    expect(sizes[out.answer_index]).not.toBe(others[0]);
    expect(out.explanation).toMatch(/\bwords?\b/);
    seen++;
  }
  expect(seen).toBeGreaterThan(10);
});

test("WC sets the words in palette colours: the colour is the noise (or the rule), and a W puzzle has no colour at all", () => {
  const c = words();
  let coloured = 0;
  for (let s = 1; s <= 40; s++) {
    const wc = make(c, { tier: "T4", options: 5, mode: "WC", seed: s });
    if (wc.options.some((o) => o.elements.some((e) => e.colour !== undefined))) coloured++;
    const plain = make(c, { tier: "T4", options: 5, mode: "W", seed: s });
    for (const g of plain.options.flatMap((o) => o.elements)) expect(g.colour).toBeUndefined();
  }
  expect(coloured).toBeGreaterThan(5);
});

// ---- the pig case -----------------------------------------------------------------------------------------------------------------

test("the pig case: a word in two tags is a member of both, so a puzzle that could be read either way has a second answer and is refused", () => {
  const c = words();
  // pig is a mammal and a farm animal; fox, bear, wolf are wild mammals, the eagle is a (wild) bird
  const v = verify(c, [scene("fox"), scene("bear"), scene("wolf"), scene("pig"), scene("eagle")], { tier: "T3", intended: 4 });
  expect(v.decision.accepted).toBe(false);
  expect(v.decision.reason).toBe("strong_rival");
  // the eagle (not a mammal) and the pig (not wild) are both singled out: by their tags
  const singled = new Set(v.singled.filter((s) => s.strength === "strong").map((s) => s.index));
  expect(singled).toEqual(new Set([3, 4]));
  expect(v.singled.some((s) => s.index === 3 && /wild/.test(s.facet))).toBe(true);
  // without the eagle the pig stands alone: the only farm animal among wild mammals is a fine answer
  const alone = verify(c, [scene("fox"), scene("bear"), scene("wolf"), scene("lion"), scene("pig")], { tier: "T3", intended: 4 });
  expect(alone.decision.accepted).toBe(true);
  // a mammal puzzle whose odd option is a farm animal: "not a mammal" is false for the cow, so it cannot be the answer to that rule
  const cow = verify(c, [scene("fox"), scene("bear"), scene("wolf"), scene("lion"), scene("cow")], { tier: "T3", intended: 4 });
  expect(cow.singled.some((s) => s.index === 4 && s.facet === "cat:k.mammal")).toBe(false);
});

test("the engine never claims what the pig case would falsify: in every category puzzle the others belong to the named concept and the odd option does not", () => {
  const c = words();
  const brute = new Brute(wordDictionary());
  let checked = 0;
  for (const mode of MODES) {
    for (let s = 1; s <= 120; s++) {
      const out = generate(c, { tier: s % 3 === 0 ? "T5" : "T4", options: 5 + (s % 2), mode, seed: s, accept_limited: true, families: { allow: ["category", "finer_category"] } });
      if (isEngineError(out)) continue;
      const concept = out.rule.concept as string;
      expect(concept.startsWith("not:"), out.id).toBe(false);
      out.options.forEach((o, i) => {
        for (const e of o.elements) {
          const member = brute.belongs(e.glyph, concept);
          if (i === out.answer_index) expect(member, `${out.id} ${e.glyph} in ${concept}`).not.toBe(true);
          else expect(member, `${out.id} ${e.glyph} in ${concept}`).toBe(true);
        }
      });
      checked++;
    }
  }
  expect(checked).toBeGreaterThan(100);
});

// ---- planted rivals and hidden facts ------------------------------------------------------------------------------------------------

test("planted rivals are found: a second odd option, a second answer through the tag of one word, a part of speech that differs", () => {
  const c = words();
  const brute = new Brute(wordDictionary());
  // two fruit among animals: nobody is singled out
  const two = [scene("apple"), scene("pear"), scene("shark"), scene("trout"), scene("tuna")];
  const none = verify(c, two, { tier: "T3", intended: 0 });
  expect(none.decision.accepted).toBe(false);
  expect(none.decision.reason).toBe("no_answer");
  expect(brute.strong(two).size).toBe(0);
  // a generated puzzle with one of the others swapped for a second odd word is refused, whatever the family
  let swapped = 0;
  for (let s = 1; s <= 60 && swapped < 12; s++) {
    const p = make(c, { tier: "T3", options: 5, mode: "W", seed: s });
    if (p.options.some((o) => o.elements.length > 1)) continue;
    const oddWord = (p.options[p.answer_index] as Scene).elements[0]?.glyph as string;
    const other = p.answer_index === 0 ? 1 : 0;
    const options = p.options.map((o, i) => (i === other ? { ...o, elements: [{ glyph: oddWord, slot: 0 }] } : o));
    const v = verify(c, options, { tier: "T3" });
    expect(v.decision.accepted, p.id).toBe(false);
    swapped++;
  }
  expect(swapped).toBeGreaterThan(5);
});

test("hidden fact rivals: an option whose fact is unknown could be a second answer, so the verifier reports it and refuses it when weak arguments are not allowed", () => {
  const c = words();
  expect(UNKNOWN_FACTS).toContain("pike");
  const risky = [scene("apple"), scene("shark"), scene("trout"), scene("tuna"), scene("pike")];
  const v = verify(c, risky, { tier: "T3", intended: 0, weak_rivals: "forbid" });
  expect(v.gaps.map((g) => g.facet).sort()).toEqual(["rel:found_in:k.found_in.sky", "rel:found_in:k.found_in.water"]);
  expect(v.hidden.some((h) => h.index === 4 && h.facet === "rel:found_in:k.found_in.sky")).toBe(true);
  expect(v.decision.accepted).toBe(false);
  expect(v.decision.reason).toBe("unknown");
  // the same puzzle with a fish whose facts are stated has no gap and is accepted
  const known = verify(c, [scene("apple"), scene("shark"), scene("trout"), scene("tuna"), scene("herring")], { tier: "T3", intended: 0, weak_rivals: "forbid" });
  expect(known.gaps).toEqual([]);
  expect(known.decision.accepted).toBe(true);
});

// ---- descriptions and explanations ------------------------------------------------------------------------------------------------------

test("an option is described by its words, in the player's language; explanations name the group and say words, in English and in German", () => {
  const c = words();
  for (const locale of ["en", "de"]) {
    const texts = new Set<string>();
    for (let s = 1; s <= 30; s++) {
      const p = make(c, { tier: "T4", options: 5, mode: "W", seed: s, locale, families: { allow: ["category", "finer_category"] } });
      const labels = (wordDictionary().labels[locale] ?? {}) as Record<string, string>;
      p.options.forEach((o) => {
        const d = describeOption(c, o, locale);
        expect(d.split(", ").sort()).toEqual(o.elements.map((e) => labels[e.glyph] as string).sort());
        expect(d).not.toMatch(/^(row|Reihe):/);
      });
      texts.add(p.explanation);
      if (locale === "en") expect(p.explanation).toMatch(/words/);
      else {
        expect(p.explanation).toMatch(/Wörter/);
        expect(p.explanation).not.toMatch(/\bthe\b|\bwords\b|\bbelongs\b/);
      }
      expect(p.explanation).toMatch(locale === "en" ? /group|none of them/ : /Gruppe|keines davon/);
    }
    expect(texts.size, locale).toBeGreaterThan(10);
  }
});

// ---- validation ----------------------------------------------------------------------------------------------------------------------

test("validation of the word modes: Ready from T3 with a probe, concept sizes per part of speech, capacity, and findings for what a word dictionary can get wrong", () => {
  const r = validate(wordDictionary(), { tiers: ["T3", "T5", "T7"], options: [4, 6], modes: MODES }, { probeTrials: 24 });
  expect(r.valid).toBe(true);
  expect(r.combinations.length).toBe(12);
  for (const cb of r.combinations) {
    expect(cb.status, `${cb.tier} ${cb.options} ${cb.mode}`).toBe("Ready");
    expect(cb.capacity).toBeGreaterThanOrEqual(200);
    expect(cb.probe?.succeeded).toBe(24);
    expect(cb.families).toContain("category");
  }
  // the concept size note names every part of speech
  const big = validate(wordDictionary(), { tiers: ["T4"], options: [8], modes: ["W"] }, { skipProbe: true });
  const size = big.findings.find((f) => f.code === "DIV_CONCEPT_SIZE");
  expect(size).toBeTruthy();
  const measured = size?.measured;
  const byPos = typeof measured === "object" && measured !== null && "by_pos" in measured ? measured.by_pos : null;
  expect(typeof byPos === "object" && byPos !== null ? Object.keys(byPos).sort() : null).toEqual(["a", "n", "v"]);

  // words switched on but none defined
  const none = wordDictionary();
  for (const id of Object.keys(none.pictograms ?? {})) delete (none.pictograms as Record<string, unknown>)[id];
  none.facts = [];
  delete none.relations;
  (none.pictograms as Record<string, unknown>)["x"] = { asset: "x.png", concepts: ["k.mammal"], natural_colours: [], recolourable: true, rotation_order: 1, mirror_axes: 0, familiarity: 1 };
  (none.labels.en as Record<string, string>).x = "x";
  (none.labels.de as Record<string, string>).x = "x";
  const missing = validate(none, { tiers: ["T3"], options: [5], modes: ["W"] }, { skipProbe: true });
  expect(missing.findings.some((f) => f.code === "WORDS_MISSING" && f.severity === "blocking")).toBe(true);

  // two words that read alike in one part of speech cannot be told apart
  const twin = wordDictionary();
  (twin.labels.en as Record<string, string>)["w.pear"] = "apple";
  const dup = validate(twin, { tiers: ["T3"], options: [5], modes: ["W"] }, { skipProbe: true });
  expect(dup.findings.some((f) => f.code === "PERC_GLYPHS_INDISTINGUISHABLE" && f.path === "pictograms.w.pear")).toBe(true);

  // a word with an unknown concept (a farm animal that would be unrelated to the wild ones) is reported as incomplete
  const gap = wordDictionary();
  (gap.concepts as NonNullable<typeof gap.concepts>)["k.wild"] = { level: "basic", parents: ["k.animals"] };
  (gap.concepts as NonNullable<typeof gap.concepts>)["k.farm"] = { level: "basic", parents: ["k.animals"] };
  const incomplete = validate(gap, { tiers: ["T3"], options: [5], modes: ["W"] }, { skipProbe: true });
  expect(incomplete.findings.some((f) => f.code === "COMPL_CONCEPT_UNKNOWN")).toBe(true);
});

test("a word's glyph is checked: the structure of `word`, a word without palette colours cannot be set in WC", () => {
  const bad = wordDictionary();
  (bad.pictograms as NonNullable<typeof bad.pictograms>)["w.fox"] = { ...(bad.pictograms?.["w.fox"] as object), word: { pos: "" } } as never;
  const r = validate(bad, { tiers: ["T3"], options: [5], modes: ["W"] }, { skipProbe: true });
  expect(r.valid).toBe(false);
  expect(r.findings.some((f) => f.path === "pictograms.w.fox.word.pos")).toBe(true);

  const fixed = wordDictionary();
  for (const p of Object.values(fixed.pictograms ?? {})) p.recolourable = false;
  const wc = validate(fixed, { tiers: ["T4"], options: [5], modes: ["W", "WC"] }, { skipProbe: true });
  expect(wc.combinations.find((x) => x.mode === "W")?.status).not.toBe("Blocked");
  expect(wc.combinations.find((x) => x.mode === "WC")?.families.length).toBe(0);
});
