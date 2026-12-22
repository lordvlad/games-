// Soak test of the odd-one-out engine: the specification's acceptance runs at full size.
//
//   bun scripts/oddone-soak.ts [--puzzles 100000] [--planted 10000] [--hidden 600] [--probe 24] [--seed 0] [--full-probe]
//
//  A  one answer      generate puzzles round-robin over every Ready combination (all tiers and option counts) and check each one
//                     with the separately written brute-force checker (test/oddone-engine-bruteforce.ts): 0 disagreements.
//                     Also: exact option count, difficulty inside the tier's band, repeatability (spot checks), answer-position
//                     chi-square per option count (p above 0.01), generate and verify timings (p95).
//  B  planted rivals  inject a second valid answer into accepted puzzles: 100% rejected.
//  C  hidden rivals   a relation fact that would reveal a rival is stated (rejected as a strong rival) and then deleted
//                     (rejected as unknown, never accepted).
//
// Exit code 1 on any failure. A reduced pass: `bun scripts/oddone-soak.ts --puzzles 2000 --planted 1000 --hidden 200`.
import { compile, generate, isEngineError, verify, type Compiled, type Dictionary, type Puzzle, type Scene } from "../src/oddone-engine";
import { Brute } from "../test/oddone-engine-bruteforce";
import { chiSquare, chiSquareP } from "../test/oddone-engine-helpers";
import { referenceDictionary } from "../test/fixtures/oddone-reference-dict";

const args = process.argv.slice(2);
const num = (name: string, def: number): number => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? Number(args[i + 1]) : def;
};
const PUZZLES = num("puzzles", 100000);
const PLANTED = num("planted", 10000);
const HIDDEN = num("hidden", 600);
const SEED0 = num("seed", 0);
const PROBE = args.includes("--full-probe") ? 200 : num("probe", 24);

const failures: string[] = [];
const fail = (msg: string): void => {
  failures.push(msg);
  if (failures.length <= 20) console.error("FAIL", msg);
};
const log = (msg: string): void => console.error(msg);

function p95(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)] as number;
}
const ms = (x: number): string => x.toFixed(2);

// ---- setup ------------------------------------------------------------------------------------------------------------------------

let t0 = performance.now();
const compiled = compile(referenceDictionary(), { probeTrials: PROBE });
if (!compiled.ok) throw new Error(`reference dictionary refused: ${compiled.message}`);
const main: Compiled = compiled;
log(`compiled the reference dictionary in ${((performance.now() - t0) / 1000).toFixed(1)} s (probe ${PROBE} trials per combination)`);
const ready = main.report.combinations.filter((c) => c.status === "Ready");
const tally: Record<string, number> = {};
for (const c of main.report.combinations) tally[c.status] = (tally[c.status] ?? 0) + 1;
log(`combinations: ${JSON.stringify(tally)}`);
if (ready.length === 0) throw new Error("no Ready combination");

const brute = new Brute(main.dict);
const tiers = main.ctx.ix.tierById;

// ---- A: one answer ----------------------------------------------------------------------------------------------------------------

