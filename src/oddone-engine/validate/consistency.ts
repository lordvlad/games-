/** Checks 2 and 3: references (every id exists, assets resolve, labels exist) and logic (no cycles, no contradictions). */
import { outlinePolygon } from "../outline";
import { BUILTIN_ARRANGEMENTS, SWATCH, type Dictionary } from "../types";
import type { Findings } from "./findings";

type Add = Findings["add"];

function fail(f: Findings, code: string, path: string, measured: unknown, required: unknown, fix: string): void {
  f.add({ code, severity: "blocking", path, measured, required, fix }, "all");
}

/** Concepts with every ancestor, tolerant of cycles. */
function closureOf(dict: Dictionary): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const concepts = dict.concepts ?? {};
  const walk = (id: string): Set<string> => {
    const hit = out.get(id);
    if (hit) return hit;
    const set = new Set<string>([id]);
    out.set(id, set); // guards cycles
    for (const p of concepts[id]?.parents ?? []) if (concepts[p]) for (const a of walk(p)) set.add(a);
    return set;
  };
  for (const id of Object.keys(concepts)) walk(id);
  return out;
}

export function checkReferences(dict: Dictionary, f: Findings, assetExists: (asset: string) => boolean): boolean {
  const before = f.has("REF_UNKNOWN_ID") || f.has("REF_ID_CLASH") || f.has("REF_ASSET_UNRESOLVED") || f.has("REF_LABEL_MISSING") || f.has("REF_FACT_DOMAIN");
  void before;
  let ok = true;
  const bad = (code: string, path: string, measured: unknown, required: unknown, fix: string): void => {
    ok = false;
    fail(f, code, path, measured, required, fix);
  };
  const pictos = dict.pictograms ?? {};
  const shapes = dict.shapes ?? {};
  const concepts = dict.concepts ?? {};
  const colours = dict.colours ?? {};
  const relations = dict.relations ?? {};

  // ids that share the label namespace must be unique
  const owner = new Map<string, string>();
  const claim = (id: string, section: string): void => {
    const prev = owner.get(id);
    if (prev) bad("REF_ID_CLASH", `${section}.${id}`, `also in ${prev}`, "an id used once among pictograms, shapes and concepts", `Rename ${id} in ${section} or in ${prev}.`);
    else owner.set(id, section);
  };
  claim(SWATCH, "reserved");
  for (const id of Object.keys(pictos)) claim(id, "pictograms");
  for (const id of Object.keys(shapes)) claim(id, "shapes");
  for (const id of Object.keys(concepts)) claim(id, "concepts");
  for (const id of Object.keys(dict.templates ?? {})) if ((BUILTIN_ARRANGEMENTS as readonly string[]).includes(id)) bad("REF_ID_CLASH", `templates.${id}`, "built-in arrangement", "a new arrangement id", `Rename template ${id}.`);

  for (const [id, c] of Object.entries(concepts)) {
    c.parents.forEach((p, i) => {
      if (!concepts[p]) bad("REF_UNKNOWN_ID", `concepts.${id}.parents[${i}]`, p, "an existing concept", `Add the concept ${p} or remove it from the parents of ${id}.`);
    });
    (c.disjoint ?? []).forEach((d, i) => {
      if (!concepts[d]) bad("REF_UNKNOWN_ID", `concepts.${id}.disjoint[${i}]`, d, "an existing concept", `Add the concept ${d} or remove it from the disjoint list of ${id}.`);
    });
  }
  for (const [id, p] of Object.entries(pictos)) {
    p.concepts.forEach((c, i) => {
      if (!concepts[c]) bad("REF_UNKNOWN_ID", `pictograms.${id}.concepts[${i}]`, c, "an existing concept", `Add the concept ${c} or fix the concept of ${id}.`);
    });
    p.natural_colours.forEach((c, i) => {
      if (!colours[c]) bad("REF_UNKNOWN_ID", `pictograms.${id}.natural_colours[${i}]`, c, "an existing palette colour", `Add the colour ${c} to colours or fix the natural colour of ${id}.`);
    });
    // a word is text, not artwork: its "asset" is a placeholder
    if (!p.word && !assetExists(p.asset)) bad("REF_ASSET_UNRESOLVED", `pictograms.${id}.asset`, p.asset, "an asset that resolves", `Provide the asset ${p.asset} or fix the reference.`);
  }
  for (const [id, s] of Object.entries(shapes)) if (outlinePolygon(s.outline) === null) bad("REF_ASSET_UNRESOLVED", `shapes.${id}.outline`, s.outline, "builtin:<name> or poly:x,y ...", `Use a built-in outline or a valid poly: outline for ${id}.`);
  for (const [id, r] of Object.entries(relations)) {
    if (!concepts[r.subject]) bad("REF_UNKNOWN_ID", `relations.${id}.subject`, r.subject, "an existing concept", `Add the concept ${r.subject}.`);
    if (!concepts[r.object]) bad("REF_UNKNOWN_ID", `relations.${id}.object`, r.object, "an existing concept", `Add the concept ${r.object}.`);
  }
  const closure = closureOf(dict);
  (dict.facts ?? []).forEach(([s, r, o], i) => {
    const p = `facts[${i}]`;
    if (!pictos[s]) bad("REF_UNKNOWN_ID", `${p}[0]`, s, "an existing pictogram", `Add the pictogram ${s} or fix the fact.`);
    const rel = relations[r];
    if (!rel) bad("REF_UNKNOWN_ID", `${p}[1]`, r, "an existing relation", `Add the relation ${r} or fix the fact.`);
    if (!concepts[o]) bad("REF_UNKNOWN_ID", `${p}[2]`, o, "an existing concept", `Add the concept ${o} (objects of facts are concepts) or fix the fact.`);
    if (rel && concepts[o] && concepts[rel.object] && !closure.get(o)?.has(rel.object)) bad("REF_FACT_DOMAIN", `${p}[2]`, o, `a concept under ${rel.object}`, `Make ${o} a descendant of ${rel.object} or use another object.`);
    if (rel && pictos[s] && concepts[rel.subject]) {
      const own = new Set<string>();
      for (const c of pictos[s].concepts) for (const a of closure.get(c) ?? []) own.add(a);
      if (!own.has(rel.subject)) bad("REF_FACT_DOMAIN", `${p}[0]`, s, `a member of ${rel.subject}`, `Use a subject that belongs to ${rel.subject} or widen the relation's subject.`);
    }
  });
  for (const [a, b] of dict.policy?.excluded_pairs ?? []) {
    for (const id of [a, b]) if (!pictos[id] && !shapes[id] && !colours[id]) bad("REF_UNKNOWN_ID", "policy.excluded_pairs", id, "an existing pictogram, shape or colour", `Remove or fix ${id} in excluded_pairs.`);
  }
  // labels: every id used in explanations needs a label in every declared locale
  for (const loc of dict.meta.locales) {
    const table = dict.labels[loc];
    if (!table) {
      bad("REF_LABEL_MISSING", `labels.${loc}`, "no table", "a table of labels for every declared locale", `Add labels.${loc}.`);
      continue;
    }
    const missing: string[] = [];
    for (const id of [...Object.keys(pictos), ...Object.keys(shapes), ...Object.keys(concepts)]) if (table[id] === undefined) missing.push(id);
    for (const [id, c] of Object.entries(colours)) if (table[id] === undefined && c.name?.[loc] === undefined) missing.push(id);
    if (missing.length > 0) bad("REF_LABEL_MISSING", `labels.${loc}`, missing.length, 0, `Add labels.${loc} for ${missing.slice(0, 5).join(", ")}${missing.length > 5 ? ` and ${missing.length - 5} more` : ""}.`);
  }
  return ok;
}

