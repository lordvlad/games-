/**
 * Self-check of the reference dictionary fixture: prints counts and the quantitative properties the engine cares about
 * (palette, shapes, concept distribution, familiarity, NMI, symmetry, facts, labels) and exits non-zero on a violation.
 * Run with `bun test/fixtures/oddone-reference-dict.check.ts`.
 */

import { colourPairOk } from "../../src/oddone-engine/colour";
import { measureSymmetry } from "../../src/oddone-engine/outline";
import { referenceDictionary } from "./oddone-reference-dict";

const dict = referenceDictionary();
const problems: string[] = [];
const expect = (ok: boolean, msg: string): void => {
  if (!ok) problems.push(msg);
};

const colours = dict.colours ?? {};
const shapes = dict.shapes ?? {};
const pictograms = dict.pictograms ?? {};
const concepts = dict.concepts ?? {};
const relations = dict.relations ?? {};
const facts = dict.facts ?? [];
const pictoIds = Object.keys(pictograms);

// ---- ids / references ------------------------------------------------------------------------------------------------
const glyphIds = [...pictoIds, ...Object.keys(shapes), ...Object.keys(concepts)];
expect(new Set(glyphIds).size === glyphIds.length, "ids are not unique across pictograms/shapes/concepts");
expect(!glyphIds.includes("swatch"), "reserved id swatch used");
expect(pictoIds.every((id) => /^[a-z][a-z0-9_]*$/.test(id)), "pictogram id not lowercase ascii");
expect(new Set(Object.values(pictograms).map((p) => p.asset)).size === pictoIds.length, "assets not unique");
for (const [id, c] of Object.entries(colours)) expect(/^#[0-9A-Fa-f]{6}$/.test(c.hex), `bad hex ${id}`);
for (const [id, c] of Object.entries(concepts)) {
  for (const p of [...c.parents, ...(c.disjoint ?? [])]) expect(p in concepts, `concept ${id}: unknown reference ${p}`);
}
for (const [id, p] of Object.entries(pictograms)) {
  for (const c of p.concepts) expect(c in concepts, `${id}: unknown concept ${c}`);
  for (const c of p.natural_colours) expect(c in colours, `${id}: unknown colour ${c}`);
  expect(p.recolourable || p.natural_colours.length > 0, `${id}: fixed but no natural colour`);
}

// ---- concept closure / disjointness ----------------------------------------------------------------------------------
const ancestors = (id: string, seen = new Set<string>()): Set<string> => {
  if (seen.has(id)) throw new Error(`cycle at ${id}`);
  seen.add(id);
  for (const p of concepts[id].parents) ancestors(p, seen);
  return seen;
};
const closure = (p: string): Set<string> => new Set(pictograms[p].concepts.flatMap((c) => [...ancestors(c)]));
const disjointPair = (a: string, b: string): boolean => {
  const aa = ancestors(a);
  const bb = ancestors(b);
  return [...aa].some((x) => (concepts[x].disjoint ?? []).some((d) => bb.has(d))) || [...bb].some((x) => (concepts[x].disjoint ?? []).some((d) => aa.has(d)));
};
for (const id of pictoIds) {
  const cs = [...closure(id)];
  for (const a of cs) for (const b of cs) if (a < b && disjointPair(a, b)) problems.push(`${id} is in disjoint concepts ${a} / ${b}`);
}
const memberCount = (c: string): number => pictoIds.filter((p) => closure(p).has(c)).length;
const levelOf = (l: string): string[] => Object.keys(concepts).filter((c) => concepts[c].level === l);
const basics = levelOf("basic");
const membered = basics.filter((c) => memberCount(c) > 0);
const sizes = Object.fromEntries(Object.keys(concepts).map((c) => [c, memberCount(c)]));

// pairwise knowledge: every sibling pair is disjoint
let siblingPairs = 0;
let siblingDisjoint = 0;
for (const a of Object.keys(concepts)) {
  for (const b of Object.keys(concepts)) {
    if (a < b && concepts[a].parents.join() === concepts[b].parents.join()) {
      siblingPairs++;
      if (disjointPair(a, b)) siblingDisjoint++;
    }
  }
}
expect(siblingPairs === siblingDisjoint, `sibling pairs not all disjoint: ${siblingDisjoint}/${siblingPairs}`);

// ---- distribution ----------------------------------------------------------------------------------------------------
const big12 = membered.filter((c) => sizes[c] >= 12);
const mid8 = membered.filter((c) => sizes[c] >= 8 && sizes[c] < 12);
expect(big12.length >= 6, `basics with >= 12 members: ${big12.length}`);
expect(big12.length + mid8.length >= 10, `basics with >= 8 members: ${big12.length + mid8.length}`);
for (const s of levelOf("super")) if (sizes[s] > 0 && s !== "thing") expect(sizes[s] >= 14, `super ${s} has ${sizes[s]} members`);
const subWith5 = levelOf("sub").filter((c) => sizes[c] >= 5);
expect(subWith5.length >= 3, `sub concepts with >= 5 members: ${subWith5.length}`);
const total = pictoIds.length;
const shareSq = membered.reduce((acc, c) => acc + (sizes[c] / total) ** 2, 0);
const effective = 1 / shareSq;
expect(effective >= 0.75 * membered.length, `effective basics ${effective.toFixed(2)} < 0.75 x ${membered.length}`);
expect(effective >= 0.75 * basics.length, `effective basics ${effective.toFixed(2)} < 0.75 x all basics ${basics.length}`);

const fam = pictoIds.map((p) => pictograms[p].familiarity);
const famOk = fam.filter((f) => f >= 0.9).length;
expect(famOk / total >= 0.8, `familiar share ${(famOk / total).toFixed(2)}`);
expect(fam.every((f) => f >= 0.55 && f <= 1), "familiarity out of range");
for (const c of membered.filter((b) => sizes[b] >= 10)) {
  expect(pictoIds.filter((p) => closure(p).has(c)).every((p) => pictograms[p].familiarity >= 0.9), `basic ${c} (>= 10 members) has unfamiliar members`);
}

const recol = pictoIds.filter((p) => pictograms[p].recolourable).length;
expect(recol / total >= 0.65, `recolourable share ${(recol / total).toFixed(2)}`);

// NMI(basic concept; first natural colour | "none") over non-recolourable pictograms
const basicOf = (p: string): string => basics.find((b) => closure(p).has(b) && pictograms[p].concepts.some((c) => ancestors(c).has(b))) ?? "?";
const fixed = pictoIds.filter((p) => !pictograms[p].recolourable);
const count = <T>(xs: T[]): Map<T, number> => xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<T, number>());
const xs = fixed.map(basicOf);
const ys = fixed.map((p) => pictograms[p].natural_colours[0] ?? "none");
const pairsXY = count(fixed.map((_, i) => `${xs[i]}|${ys[i]}`));
const cx = count(xs);
const cy = count(ys);
const n = fixed.length;
const entropy = (m: Map<string, number>): number => -[...m.values()].reduce((a, v) => a + (v / n) * Math.log(v / n), 0);
const mi = [...pairsXY].reduce((a, [k, v]) => {
  const [x, y] = k.split("|");
  return a + (v / n) * Math.log(v / n / ((cx.get(x)! / n) * (cy.get(y)! / n)));
}, 0);
const nmi = entropy(cx) === 0 || entropy(cy) === 0 ? 0 : mi / Math.sqrt(entropy(cx) * entropy(cy));
expect(nmi <= 0.25, `NMI ${nmi.toFixed(3)} > 0.25`);

