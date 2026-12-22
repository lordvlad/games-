/**
 * Validation of the odd-one-out engine: a set of deliberately broken dictionaries, one per finding code. Every expected code must
 * be reported, with its severity, a path that points into the dictionary, the combinations it affects, measured and required
 * values and a concrete fix.
 *
 * Every dictionary is the reference dictionary with the smallest mutation that provokes the code, validated for one narrow scope
 * (tier x option count x mode). The probe is skipped unless the code belongs to the probe.
 *
 * Codes that the engine can emit and that are covered here (each by at least one test below):
 *   STRUCT_TYPE STRUCT_RANGE STRUCT_SECTION_MISSING
 *   REF_UNKNOWN_ID REF_ID_CLASH REF_ASSET_UNRESOLVED REF_LABEL_MISSING REF_FACT_DOMAIN
 *   LOGIC_CONCEPT_CYCLE LOGIC_DISJOINT_SELF LOGIC_DISJOINT_MEMBER LOGIC_FACT_CONFLICT
 *   COMPL_CONCEPT_UNKNOWN COMPL_RELATION_UNKNOWN
 *   PERC_COLOUR_TOO_CLOSE PERC_COLOUR_CVD PERC_SYMMETRY_MISMATCH PERC_SIDES_MISMATCH PERC_GLYPHS_INDISTINGUISHABLE
 *   REL_MODE_NEEDS_ELEMENTS REL_IDENTITY_TOO_FEW REL_ATTRIBUTE_VARIETY REL_COUNT_NO_REPEATABLE REL_CONCEPT_TOO_SMALL
 *   REL_NO_OUTSIDER REL_FINER_NO_PARENT REL_RELATION_TOO_FEW REL_NUMBER_NO_OUTCOMES REL_MATCH_NO_PAIR
 *   REL_SYMMETRY_ONE_SIDED REL_TURN_NO_ASYMMETRIC REL_CONDITIONAL_FACETS
 *   DIV_BALANCE DIV_CAPACITY DIV_CONCEPT_SIZE DIV_CONCEPT_SPREAD DIV_IDENTITY_GLYPHS DIV_INDEPENDENCE DIV_REUSE
 *   PROBE_SKIPPED PROBE_FAILED PROBE_NOT_DISTINCT
 *
 */
import { describe, expect, test } from "bun:test";
import { compile, generate, isEngineError, validate, type Combination, type Finding, type Mode, type Severity, type ValidateScope, type ValidationReport } from "../src/oddone-engine";
import { referenceDictionary } from "./fixtures/oddone-reference-dict";

// ---- helpers ------------------------------------------------------------------------------------------------------------

/** The dictionary is edited as loose JSON: the point is to break it. */
// biome-ignore lint/suspicious/noExplicitAny: test mutations of untyped JSON
type Json = any;
type Mutation = (d: Json) => void;
interface RunOptions {
  probeTrials?: number;
  skipProbe?: boolean;
}

const FAST: RunOptions = { skipProbe: true };
/** Small probe: the specification's 200 trials per combination are too slow for a unit test. */
const PROBE: RunOptions = { probeTrials: 24 };

const scope = (tier: string, options: number, ...modes: Mode[]): ValidateScope => ({ tiers: [tier], options: [options], modes });
const T2_P = scope("T2", 4, "P");
const T2_S = scope("T2", 4, "S");
const T2_C = scope("T2", 4, "C");
const FACTS = (referenceDictionary().facts ?? []).length;

function mutated(m: Mutation): Json {
  const d = referenceDictionary() as Json;
  m(d);
  return d;
}

const baselines = new Map<string, ValidationReport>();
/** The pristine reference dictionary validated for the same scope and options (cached). */
function pristine(sc: ValidateScope, opts: RunOptions): ValidationReport {
  const key = JSON.stringify([sc, opts]);
  let r = baselines.get(key);
  if (!r) {
    r = validate(referenceDictionary(), sc, opts);
    baselines.set(key, r);
  }
  return r;
}

/** Whether a dictionary path ("pictograms.dog.concepts[1]", "facts[3][2]", "$") exists in the dictionary. */
function resolves(dict: Json, path: string): boolean {
  if (path === "$") return true;
  let at: Json = dict;
  for (const m of path.matchAll(/([^.[\]]+)|\[(\d+)\]/g)) {
    const key = m[1] ?? Number(m[2]);
    if (at === null || typeof at !== "object" || !(key in at)) return false;
    at = at[key];
  }
  return true;
}

/** The path of a missing section points at the place where it must be added: its parent exists, the key does not. */
function parentResolves(dict: Json, path: string): boolean {
  const cut = Math.max(path.lastIndexOf("."), path.lastIndexOf("["));
  return cut < 0 || resolves(dict, path.slice(0, cut));
}

function expectWellFormed(f: Finding, dict: Json): void {
  expect(Object.keys(f).sort()).toEqual(["affects", "code", "fix", "measured", "path", "required", "severity"]);
  expect(f.code).toMatch(/^(STRUCT|REF|LOGIC|COMPL|PERC|REL|DIV|PROBE)_[A-Z_]+$/);
  expect(["blocking", "limiting", "note"]).toContain(f.severity);
  expect(typeof f.path).toBe("string");
  expect(f.path.length).toBeGreaterThan(0);
  if (f.code === "STRUCT_SECTION_MISSING") expect(parentResolves(dict, f.path)).toBe(true);
  else expect(resolves(dict, f.path)).toBe(true);
  expect(typeof f.fix).toBe("string");
  expect(f.fix.trim().length).toBeGreaterThan(10);
  for (const axis of ["tiers", "options", "modes"] as const) {
    expect(Array.isArray(f.affects[axis])).toBe(true);
    expect(f.affects[axis].length).toBeGreaterThan(0);
  }
  expect(f.measured).toBeDefined();
  expect(f.required).toBeDefined();
}