export function checkLogic(dict: Dictionary, f: Findings): boolean {
  let ok = true;
  const bad = (code: string, path: string, measured: unknown, required: unknown, fix: string): void => {
    ok = false;
    fail(f, code, path, measured, required, fix);
  };
  const concepts = dict.concepts ?? {};
  // cycles
  const state = new Map<string, 1 | 2>();
  const cyc = new Set<string>();
  const visit = (id: string, stack: string[]): void => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) {
      const from = stack.indexOf(id);
      for (const x of stack.slice(from)) cyc.add(x);
      return;
    }
    state.set(id, 1);
    for (const p of concepts[id]?.parents ?? []) if (concepts[p]) visit(p, [...stack, id]);
    state.set(id, 2);
  };
  for (const id of Object.keys(concepts)) visit(id, []);
  for (const id of [...cyc].sort()) bad("LOGIC_CONCEPT_CYCLE", `concepts.${id}.parents`, "part of a cycle", "an acyclic concept graph", `Remove one parent link on the cycle through ${id}.`);
  if (!ok) return false;

  const closure = closureOf(dict);
  const declared = (a: string, b: string): boolean => (concepts[a]?.disjoint ?? []).includes(b) || (concepts[b]?.disjoint ?? []).includes(a);
  const disjointByInheritance = (x: Set<string>, y: Set<string>): [string, string] | null => {
    for (const a of x) for (const b of y) if (declared(a, b)) return [a, b];
    return null;
  };
  for (const [id, c] of Object.entries(concepts)) {
    for (const d of c.disjoint ?? []) {
      if (!concepts[d]) continue;
      if (d === id || closure.get(id)?.has(d) || closure.get(d)?.has(id)) bad("LOGIC_DISJOINT_SELF", `concepts.${id}.disjoint`, d, "a concept that is neither itself nor an ancestor or descendant", `Remove ${d} from the disjoint list of ${id}.`);
    }
  }
  for (const [id, p] of Object.entries(dict.pictograms ?? {})) {
    const own = new Set<string>();
    for (const c of p.concepts) for (const a of closure.get(c) ?? []) own.add(a);
    // two concepts of one pictogram that are disjoint (directly or through ancestors) cannot both hold
    const list = p.concepts.map((c) => closure.get(c) ?? new Set<string>());
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const hit = disjointByInheritance(list[i] as Set<string>, list[j] as Set<string>);
        if (hit) bad("LOGIC_DISJOINT_MEMBER", `pictograms.${id}.concepts`, `${p.concepts[i]} and ${p.concepts[j]} are disjoint (${hit[0]} / ${hit[1]})`, "members of at most one of two disjoint concepts", `Remove ${p.concepts[i]} or ${p.concepts[j]} from ${id}.`);
      }
    }
    const self = disjointByInheritance(own, own);
    if (self && p.concepts.length < 2) bad("LOGIC_DISJOINT_MEMBER", `pictograms.${id}.concepts`, `${self[0]} / ${self[1]}`, "no disjoint ancestors", `Fix the concept graph above ${id}.`);
  }
  // facts: no (subject, relation, object) both true and false, also through object ancestry
  const stated = new Map<string, { value: boolean; index: number }[]>();
  (dict.facts ?? []).forEach(([s, r, o, t], i) => {
    if (t === "contested") return;
    const key = `${s}|${r}`;
    const list = stated.get(key);
    if (list) list.push({ value: t, index: i });
    else stated.set(key, [{ value: t, index: i }]);
  });
  const reportedFacts = new Set<number>();
  for (const [key, list] of stated) {
    for (const a of list) {
      for (const b of list) {
        if (a.value !== true || b.value !== false) continue;
        const [s, r] = key.split("|") as [string, string];
        const fa = (dict.facts ?? [])[a.index] as NonNullable<Dictionary["facts"]>[number];
        const fb = (dict.facts ?? [])[b.index] as NonNullable<Dictionary["facts"]>[number];
        // true on o1 implies true on its ancestors; false on o2 implies false on its descendants
        if (closure.get(fa[2])?.has(fb[2]) && !reportedFacts.has(b.index)) {
          reportedFacts.add(b.index);
          bad("LOGIC_FACT_CONFLICT", `facts[${b.index}]`, `${s} ${r} ${fb[2]} is false but ${fa[2]} is true (fact ${a.index})`, "no fact both true and false", `Remove or correct facts[${a.index}] or facts[${b.index}].`);
        }
      }
    }
  }
  return ok;
}

void (0 as unknown as Add);