const genTimes: number[] = [];
const verTimes: number[] = [];
const accepted: Puzzle[] = [];
const positions = new Map<number, number[]>();
let generated = 0;
let refused = 0;
let disagreements = 0;
let outOfBand = 0;
let repeatChecks = 0;
const perCombo = new Map<string, { asked: number; ok: number }>();
t0 = performance.now();
for (let i = 0; i < PUZZLES; i++) {
  const combo = ready[i % ready.length]!;
  const seed = SEED0 + i;
  const req = { tier: combo.tier, options: combo.options, mode: combo.mode, seed };
  const a = performance.now();
  const p = generate(main, req);
  genTimes.push(performance.now() - a);
  const tally1 = perCombo.get(`${combo.tier}/${combo.options}/${combo.mode}`) ?? { asked: 0, ok: 0 };
  tally1.asked++;
  perCombo.set(`${combo.tier}/${combo.options}/${combo.mode}`, tally1);
  if (isEngineError(p)) {
    refused++;
    continue;
  }
  generated++;
  tally1.ok++;
  if (p.option_count !== combo.options || p.options.length !== combo.options) fail(`option count ${combo.tier}/${combo.options}/${combo.mode} seed ${seed}`);
  const tier = tiers.get(p.tier)!;
  if (p.difficulty < tier.band[0] || p.difficulty > tier.band[1]) {
    outOfBand++;
    fail(`difficulty ${p.difficulty} outside ${tier.band} for ${p.tier} seed ${seed}`);
  }
  const strong = brute.strong(p.options);
  const found = [...strong.keys()];
  const b = performance.now();
  const v = verify(main, p.options, { tier: p.tier, intended: p.answer_index });
  verTimes.push(performance.now() - b);
  // scenes with a cut shape hold arguments about regions that the checker does not model: it may only find nobody else
  // a conditional puzzle has no strong answer by design: the checker must find nobody
  const agrees = p.rule.family === "conditional" ? found.length === 0 : Brute.hasSplit(p.options) ? found.every((i) => i === p.answer_index) : found.length === 1 && found[0] === p.answer_index;
  if (!agrees || !v.decision.accepted) {
    disagreements++;
    fail(`disagreement ${combo.tier}/${combo.options}/${combo.mode} seed ${seed}: brute ${JSON.stringify([...strong])}, answer ${p.answer_index}, verifier ${JSON.stringify(v.decision)}`);
  }
  const list = positions.get(p.option_count) ?? [];
  list[p.answer_index] = (list[p.answer_index] ?? 0) + 1;
  positions.set(p.option_count, list);
  if (accepted.length < Math.max(PLANTED, HIDDEN) || i % 7 === 0) accepted.push(p);
  if (i % 250 === 0) {
    repeatChecks++;
    const again = generate(main, req);
    if (JSON.stringify(again) !== JSON.stringify(p)) fail(`not repeatable: ${combo.tier}/${combo.options}/${combo.mode} seed ${seed}`);
  }
  if ((i + 1) % 5000 === 0) log(`  A: ${i + 1}/${PUZZLES} (${generated} generated, ${disagreements} disagreements)`);
}
log(`A  one answer: ${generated} puzzles checked (${refused} refused on Ready combinations), ${disagreements} disagreements, ${outOfBand} outside the band, ${repeatChecks} repeat checks, ${((performance.now() - t0) / 1000).toFixed(0)} s`);
log(`   generate p95 ${ms(p95(genTimes))} ms (median ${ms([...genTimes].sort((x, y) => x - y)[Math.floor(genTimes.length / 2)] ?? 0)}), verify p95 ${ms(p95(verTimes))} ms`);
if (generated < PUZZLES * 0.95) fail(`only ${generated} of ${PUZZLES} requests on Ready combinations succeeded (95% needed)`);
for (const [key, t] of perCombo) if (t.asked >= 100 && t.ok < 0.95 * t.asked) fail(`honest readiness: ${key} succeeded ${t.ok} of ${t.asked} (95% needed)`);
for (const [n, counts] of [...positions].sort((x, y) => x[0] - y[0])) {
  const observed = Array.from({ length: n }, (_, k) => counts[k] ?? 0);
  const total = observed.reduce((x, y) => x + y, 0);
  if (total < 20 * n) continue;
  const pv = chiSquareP(chiSquare(observed), n - 1);
  log(`   answer position, ${n} options: ${total} puzzles, p = ${pv.toFixed(3)}`);
  if (!(pv > 0.01)) fail(`answer position not uniform for ${n} options (p = ${pv})`);
}

// ---- B: planted rivals ------------------------------------------------------------------------------------------------------------

type Plant = { attr: "size" | "colour" | "fill"; apply: (s: Scene, odd: boolean) => Scene };
const mapEls = (s: Scene, f: (e: Scene["elements"][number]) => Scene["elements"][number]): Scene => ({ ...s, elements: s.elements.map(f) });
const palette = Object.keys(main.dict.colours ?? {});
const plants: Plant[] = [
  { attr: "size", apply: (s, odd) => mapEls(s, (e) => ({ ...e, size: odd ? "small" : "medium" })) },
  { attr: "fill", apply: (s, odd) => mapEls(s, (e) => ({ ...e, fill: odd ? "outline" : "solid" })) },
  { attr: "colour", apply: (s, odd) => mapEls(s, (e) => ({ ...e, colour: odd ? palette[0] : palette[palette.length - 1] })) },
];

t0 = performance.now();
let plantedTotal = 0;
let plantedRejected = 0;
let plantedSkipped = 0;
const plantReasons = new Map<string, number>();
for (let i = 0; plantedTotal < PLANTED && i < accepted.length * 6; i++) {
  const p = accepted[i % accepted.length]!;
  const plant = plants[Math.floor(i / accepted.length) % plants.length]!;
  const j = (p.answer_index + 1 + (i % (p.option_count - 1))) % p.option_count;
  if (p.rule.family === "single_attribute" && p.rule.attribute === plant.attr) {
    plantedSkipped++;
    continue;
  }
  const planted = p.options.map((o, k) => plant.apply(o, k === j));
  // a valid plant: the independent checker sees j as an answer next to the original one (or the plant is skipped)
  const strong = brute.strong(planted);
  if (Brute.hasSplit(planted) || !strong.has(j) || strong.size < 2) {
    plantedSkipped++;
    continue;
  }
  const v = verify(main, planted, { tier: p.tier, intended: p.answer_index });
  if (v.problems.length > 0) {
    plantedSkipped++;
    continue;
  }
  plantedTotal++;
  const reason = v.decision.reason ?? "accepted";
  plantReasons.set(reason, (plantReasons.get(reason) ?? 0) + 1);
  if (v.decision.accepted) fail(`planted rival accepted: ${p.id} option ${j} (${plant.attr})`);
  else plantedRejected++;
}
log(`B  planted rivals: ${plantedRejected}/${plantedTotal} rejected (${plantedSkipped} plants skipped as not creating a second answer), reasons ${JSON.stringify(Object.fromEntries(plantReasons))}, ${((performance.now() - t0) / 1000).toFixed(0)} s`);
if (plantedTotal < Math.min(PLANTED, 100)) fail(`too few valid planted rivals (${plantedTotal})`);