const codes = (r: ValidationReport): string[] => [...new Set(r.findings.map((f) => f.code))].sort();

/** A named member of a measured/required value that is an object (undefined otherwise). */
const field = (v: unknown, key: string): unknown => (typeof v === "object" && v !== null ? Reflect.get(v, key) : undefined);
/** A number, or NaN: so that a comparison with a non-number fails. */
const num = (v: unknown): number => (typeof v === "number" ? v : Number.NaN);
const hitsOf = (r: ValidationReport, code: string): Finding[] => r.findings.filter((f) => f.code === code);
const touches = (f: Finding, c: Combination): boolean => f.affects.tiers.includes(c.tier) && f.affects.options.includes(c.options) && f.affects.modes.includes(c.mode);

/** Status the specification derives from the severities of the findings that touch a combination. */
function expectedStatus(r: ValidationReport, c: Combination): "Ready" | "Limited" | "Blocked" {
  const sev = c.findings.map((i) => (r.findings[i] as Finding).severity);
  return sev.includes("blocking") ? "Blocked" : sev.includes("limiting") ? "Limited" : "Ready";
}

function expectConsistentStatuses(r: ValidationReport): void {
  const tally = { ready: 0, limited: 0, blocked: 0 };
  for (const c of r.combinations) {
    expect(c.status).toBe(expectedStatus(r, c));
    for (const i of c.findings) expect(touches(r.findings[i] as Finding, c)).toBe(true);
    tally[c.status === "Ready" ? "ready" : c.status === "Limited" ? "limited" : "blocked"]++;
  }
  expect(r.summary).toEqual(tally);
}

// ---- mutations that rebuild the concept tree ---------------------------------------------------------------------------

/** Keeps the given pictograms only; facts and relations go with the removed ones. */
function keepPictograms(d: Json, ids: string[]): void {
  for (const k of Object.keys(d.pictograms)) if (!ids.includes(k)) delete d.pictograms[k];
  d.facts = [];
}

/** A flat tree: `thing` with groups of the given sizes, no relations and facts; the pictograms beyond the groups are dropped. */
function flatGroups(d: Json, sizes: number[]): void {
  const ids = Object.keys(d.pictograms);
  const names = sizes.map((_, i) => `group${i}`);
  d.concepts = { thing: { level: "super", parents: [] } };
  for (const n of names) d.concepts[n] = { level: "basic", parents: ["thing"], disjoint: names.filter((o) => o !== n) };
  let at = 0;
  sizes.forEach((size, g) => {
    for (let j = 0; j < size; j++) d.pictograms[ids[at++] as string].concepts = [names[g]];
  });
  for (const id of ids.slice(at)) delete d.pictograms[id];
  d.relations = {};
  d.facts = [];
  for (const table of Object.values<Json>(d.labels)) for (const n of ["thing", ...names]) table[n] = n;
}

/** A two-level tree: `thing` > supers > basics; `spec[s]` lists the member counts of the basics of super `s`. */
function twoLevels(d: Json, spec: number[][]): void {
  const ids = Object.keys(d.pictograms);
  const supers = spec.map((_, i) => `super${i}`);
  const all = ["thing", ...supers];
  d.concepts = { thing: { level: "super", parents: [] } };
  for (const s of supers) d.concepts[s] = { level: "super", parents: ["thing"], disjoint: supers.filter((o) => o !== s) };
  let at = 0;
  spec.forEach((sizes, s) => {
    const basics = sizes.map((_, b) => `basic${s}_${b}`);
    basics.forEach((b, i) => {
      d.concepts[b] = { level: "basic", parents: [supers[s]], disjoint: basics.filter((o) => o !== b) };
      all.push(b);
      for (let j = 0; j < sizes[i]!; j++) d.pictograms[ids[at++] as string].concepts = [b];
    });
  });
  for (const id of ids.slice(at)) delete d.pictograms[id];
  d.relations = {};
  d.facts = [];
  for (const table of Object.values<Json>(d.labels)) for (const n of all) table[n] = n;
}

function basicOf(d: Json, concept: string): string {
  for (let c: string | undefined = concept; c; c = d.concepts[c].parents[0]) if (d.concepts[c].level === "basic") return c;
  return "none";
}

// ---- cases: one broken dictionary per finding code -----------------------------------------------------------------------

interface Case {
  code: string;
  title: string;
  severity: Severity;
  sc: ValidateScope;
  mutate: Mutation;
  opts?: RunOptions;
  /** The path of (one of) the findings with this code. */
  path: string | RegExp;
  /** The pristine dictionary already has this finding for the scope (the test then checks that the measure got worse). */
  inPristine?: boolean;
  /** Text the fix has to name (an id or a path) to be concrete. */
  fixNames?: string;
  extra?: (f: Finding, report: ValidationReport) => void;
}

const two = (d: Json): void => {
  d.shapes = { circle: d.shapes.circle, square: d.shapes.square };
};
const first12 = ["dog", "cat", "cow", "pig", "lion", "bear", "owl", "apple", "pear", "car", "bus", "chair"];