const oneSided = pictoIds.filter((p) => pictograms[p].rotation_order === 1 && pictograms[p].mirror_axes === 0).length;
const rotMany = pictoIds.filter((p) => pictograms[p].rotation_order !== 1).length;
const noRepeat = pictoIds.filter((p) => pictograms[p].repeatable === false).length;
expect(oneSided >= 12, `one-sided ${oneSided}`);
expect(noRepeat >= 6, `non-repeatable ${noRepeat}`);
expect(rotMany >= 3, `rotation > 1: ${rotMany}`);

// every pictogram sits on a leaf concept (membership of child concepts is only known through sibling disjointness)
const parentIds = new Set(Object.values(concepts).flatMap((c) => c.parents));
for (const id of pictoIds) for (const c of pictograms[id].concepts) expect(!parentIds.has(c), `${id} is attached to non-leaf concept ${c}`);
const recolOneSided = pictoIds.filter((p) => pictograms[p].recolourable && pictograms[p].rotation_order === 1 && pictograms[p].mirror_axes === 0).length;
expect(recolOneSided >= 10, `recolourable one-sided: ${recolOneSided}`);
const symBySuper = Object.fromEntries(["animal", "vehicle", "tool", "furniture"].map((s) => [s, pictoIds.filter((p) => closure(p).has(s) && pictograms[p].recolourable && pictograms[p].mirror_axes === 1).length]));
for (const [s, c] of Object.entries(symBySuper)) expect(c >= 14, `recolourable mirror_axes 1 in ${s}: ${c}`);
console.log(`recolourable one-sided ${recolOneSided}; recolourable symmetric per super ${JSON.stringify(symBySuper)}`);