// ---- C: hidden rivals -------------------------------------------------------------------------------------------------------------

t0 = performance.now();
const hidDict: Dictionary = referenceDictionary();
hidDict.concepts!.hid_prop = { level: "basic", parents: [] };
hidDict.concepts!.hid_on = { level: "sub", parents: ["hid_prop"] };
hidDict.relations!.hid = { subject: "thing", object: "hid_prop", world: "open" };
for (const loc of Object.keys(hidDict.labels)) {
  hidDict.labels[loc]!.hid_prop = "hidden property";
  hidDict.labels[loc]!.hid_on = "hidden on";
}
hidDict.facts = [...hidDict.facts!, [Object.keys(hidDict.pictograms!)[0]!, "hid", "hid_on", true]];
const hc = compile(hidDict, { scope: { tiers: ["T3"], options: [4], modes: ["P"] }, skipProbe: true });
if (!hc.ok) throw new Error(`hidden-rival dictionary refused: ${hc.message}`);
const ix = hc.ctx.ix;
const rel = ix.relations[ix.relIdx.get("hid")!]!;
const width = rel.objects.length;
let hiddenTotal = 0;
let hiddenKnown = 0;
let hiddenUnknown = 0;
let hiddenSkipped = 0;
for (let i = 0; hiddenTotal < HIDDEN && i < accepted.length; i++) {
  const p = accepted[i]!;
  const j = (p.answer_index + 1 + (i % (p.option_count - 1))) % p.option_count;
  const gi = (s: Scene): number[] => s.elements.map((e) => ix.pIdx.get(e.glyph)).filter((x): x is number => x !== undefined);
  const others = new Set(p.options.flatMap((o, k) => (k === j ? [] : gi(o))));
  const mine = gi(p.options[j]!);
  if (mine.length === 0 || [...others].length === 0 || mine.some((g) => others.has(g))) {
    hiddenSkipped++;
    continue;
  }
  const slotOf = (g: number): number => g * width;
  const save = rel.truth.slice();
  try {
    const base = verify(hc, p.options, { tier: p.tier, intended: p.answer_index });
    if (!base.decision.accepted) {
      hiddenSkipped++;
      continue;
    }
    for (const g of others) rel.truth[slotOf(g)] = 1;
    for (const g of mine) rel.truth[slotOf(g)] = 0;
    const known = verify(hc, p.options, { tier: p.tier, intended: p.answer_index });
    hiddenTotal++;
    if (known.decision.accepted || known.decision.reason !== "strong_rival") fail(`stated rival not rejected as strong: ${p.id} option ${j}: ${JSON.stringify(known.decision.reason)}`);
    else hiddenKnown++;
    // delete the facts of the rival option: its value is unknown, the puzzle must still be rejected, as unknown
    for (const g of mine) rel.truth[slotOf(g)] = -1;
    const hidden = verify(hc, p.options, { tier: p.tier, intended: p.answer_index });
    if (hidden.decision.accepted || hidden.decision.reason !== "unknown") fail(`deleted fact accepted or misclassified: ${p.id} option ${j}: ${JSON.stringify(hidden.decision.reason)}`);
    else hiddenUnknown++;
  } finally {
    rel.truth.set(save);
  }
}
log(`C  hidden rivals: ${hiddenTotal} puzzles, stated rival rejected as strong ${hiddenKnown}x, deleted fact rejected as unknown ${hiddenUnknown}x (${hiddenSkipped} skipped), ${((performance.now() - t0) / 1000).toFixed(0)} s`);
if (hiddenTotal < Math.min(HIDDEN, 50)) fail(`too few hidden-rival trials (${hiddenTotal})`);

// ---- result -----------------------------------------------------------------------------------------------------------------------

if (failures.length > 0) {
  console.error(`\n${failures.length} failure(s)`);
  process.exit(1);
}
console.error("\nsoak passed");