/** Checks 1 to 3: each failure stops validation. */
const STOPPING: Case[] = [
  { code: "STRUCT_TYPE", title: "meta.id is a number", severity: "blocking", sc: T2_P, mutate: (d) => (d.meta.id = 5), path: "meta.id", fixNames: "meta.id", extra: (f) => expect(f.measured).toBe("number") },
  { code: "STRUCT_RANGE", title: "familiarity of 2 is outside 0 to 1", severity: "blocking", sc: T2_P, mutate: (d) => (d.pictograms.dog.familiarity = 2), path: "pictograms.dog.familiarity", fixNames: "pictograms.dog.familiarity", extra: (f) => expect(f.measured).toBe(2) },
  { code: "STRUCT_SECTION_MISSING", title: "the labels section is absent", severity: "blocking", sc: T2_P, mutate: (d) => delete d.labels, path: "labels", fixNames: "labels" },
  { code: "REF_UNKNOWN_ID", title: "a pictogram names a concept that does not exist", severity: "blocking", sc: T2_P, mutate: (d) => (d.pictograms.dog.concepts = ["pet", "nope"]), path: "pictograms.dog.concepts[1]", fixNames: "nope", extra: (f) => expect(f.measured).toBe("nope") },
  { code: "REF_ID_CLASH", title: "a shape reuses the id of a pictogram", severity: "blocking", sc: T2_P, mutate: (d) => (d.shapes.dog = d.shapes.circle), path: "shapes.dog", fixNames: "dog" },
  { code: "REF_ASSET_UNRESOLVED", title: "an asset reference does not resolve", severity: "blocking", sc: T2_P, mutate: (d) => (d.pictograms.dog.asset = "has space.svg"), path: "pictograms.dog.asset", fixNames: "has space.svg" },
  { code: "REF_ASSET_UNRESOLVED", title: "a shape outline is not a known outline", severity: "blocking", sc: T2_S, mutate: (d) => (d.shapes.square.outline = "builtin:nonsense"), path: "shapes.square.outline", fixNames: "square" },
  { code: "REF_LABEL_MISSING", title: "a pictogram has no German label", severity: "blocking", sc: T2_P, mutate: (d) => delete d.labels.de.dog, path: "labels.de", fixNames: "dog" },
  { code: "REF_FACT_DOMAIN", title: "a fact states an object outside the relation's object concept", severity: "blocking", sc: T2_P, mutate: (d) => d.facts.push(["dog", "lives_in", "flying", true]), path: `facts[${FACTS}][2]`, fixNames: "habitat" },
  { code: "LOGIC_CONCEPT_CYCLE", title: "thing and animal are each other's parent", severity: "blocking", sc: T2_P, mutate: (d) => (d.concepts.thing.parents = ["animal"]), path: /^concepts\.(thing|animal)\.parents$/ },
  { code: "LOGIC_DISJOINT_SELF", title: "a concept is declared disjoint with its own ancestor", severity: "blocking", sc: T2_P, mutate: (d) => d.concepts.pet.disjoint.push("mammal"), path: "concepts.pet.disjoint", fixNames: "mammal" },
  { code: "LOGIC_DISJOINT_MEMBER", title: "a pictogram belongs to two disjoint concepts", severity: "blocking", sc: T2_P, mutate: (d) => (d.pictograms.dog.concepts = ["pet", "wild_animal"]), path: "pictograms.dog.concepts", fixNames: "dog" },
  { code: "LOGIC_FACT_CONFLICT", title: "a fact is both true and false", severity: "blocking", sc: T2_P, mutate: (d) => d.facts.push(["dog", "lives_in", "land", false]), path: `facts[${FACTS}]` },
];