// ---- colours ---------------------------------------------------------------------------------------------------------
const colourIds = Object.keys(colours);
const fam3 = (f: string): number => colourIds.filter((c) => colours[c].family === f).length;
expect(colourIds.length >= 12 && fam3("warm") >= 3 && fam3("cool") >= 3 && fam3("neutral") >= 2, "colour family counts");
let pairs = 0;
const failing: string[] = [];
const passWith = new Map<string, number>(colourIds.map((c) => [c, 0]));
for (const a of colourIds) {
  for (const b of colourIds) {
    if (a >= b) continue;
    pairs++;
    if (colourPairOk(colours[a].hex, colours[b].hex)) {
      passWith.set(a, passWith.get(a)! + 1);
      passWith.set(b, passWith.get(b)! + 1);
    } else failing.push(`${a}/${b}`);
  }
}
expect(1 - failing.length / pairs >= 0.9, `colour pairs failing: ${failing.join(", ")}`);
expect([...passWith.values()].every((v) => v >= 7), "a colour passes with fewer than 7 others");
for (const c of colourIds) expect(!!colours[c].name?.en && !!colours[c].name?.de, `colour ${c} lacks names`);

// ---- shapes ----------------------------------------------------------------------------------------------------------
for (const [id, s] of Object.entries(shapes)) {
  const m = measureSymmetry(s.outline);
  expect(m !== null, `shape ${id}: unknown outline ${s.outline}`);
  if (m) expect(m.sides === s.sides && m.rotation_order === s.rotation_order && m.mirror_axes === s.mirror_axes, `shape ${id}: declared ${s.sides}/${s.rotation_order}/${s.mirror_axes} but measured ${m.sides}/${m.rotation_order}/${m.mirror_axes}`);
}
expect(Object.keys(shapes).length === 13, "shape count");

// ---- facts -----------------------------------------------------------------------------------------------------------
const stated = new Map<string, boolean | "contested">();
let contested = 0;
for (const [p, rel, obj, v] of facts) {
  const r = relations[rel];
  expect(!!r && p in pictograms && obj in concepts, `fact refers to unknown id: ${p} ${rel} ${obj}`);
  if (!r || !(p in pictograms) || !(obj in concepts)) continue;
  expect(closure(p).has(r.subject), `fact ${p} ${rel}: subject outside ${r.subject}`);
  expect(ancestors(obj).has(r.object), `fact ${p} ${rel} ${obj}: object outside ${r.object}`);
  const key = `${rel}|${p}|${obj}`;
  expect(!stated.has(key), `duplicate / conflicting fact ${key}`);
  stated.set(key, v);
  if (v === "contested") contested++;
}
expect(contested >= 3 && contested <= 5, `contested facts: ${contested}`);
expect(Object.keys(relations).length >= 5, "relation count");