/** Checks 4 to 7: problems are collected, validation goes on. */
const COLLECTING: Case[] = [
  // completeness
  { code: "COMPL_CONCEPT_UNKNOWN", title: "21 mammals no longer say whether they are pets, farm or wild animals", severity: "limiting", sc: T2_P, mutate: (d) => { for (const p of Object.values<Json>(d.pictograms)) if (["pet", "farm_animal", "wild_animal"].includes(p.concepts[0])) p.concepts = ["mammal"]; }, path: "concepts.mammal", fixNames: "mammal", extra: (f) => { expect(num(f.measured)).toBeLessThan(0.95); expect(f.required).toBe(0.95); } },
  { code: "COMPL_RELATION_UNKNOWN", title: "an open-world relation lacks a third of its explicit facts", severity: "limiting", sc: scope("T4", 5, "P"), mutate: (d) => (d.facts = d.facts.filter((f: Json) => !(f[1] === "eaten" && f[3] === false && f[0].length % 2 === 0))), path: "relations.eaten", fixNames: "eaten", extra: (f) => expect(num(f.measured)).toBeLessThan(0.95) },
  // perception
  { code: "PERC_COLOUR_TOO_CLOSE", title: "orange and red are almost the same colour", severity: "note", sc: T2_C, mutate: (d) => (d.colours.orange.hex = "#D93527"), path: "colours", fixNames: "red/orange", extra: (f) => expect(field(f.measured, "pairs")).toBe(1) },
  { code: "PERC_COLOUR_CVD", title: "red and green only differ for people with normal colour vision", severity: "note", sc: T2_C, mutate: (d) => (d.colours.green.hex = "#8A7B00"), path: "colours", fixNames: "green", extra: (f) => expect(field(f.measured, "pairs")).toBe(1) },
  { code: "PERC_SYMMETRY_MISMATCH", title: "a square declared with a rotation order of 2", severity: "blocking", sc: T2_S, mutate: (d) => (d.shapes.square.rotation_order = 2), path: "shapes.square", fixNames: "shapes.square" },
  { code: "PERC_SIDES_MISMATCH", title: "a square declared with five sides", severity: "blocking", sc: T2_S, mutate: (d) => (d.shapes.square.sides = 5), path: "shapes.square.sides", extra: (f) => { expect(f.measured).toBe(5); expect(f.required).toBe(4); } },
  { code: "PERC_GLYPHS_INDISTINGUISHABLE", title: "two shapes share one outline", severity: "limiting", sc: T2_S, mutate: (d) => (d.shapes.diamond.outline = "builtin:square"), path: "shapes.diamond", fixNames: "diamond" },
  { code: "PERC_GLYPHS_INDISTINGUISHABLE", title: "two pictograms share one asset", severity: "limiting", sc: T2_P, mutate: (d) => (d.pictograms.dog.asset = "cat.svg"), path: "pictograms.cat.asset", fixNames: "cat" },
  // relationships
  { code: "REL_MODE_NEEDS_ELEMENTS", title: "a tier allows one element per option but the mode needs a frame as well", severity: "blocking", sc: scope("T2", 4, "PS"), mutate: (d) => (d.policy = { tiers: { T2: { elements: [1, 1] } } }), path: "policy.tiers.T2.elements", extra: (f) => { expect(f.measured).toBe(1); expect(f.required).toBe(2); } },
  { code: "REL_IDENTITY_TOO_FEW", title: "a single shape cannot make an identity puzzle", severity: "blocking", sc: scope("T1", 4, "S"), mutate: (d) => (d.shapes = { circle: d.shapes.circle }), path: "shapes", extra: (f) => { expect(f.measured).toBe(1); expect(f.required).toBe(2); } },
  { code: "REL_ATTRIBUTE_VARIETY", title: "two shapes cannot make six options that differ in one attribute", severity: "limiting", sc: scope("T8", 6, "S"), mutate: two, path: "shapes", extra: (f) => { expect(f.measured).toBe(2); expect(f.required).toBe(6); } },
  { code: "REL_COUNT_NO_REPEATABLE", title: "no pictogram stays legible when repeated", severity: "limiting", sc: T2_P, mutate: (d) => { for (const p of Object.values<Json>(d.pictograms)) p.repeatable = false; }, path: "pictograms", extra: (f) => expect(field(f.measured, "repeatable")).toBe(0) },
  { code: "REL_CONCEPT_TOO_SMALL", title: "every concept has two members but four options need three", severity: "limiting", sc: T2_P, mutate: (d) => flatGroups(d, Array(60).fill(2)), path: /^concepts\.group\d+$/, extra: (f) => { expect(f.measured).toBe(2); expect(f.required).toEqual({ 4: 3 }); } },
  { code: "REL_NO_OUTSIDER", title: "the only concept holds everything, so no item is known to be outside it", severity: "limiting", sc: T2_P, mutate: (d) => twoLevels(d, [[100]]), path: "concepts.super0", extra: (f) => { expect(f.measured).toBe(0); expect(f.required).toBe(1); } },
  { code: "REL_FINER_NO_PARENT", title: "no parent has two child concepts", severity: "limiting", sc: scope("T3", 4, "P"), mutate: (d) => twoLevels(d, [[100]]), path: "concepts.super0" },
  { code: "REL_RELATION_TOO_FEW", title: "no facts at all", severity: "limiting", sc: scope("T4", 5, "P"), mutate: (d) => (d.facts = []), path: "facts", extra: (f) => { expect(f.measured).toEqual({ true: 0, false: 0 }); expect(f.required).toEqual({ true: 4, false: 1 }); } },
  { code: "REL_NUMBER_NO_OUTCOMES", title: "only two shapes with an even side count", severity: "limiting", sc: scope("T5", 5, "S"), mutate: two, path: "shapes" },
  { code: "REL_MATCH_NO_PAIR", title: "no pictogram has a natural colour", severity: "limiting", sc: scope("T6", 4, "PC"), mutate: (d) => { for (const p of Object.values<Json>(d.pictograms)) p.natural_colours = []; }, path: "pictograms", extra: (f) => { expect(f.measured).toBe(0); expect(f.required).toBe(4); } },
  { code: "REL_SYMMETRY_ONE_SIDED", title: "every pictogram has a mirror axis", severity: "limiting", sc: scope("T6", 6, "P"), mutate: (d) => { for (const p of Object.values<Json>(d.pictograms)) if (p.mirror_axes === 0) p.mirror_axes = 1; }, path: /^(shapes|pictograms)$/ },
  { code: "REL_TURN_NO_ASYMMETRIC", title: "all one-sided shapes removed", severity: "limiting", sc: scope("T6", 4, "S"), mutate: (d) => { for (const k of ["lshape", "skew", "zshape"]) delete d.shapes[k]; }, path: /^(shapes|pictograms)$/, inPristine: true, extra: (f) => expect(f.measured).toBe(0) },
  { code: "REL_CONDITIONAL_FACETS", title: "two shapes leave no second independent facet for eight-of-six conditional rules", severity: "limiting", sc: scope("T8", 6, "S"), mutate: two, path: "colours" },
  // diversity
  { code: "DIV_BALANCE", title: "one concept of 100 items against four of 4", severity: "limiting", sc: T2_P, mutate: (d) => twoLevels(d, [[100], [4, 4, 4, 4]]), path: "concepts", extra: (f) => expect(num(field(f.measured, "effective"))).toBeLessThan(3) },
  { code: "DIV_CAPACITY", title: "two shapes give two puzzles", severity: "limiting", sc: T2_S, mutate: two, path: "$", extra: (f) => { expect(num(f.measured)).toBeLessThan(200); expect(f.required).toBe(200); } },
  { code: "DIV_CONCEPT_SIZE", title: "concepts of four members where six are recommended", severity: "note", sc: T2_P, mutate: (d) => twoLevels(d, [[4, 4], [4, 4]]), path: "concepts", extra: (f) => { expect(f.measured).toBe(4); expect(f.required).toBe(6); } },
  { code: "DIV_CONCEPT_SPREAD", title: "only two concepts are large enough", severity: "limiting", sc: T2_P, mutate: (d) => twoLevels(d, [[10, 10], [2, 2]]), path: "concepts", extra: (f) => { expect(f.measured).toBe(2); expect(f.required).toBe(4); } },
  { code: "DIV_IDENTITY_GLYPHS", title: "twelve pictograms give fewer than 200 ordered pairs", severity: "limiting", sc: T2_P, mutate: (d) => keepPictograms(d, first12), path: "pictograms", extra: (f) => { expect(f.measured).toBe(12); expect(f.required).toBe(15); } },
  { code: "DIV_INDEPENDENCE", title: "every concept has its own natural colour", severity: "limiting", sc: T2_P, mutate: ownColourPerConcept, path: "pictograms", extra: (f) => expect(num(f.measured)).toBeGreaterThan(0.3) },
  { code: "DIV_REUSE", title: "twelve pictograms: one appears in most trial puzzles", severity: "limiting", sc: T2_P, mutate: (d) => keepPictograms(d, first12), opts: PROBE, path: /^pictograms\.[a-z_]+$/, extra: (f) => expect(num(f.measured)).toBeGreaterThan(0.25) },
];

/** Check 8, the probe. */
const PROBING: Case[] = [
  { code: "PROBE_FAILED", title: "counts are fine but no trial puzzle fits the difficulty band", severity: "blocking", sc: T2_P, mutate: (d) => (d.policy = { tiers: { T2: { band: [500, 600] } } }), opts: PROBE, path: "$", extra: (f) => expect(field(f.measured, "succeeded")).toBe(0) },
  { code: "PROBE_NOT_DISTINCT", title: "three pictograms: the trial puzzles repeat", severity: "blocking", sc: T2_P, mutate: (d) => keepPictograms(d, ["dog", "cat", "cow"]), opts: PROBE, path: "$", extra: (f) => { expect(num(field(f.measured, "distinct"))).toBeLessThan(num(field(f.required, "distinct"))); expect(num(field(f.measured, "of"))).toBeLessThanOrEqual(24); } },
  { code: "PROBE_SKIPPED", title: "the probe is not run", severity: "limiting", sc: T2_P, mutate: () => {}, opts: FAST, path: "$", inPristine: true, extra: (f) => { expect(f.measured).toBe("not run"); expect(f.fix).toContain("skipProbe"); } },
];

function runCase(c: Case): void {
  const opts = c.opts ?? FAST;
  const dict = mutated(c.mutate);
  const report = validate(dict, c.sc, opts);
  const hits = hitsOf(report, c.code);
  expect(hits.length).toBeGreaterThan(0);
  const named = hits.filter((f) => (typeof c.path === "string" ? f.path === c.path : c.path.test(f.path)));
  expect(named.length).toBeGreaterThan(0);
  for (const f of hits) {
    expect(f.severity).toBe(c.severity);
    expectWellFormed(f, dict);
    // the affected combinations are inside the requested scope, and each one is told about the finding
    for (const t of f.affects.tiers) expect(c.sc.tiers).toContain(t);
    for (const o of f.affects.options) expect(c.sc.options).toContain(o);
    for (const m of f.affects.modes) expect(c.sc.modes).toContain(m);
  }
  // the whole report is well formed, whatever else the mutation broke
  for (const f of report.findings) expectWellFormed(f, dict);
  const f = named[0] as Finding;
  const fixNames = c.fixNames;
  if (fixNames) expect(hits.some((h) => h.fix.includes(fixNames))).toBe(true);
  // every combination the finding touches carries it, and its status is at least as bad as the severity
  const idx = report.findings.indexOf(f);
  const touched = report.combinations.filter((x) => x.findings.includes(idx));
  expect(touched.length).toBeGreaterThan(0);
  for (const x of touched) {
    expect(touches(f, x)).toBe(true);
    if (c.severity === "blocking") expect(x.status).toBe("Blocked");
    else if (c.severity === "limiting") expect(x.status).not.toBe("Ready");
  }
  expectConsistentStatuses(report);
  c.extra?.(f, report);
  // the pristine dictionary does not have the finding for this scope, or has it with a smaller shortfall
  const base = hitsOf(pristine(c.sc, opts), c.code);
  if (c.inPristine) expect(base.length).toBeGreaterThan(0);
  else expect(base).toEqual([]);
  if (c.inPristine && c.code !== "PROBE_SKIPPED") expect(JSON.stringify(base[0]?.measured)).not.toBe(JSON.stringify(f.measured));
}