const rows: string[] = [];
let qualifying = 0;
for (const [rid, r] of Object.entries(relations)) {
  const objects = Object.keys(concepts).filter((c) => c !== r.object && ancestors(c).has(r.object));
  const subjects = pictoIds.filter((p) => closure(p).has(r.subject));
  let unknown = 0;
  for (const o of objects) {
    let t = 0;
    let f = 0;
    for (const p of subjects) {
      const v = stated.get(`${rid}|${p}|${o}`);
      if (v === true) t++;
      else if (v === false || (v === undefined && r.world === "closed")) f++;
      else unknown++;
    }
    if (t >= 8 && f >= 3) qualifying++;
    rows.push(`  ${rid}.${o}: true ${t}, false/absent ${f}`);
  }
  const cells = objects.length * subjects.length;
  const completeness = (cells - unknown) / cells;
  rows.push(`  ${rid}: ${subjects.length} subjects x ${objects.length} objects, completeness ${(completeness * 100).toFixed(1)}%`);
  expect(completeness >= 0.97, `relation ${rid} completeness ${completeness}`);
  if (r.world === "open") expect(unknown === 0, `open relation ${rid} has ${unknown} unstated pairs`);
}
expect(qualifying >= 14, `qualifying (relation, object) pairs: ${qualifying}`);

// ---- labels ----------------------------------------------------------------------------------------------------------
for (const loc of ["en", "de"]) {
  for (const id of glyphIds) expect(!!dict.labels[loc]?.[id], `label ${loc}/${id} missing`);
}
for (const id of [...pictoIds, ...Object.keys(concepts), ...Object.keys(shapes)]) {
  expect(/^[A-ZÄÖÜ]/.test(dict.labels.de[id]), `German label not capitalised: ${id} = ${dict.labels.de[id]}`);
}
expect(JSON.stringify(referenceDictionary()) === JSON.stringify(dict), "referenceDictionary() is not deterministic");
const a = referenceDictionary();
a.pictograms!.dog.familiarity = 0;
expect(referenceDictionary().pictograms!.dog.familiarity === 0.95, "referenceDictionary() shares state between calls");

// ---- report ----------------------------------------------------------------------------------------------------------
console.log(`colours ${colourIds.length}: ${pairs - failing.length}/${pairs} pairs ok, failing: ${failing.join(", ") || "none"}; min passes per colour ${Math.min(...passWith.values())}`);
console.log(`shapes ${Object.keys(shapes).length}, concepts ${Object.keys(concepts).length} (basic with members ${membered.length}, all basic ${basics.length}), pictograms ${total}`);
console.log(`basic sizes: ${membered.map((c) => `${c}:${sizes[c]}`).join(" ")}`);
console.log(`super sizes: ${levelOf("super").map((c) => `${c}:${sizes[c]}`).join(" ")}; sub with >=5: ${subWith5.join(", ")}`);
console.log(`effective basics ${effective.toFixed(2)} (0.75 x members-basics = ${(0.75 * membered.length).toFixed(2)}, 0.75 x all basics = ${(0.75 * basics.length).toFixed(2)})`);
console.log(`familiar>=0.9 ${famOk}/${total}; recolourable ${recol}/${total}; fixed ${fixed.length}, NMI ${nmi.toFixed(3)}`);
console.log(`one-sided ${oneSided}, rotation>1 ${rotMany}, non-repeatable ${noRepeat}`);
console.log(`relations ${Object.keys(relations).length}, facts ${facts.length}, contested ${contested}, qualifying pairs ${qualifying}`);
console.log(rows.join("\n"));
if (problems.length > 0) {
  console.error(`\n${problems.length} PROBLEM(S):\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("\nOK");