describe("checks 1 to 3 stop validation", () => {
  for (const c of STOPPING) {
    test(`${c.code}: ${c.title}`, () => {
      runCase(c);
      const dict = mutated(c.mutate);
      const report = validate(dict, c.sc, c.opts ?? FAST);
      // validation stopped at the failing check: nothing is valid, everything is blocked, later checks did not run
      expect(report.valid).toBe(false);
      expect(report.findings.every((f) => f.severity === "blocking")).toBe(true);
      expect(report.summary).toEqual({ ready: 0, limited: 0, blocked: report.combinations.length });
      expect(report.combinations.every((x) => x.status === "Blocked" && x.findings.length === report.findings.length && x.families.length === 0 && x.capacity === 0)).toBe(true);
      const failed = report.checks.findIndex((x) => !x.passed);
      expect(failed).toBe(c.code.startsWith("STRUCT") ? 0 : c.code.startsWith("REF") ? 1 : 2);
      report.checks.forEach((x, i) => {
        expect(x.ran).toBe(i <= failed);
        if (i < failed) expect(x.passed).toBe(true);
      });
      expect(report.checks.map((x) => x.name)).toEqual(["structure", "references", "logic", "completeness", "perception", "relationships", "diversity", "probe"]);
      // generation is refused: compile gives DICTIONARY_INVALID with the first finding in the message
      const refusal = compile(dict, { scope: c.sc, ...(c.opts ?? FAST) });
      expect(refusal.ok).toBe(false);
      if (refusal.ok) return;
      expect(refusal.error).toBe("DICTIONARY_INVALID");
      expect(refusal.report.valid).toBe(false);
      const first = refusal.report.findings[0] as Finding;
      expect(refusal.message).toContain(first.code);
      expect(refusal.message).toContain(first.path);
    });
  }

  test("a document that is not an object is a STRUCT_TYPE at the root", () => {
    for (const junk of [null, 5, "text", [1, 2]]) {
      const r = validate(junk, T2_P, FAST);
      expect(r.valid).toBe(false);
      expect(r.findings.map((f) => [f.code, f.path])).toEqual([["STRUCT_TYPE", "$"]]);
      expectWellFormed(r.findings[0] as Finding, junk);
      const refusal = compile(junk, { scope: T2_P });
      expect(refusal.ok).toBe(false);
      if (!refusal.ok) expect(refusal.error).toBe("DICTIONARY_INVALID");
    }
  });

  test("a custom assetExists decides REF_ASSET_UNRESOLVED", () => {
    const d = referenceDictionary();
    const r = validate(d, T2_P, { ...FAST });
    expect(r.valid).toBe(true);
    const missing = validate(d, T2_P, { ...FAST, assetExists: (a: string) => a !== "dog.svg" });
    expect(missing.valid).toBe(false);
    expect(missing.findings.map((f) => [f.code, f.path])).toEqual([["REF_ASSET_UNRESOLVED", "pictograms.dog.asset"]]);
  });

  test("structure errors hide reference errors: only the first failing check reports", () => {
    const d = mutated((x) => {
      x.meta.id = 5;
      x.pictograms.dog.concepts = ["nope"];
      x.concepts.thing.parents = ["animal"];
    });
    expect(codes(validate(d, T2_P, FAST))).toEqual(["STRUCT_TYPE"]);
  });

  test("reference errors hide logic errors", () => {
    const d = mutated((x) => {
      x.pictograms.dog.concepts = ["pet", "nope"];
      x.concepts.thing.parents = ["animal"];
    });
    const r = validate(d, T2_P, FAST);
    expect(codes(r)).toEqual(["REF_UNKNOWN_ID"]);
    expect(r.checks.map((x) => x.ran)).toEqual([true, true, false, false, false, false, false, false]);
  });

  test("logic errors hide the collecting checks", () => {
    const d = mutated((x) => {
      x.concepts.pet.disjoint.push("mammal");
      x.shapes.square.sides = 5;
      x.pictograms.cat.asset = "dog.svg";
    });
    const r = validate(d, scope("T2", 4, "P", "S"), FAST);
    expect(codes(r).every((c) => c.startsWith("LOGIC"))).toBe(true);
    expect(r.checks.map((x) => x.ran)).toEqual([true, true, true, false, false, false, false, false]);
  });

  test("a structure failure reports every structure problem, not only the first", () => {
    const d = mutated((x) => {
      x.meta.id = 5;
      x.pictograms.dog.familiarity = 2;
      delete x.labels;
    });
    const r = validate(d, T2_P, FAST);
    expect(codes(r)).toEqual(["STRUCT_RANGE", "STRUCT_SECTION_MISSING", "STRUCT_TYPE"]);
    expect(r.findings.map((f) => f.path).sort()).toEqual(["labels", "meta.id", "pictograms.dog.familiarity"]);
  });
});

describe("checks 4 to 7 collect every problem", () => {
  for (const c of COLLECTING) {
    test(`${c.code}: ${c.title}`, () => {
      runCase(c);
      const r = validate(mutated(c.mutate), c.sc, c.opts ?? FAST);
      // the dictionary is valid: checks 1 to 7 ran, the finding costs the combination its status instead of stopping validation
      expect(r.valid).toBe(true);
      expect(r.checks.slice(0, 7).every((x) => x.ran && x.passed)).toBe(true);
      expect(r.checks[7]?.ran).toBe(true);
    });
  }

  test("several problems in different checks appear in one report, each only for the modes it touches", () => {
    const d = mutated((x) => {
      x.shapes.square.sides = 5; // perception: modes with shapes
      x.colours.orange.hex = "#D93527"; // perception: modes with colours
      x.pictograms.cat.asset = "dog.svg"; // perception: modes with pictograms
      for (const p of Object.values<Json>(x.pictograms)) p.repeatable = false; // relationships
    });
    const r = validate(d, { tiers: ["T2"], options: [4], modes: ["P", "C", "S"] }, FAST);
    expect(r.valid).toBe(true);
    for (const code of ["PERC_SIDES_MISMATCH", "PERC_COLOUR_TOO_CLOSE", "PERC_GLYPHS_INDISTINGUISHABLE", "REL_COUNT_NO_REPEATABLE"]) expect(codes(r)).toContain(code);
    expect(hitsOf(r, "PERC_SIDES_MISMATCH")[0]?.affects.modes).toEqual(["S"]);
    expect(hitsOf(r, "PERC_COLOUR_TOO_CLOSE")[0]?.affects.modes).toEqual(["C"]);
    expect(hitsOf(r, "PERC_GLYPHS_INDISTINGUISHABLE")[0]?.affects.modes).toEqual(["P"]);
    for (const f of r.findings) expectWellFormed(f, d);
    expectConsistentStatuses(r);
  });

  test("a palette without a usable set of colours escalates the colour findings: note, limiting, blocking", () => {
    const sev = (m: Mutation): Severity => {
      const f = hitsOf(validate(mutated(m), T2_C, FAST), "PERC_COLOUR_TOO_CLOSE")[0] as Finding;
      expect(f).toBeDefined();
      return f.severity;
    };
    const grey = (keep: string[]): Mutation => (d) => {
      for (const [id, c] of Object.entries<Json>(d.colours)) if (!keep.includes(id)) c.hex = "#808080";
    };
    expect(sev(grey(["red", "blue", "yellow", "green", "black", "white", "pink", "brown"]))).toBe("note");
    expect(sev(grey(["red", "yellow"]))).toBe("limiting");
    expect(sev(grey([]))).toBe("blocking");
    const all = validate(mutated(grey([])), T2_C, FAST);
    expect(all.combinations[0]?.status).toBe("Blocked");
  });
});

describe("the probe", () => {
  for (const c of PROBING) {
    test(`${c.code}: ${c.title}`, () => {
      runCase(c);
      const r = validate(mutated(c.mutate), c.sc, c.opts ?? FAST);
      if (c.code === "PROBE_SKIPPED") {
        expect(r.checks[7]).toEqual({ name: "probe", ran: true, passed: false });
        for (const x of r.combinations) expect(x.probe).toBeUndefined();
      } else {
        expect(r.checks[7]?.ran).toBe(true);
        const x = r.combinations[0] as Combination;
        expect(x.status).toBe("Blocked");
        expect(x.probe).toBeDefined();
        if (c.code === "PROBE_NOT_DISTINCT") {
          expect((x.probe as NonNullable<Combination["probe"]>).succeeded).toBeGreaterThanOrEqual(23);
          expect((x.probe as NonNullable<Combination["probe"]>).distinct).toBeLessThan(22);
        }
      }
    });
  }

  test("probeTrials sets the probe size and the thresholds scale with it", () => {
    const r = validate(referenceDictionary(), T2_P, { probeTrials: 10 });
    const probe = r.combinations[0]?.probe;
    expect(probe?.trials).toBe(10);
    expect(probe?.succeeded).toBeGreaterThanOrEqual(10 * 0.95);
    expect(probe?.distinct).toBeGreaterThanOrEqual(10 * 0.9);
  });

  test("skipProbe never gives better than Limited, because the probe has the last word", () => {
    const r = validate(referenceDictionary(), scope("T2", 4, "P", "PC"), FAST);
    expect(r.summary.ready).toBe(0);
    expect(r.combinations.every((x) => x.status === "Limited")).toBe(true);
    expect(hitsOf(r, "PROBE_SKIPPED")).toHaveLength(1);
  });
});

describe("report", () => {
  test("a finding has exactly the specified shape", () => {
    const r = validate(mutated((d) => flatGroups(d, Array(60).fill(2))), { tiers: ["T2"], options: [4, 5], modes: ["P", "PC"] }, FAST);
    const f = hitsOf(r, "REL_CONCEPT_TOO_SMALL")[0] as Finding;
    expect(f).toBeDefined();
    expect(Object.keys(f).sort()).toEqual(["affects", "code", "fix", "measured", "path", "required", "severity"]);
    expect(Object.keys(f.affects).sort()).toEqual(["modes", "options", "tiers"]);
    expect(f.affects).toEqual({ tiers: ["T2"], options: [4, 5], modes: ["P", "PC"] });
    expect(typeof f.measured).toBe("number");
    expect(typeof f.required).toBe("object");
    expect(f.fix).toMatch(/Add \d pictograms? to group\d+/);
  });

  test("findings come in order of severity: blocking, limiting, note", () => {
    const d = mutated((x) => {
      x.shapes.square.sides = 5; // blocking
      x.shapes.diamond.outline = "builtin:hexagon"; // limiting (and a mismatch)
      x.colours.orange.hex = "#D93527"; // note
    });
    const r = validate(d, scope("T2", 4, "C", "S"), FAST);
    const rank = { blocking: 0, limiting: 1, note: 2 };
    const sev = r.findings.map((f) => rank[f.severity]);
    expect(sev).toEqual([...sev].sort((a, b) => a - b));
    expect(new Set(r.findings.map((f) => f.severity))).toEqual(new Set(["blocking", "limiting", "note"]));
  });

  test("status follows severity: blocking gives Blocked, limiting gives Limited, no finding gives Ready", () => {
    const d = mutated((x) => {
      x.shapes.square.sides = 5; // blocking for every mode with shapes
      x.pictograms.cat.asset = "dog.svg"; // limiting for every mode with pictograms
      x.policy = { thresholds: { identity_glyphs: 12 } }; // the palette of 12 then suffices: colour-only stays clean
    });
    const r = validate(d, scope("T2", 4, "C", "P", "S", "PS"), PROBE);
    const by = Object.fromEntries(r.combinations.map((x) => [x.mode, x]));
    expect(by.C?.status).toBe("Ready");
    expect(by.C?.findings).toEqual([]);
    expect(by.P?.status).toBe("Limited");
    expect(by.P?.findings.map((i) => (r.findings[i] as Finding).severity)).toEqual(["limiting"]);
    expect(by.S?.status).toBe("Blocked");
    expect(by.PS?.status).toBe("Blocked"); // both findings touch it: blocking wins
    expect(by.PS?.findings.map((i) => (r.findings[i] as Finding).severity).sort()).toEqual(["blocking", "limiting"]);
    expect(r.summary).toEqual({ ready: 1, limited: 1, blocked: 2 });
    expectConsistentStatuses(r);
  });

  test("a note does not change a status", () => {
    const d = mutated((x) => (x.colours.orange.hex = "#D93527"));
    const r = validate(d, { tiers: ["T2"], options: [4], modes: ["P", "C"] }, PROBE);
    const note = hitsOf(r, "PERC_COLOUR_TOO_CLOSE")[0] as Finding;
    expect(note.severity).toBe("note");
    const colour = r.combinations.find((x) => x.mode === "C") as Combination;
    expect(colour.findings.map((i) => r.findings[i])).toContain(note);
    expect(expectedStatus(r, colour)).toBe(colour.status);
    // C is Limited by DIV_IDENTITY_GLYPHS of the reference palette, never by the note alone
    const without = colour.findings.map((i) => r.findings[i] as Finding).filter((f) => f.severity !== "note");
    expect(colour.status).toBe(without.some((f) => f.severity === "limiting") ? "Limited" : "Ready");
  });

  test("the pristine reference dictionary has no blocking finding for its Ready combinations", () => {
    for (const sc of [scope("T2", 4, "P"), scope("T2", 4, "PC"), scope("T4", 5, "P"), scope("T6", 6, "P")]) {
      const r = validate(referenceDictionary(), sc, PROBE);
      expect(r.valid).toBe(true);
      expect(r.checks.every((x) => x.ran)).toBe(true);
      const ready = r.combinations.filter((x) => x.status === "Ready");
      expect(ready.length).toBe(r.combinations.length);
      for (const x of ready) {
        expect(x.findings.map((i) => (r.findings[i] as Finding).severity)).not.toContain("blocking");
        expect(x.findings.map((i) => (r.findings[i] as Finding).severity)).not.toContain("limiting");
        expect(x.families.length).toBeGreaterThan(0);
        expect(x.capacity).toBeGreaterThanOrEqual(200);
        expect(x.probe?.trials).toBe(24);
        expect(x.probe?.succeeded).toBeGreaterThanOrEqual(23);
      }
      expect(r.findings.filter((f) => f.severity === "blocking")).toEqual([]);
    }
  });

  test("the pristine reference dictionary is Limited, not Blocked, where a rule family falls short", () => {
    const r = validate(referenceDictionary(), scope("T5", 5, "P", "PC"), PROBE);
    const by = Object.fromEntries(r.combinations.map((x) => [x.mode, x.status]));
    expect(by).toEqual({ P: "Ready", PC: "Limited" });
    expect(codes(r)).toEqual(["REL_MATCH_NO_PAIR"]);
    expect(hitsOf(r, "REL_MATCH_NO_PAIR")[0]?.severity).toBe("limiting");
  });

  test("compile accepts a dictionary whose combinations are Blocked and generation refuses them", () => {
    const d = mutated((x) => (x.shapes.square.sides = 5));
    const c = compile(d, { scope: scope("T2", 4, "S", "P"), skipProbe: true });
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    expect(c.report.valid).toBe(true);
    const blocked = generate(c, { tier: "T2", seed: 1, options: 4, mode: "S" });
    expect(isEngineError(blocked) && blocked.error).toBe("COMBINATION_BLOCKED");
    // Limited combinations need the host's opt-in
    const limited = generate(c, { tier: "T2", seed: 1, options: 4, mode: "P" });
    expect(isEngineError(limited) && limited.error).toBe("COMBINATION_LIMITED");
    const optedIn = generate(c, { tier: "T2", seed: 1, options: 4, mode: "P", accept_limited: true });
    expect(isEngineError(optedIn)).toBe(false);
  });

  test("findings never reach outside the requested tiers, options and modes", () => {
    const r = validate(mutated((x) => (x.shapes.square.sides = 5)), { tiers: ["T2", "T6"], options: [4, 8], modes: ["S", "CS"] }, FAST);
    expect(r.combinations).toHaveLength(2 * 2 * 2);
    for (const f of r.findings) {
      for (const t of f.affects.tiers) expect(["T2", "T6"]).toContain(t);
      for (const o of f.affects.options) expect([4, 8]).toContain(o);
      expect(f.affects.modes.every((m) => ["S", "CS"].includes(m))).toBe(true);
    }
  });
});

describe("honest findings", () => {
  test("DIV_REUSE names a shape glyph by a path into pictograms, which does not exist", () => {
    // pristine reference, tier T6, four shapes-only options: the triangle appears in almost every trial puzzle
    const d = referenceDictionary();
    const r = validate(d, scope("T6", 4, "S"), PROBE);
    const reuse = hitsOf(r, "DIV_REUSE");
    expect(reuse.length).toBeGreaterThan(0);
    for (const f of reuse) expect(resolves(d, f.path)).toBe(true);
  });

  test("a finding that merges several option counts reports the required value of each (specification example)", () => {
    // spec: affects.options [7, 8] -> required {"7": 6, "8": 7}
    const r = validate(mutated((d) => flatGroups(d, Array(60).fill(2))), { tiers: ["T2"], options: [4, 5], modes: ["P"] }, FAST);
    const f = hitsOf(r, "REL_CONCEPT_TOO_SMALL")[0] as Finding;
    expect(f.affects.options).toEqual([4, 5]);
    expect(f.required).toEqual({ 4: 3, 5: 4 });
  });

  test("a shortfall finding has measured below required", () => {
    const shortfalls: Finding[] = [];
    for (const [sc, m] of [
      [scope("T5", 4, "PC"), () => {}],
      [scope("T8", 6, "S"), two],
    ] as [ValidateScope, Mutation][]) {
      for (const f of validate(mutated(m), sc, FAST).findings) if (typeof f.measured === "number" && typeof f.required === "number" && f.code.startsWith("REL_")) shortfalls.push(f);
    }
    expect(shortfalls.length).toBeGreaterThan(0);
    for (const f of shortfalls) expect(num(f.measured)).toBeLessThan(num(f.required));
  });
});

/** Every pictogram gets the natural colour of its basic concept, and none can be recoloured: a concept then implies a colour. */
function ownColourPerConcept(d: Json): void {
  const cols = Object.keys(d.colours);
  const index = new Map<string, number>();
  for (const p of Object.values<Json>(d.pictograms)) {
    const b = basicOf(d, p.concepts[0]);
    if (!index.has(b)) index.set(b, index.size);
    p.recolourable = false;
    p.natural_colours = [cols[(index.get(b) ?? 0) % cols.length]];
  }
}
