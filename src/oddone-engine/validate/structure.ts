/** Check 1, structure: required sections, types and value ranges match the schema. Works on untrusted JSON. */
import { isHexColour } from "../colour";
import { FAMILY_IDS } from "../types";
import type { Findings } from "./findings";

const FAMILIES = ["warm", "cool", "neutral"];
const LEVELS = ["super", "basic", "sub"];

type Obj = Record<string, unknown>;

function isObj(x: unknown): x is Obj {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function describe(x: unknown): string {
  return x === null ? "null" : Array.isArray(x) ? "array" : typeof x;
}

class Checker {
  ok = true;
  constructor(private readonly f: Findings) {}

  private fail(code: string, path: string, measured: unknown, required: unknown, fix: string): void {
    this.ok = false;
    this.f.add({ code, severity: "blocking", path, measured, required, fix }, "all");
  }

  type(path: string, got: unknown, expected: string, ok: boolean): boolean {
    if (!ok) this.fail("STRUCT_TYPE", path, describe(got), expected, `Make ${path} ${expected}.`);
    return ok;
  }

  range(path: string, got: unknown, expected: string, ok: boolean): boolean {
    if (!ok) this.fail("STRUCT_RANGE", path, got, expected, `Set ${path} to ${expected}.`);
    return ok;
  }

  missing(path: string, what: string): void {
    this.fail("STRUCT_SECTION_MISSING", path, "missing", "present", `Add ${what}.`);
  }

  str(o: Obj, key: string, path: string, required = true): string | undefined {
    const v = o[key];
    if (v === undefined) {
      if (required) this.missing(`${path}.${key}`, `the string ${path}.${key}`);
      return undefined;
    }
    return this.type(`${path}.${key}`, v, "a string", typeof v === "string") ? (v as string) : undefined;
  }

  strArray(o: Obj, key: string, path: string, required = true): void {
    const v = o[key];
    if (v === undefined) {
      if (required) this.missing(`${path}.${key}`, `the list ${path}.${key} (it may be empty)`);
      return;
    }
    if (!this.type(`${path}.${key}`, v, "a list of strings", Array.isArray(v) && v.every((s) => typeof s === "string"))) return;
  }

  count(o: Obj, key: string, path: string, min: number, allowInf: boolean): void {
    const v = o[key];
    const p = `${path}.${key}`;
    if (v === undefined) return this.missing(p, `the number ${p}`);
    if (allowInf && v === "inf") return;
    if (!this.type(p, v, allowInf ? 'a whole number or "inf"' : "a whole number", typeof v === "number")) return;
    this.range(p, v, `a whole number of at least ${min}${allowInf ? ' or "inf"' : ""}`, Number.isInteger(v) && (v as number) >= min);
  }
}

/** Returns true when the structure is valid. */
export function checkStructure(raw: unknown, f: Findings): boolean {
  const c = new Checker(f);
  if (!isObj(raw)) {
    c.type("$", raw, "an object", false);
    return false;
  }
  // meta
  if (!isObj(raw.meta)) c.missing("meta", "the meta section (id, version, schema_version, locales, default_locale)");
  else {
    const m = raw.meta;
    c.str(m, "id", "meta");
    c.str(m, "version", "meta");
    const sv = c.str(m, "schema_version", "meta");
    if (sv !== undefined) c.range("meta.schema_version", sv, 'the schema version "1"', sv === "1");
    c.strArray(m, "locales", "meta");
    const dl = c.str(m, "default_locale", "meta");
    if (Array.isArray(m.locales) && m.locales.length === 0) c.range("meta.locales", 0, "at least one locale", false);
    if (dl !== undefined && Array.isArray(m.locales) && !m.locales.includes(dl)) c.range("meta.default_locale", dl, "one of meta.locales", false);
  }
  // content sections
  const sections = ["colours", "shapes", "pictograms"] as const;
  if (sections.every((s) => raw[s] === undefined)) c.missing("pictograms", "at least one of the sections pictograms, colours or shapes");
  for (const [name, check] of [
    ["colours", colour],
    ["shapes", shape],
    ["pictograms", pictogram],
    ["concepts", concept],
    ["relations", relation],
  ] as const) {
    const sec = raw[name];
    if (sec === undefined) continue;
    if (!c.type(name, sec, "an object", isObj(sec))) continue;
    for (const [id, def] of Object.entries(sec as Obj)) {
      if (c.type(`${name}.${id}`, def, "an object", isObj(def))) check(c, def as Obj, `${name}.${id}`);
    }
  }
  const facts = raw.facts;
  if (facts !== undefined && c.type("facts", facts, "a list", Array.isArray(facts))) {
    (facts as unknown[]).forEach((fact, i) => {
      const p = `facts[${i}]`;
      if (!c.type(p, fact, "a list [subject, relation, object, truth]", Array.isArray(fact) && fact.length === 4)) return;
      const [s, r, o, t] = fact as unknown[];
      if (typeof s !== "string" || typeof r !== "string" || typeof o !== "string") c.type(p, fact, "three ids and a truth value", false);
      else c.range(`${p}[3]`, t, 'true, false or "contested"', t === true || t === false || t === "contested");
    });
  }
  const templates = raw.templates;
  if (templates !== undefined && c.type("templates", templates, "an object", isObj(templates))) {
    for (const [id, t] of Object.entries(templates as Obj)) {
      if (!c.type(`templates.${id}`, t, "an object", isObj(t))) continue;
      const slots = (t as Obj).slots;
      const ok = Array.isArray(slots) && slots.length >= 1 && slots.length <= 9 && slots.every((s) => Array.isArray(s) && s.length === 4 && s.every((x) => typeof x === "number" && x >= 0 && x <= 1));
      c.range(`templates.${id}.slots`, Array.isArray(slots) ? slots.length : describe(slots), "1-9 boxes [x, y, w, h] inside the unit square", ok);
    }
  }
  const labels = raw.labels;
  if (labels === undefined) c.missing("labels", "the labels section (names used in explanations, per locale)");
  else if (c.type("labels", labels, "an object of locales", isObj(labels))) {
    for (const [loc, table] of Object.entries(labels as Obj)) {
      if (!c.type(`labels.${loc}`, table, "an object of id: text", isObj(table))) continue;
      for (const [id, text] of Object.entries(table as Obj)) c.type(`labels.${loc}.${id}`, text, "a string", typeof text === "string");
    }
  }
  const policy = raw.policy;
  if (policy !== undefined && c.type("policy", policy, "an object", isObj(policy))) policyCheck(c, policy as Obj);
  return c.ok;
}

function colour(c: Checker, o: Obj, p: string): void {
  const hex = c.str(o, "hex", p);
  if (hex !== undefined) c.range(`${p}.hex`, hex, "a colour like #D62828", isHexColour(hex));
  const fam = c.str(o, "family", p);
  if (fam !== undefined) c.range(`${p}.family`, fam, "warm, cool or neutral", FAMILIES.includes(fam));
}

function shape(c: Checker, o: Obj, p: string): void {
  c.str(o, "outline", p);
  c.count(o, "sides", p, 0, false);
  c.count(o, "rotation_order", p, 1, true);
  c.count(o, "mirror_axes", p, 0, true);
}

function pictogram(c: Checker, o: Obj, p: string): void {
  c.str(o, "asset", p);
  c.strArray(o, "concepts", p);
  c.strArray(o, "natural_colours", p);
  if (o.recolourable === undefined) c.missing(`${p}.recolourable`, `the boolean ${p}.recolourable`);
  else c.type(`${p}.recolourable`, o.recolourable, "true or false", typeof o.recolourable === "boolean");
  c.count(o, "rotation_order", p, 1, true);
  c.count(o, "mirror_axes", p, 0, true);
  const fam = o.familiarity;
  if (fam === undefined) c.missing(`${p}.familiarity`, `the number ${p}.familiarity (0 to 1)`);
  else if (c.type(`${p}.familiarity`, fam, "a number", typeof fam === "number")) c.range(`${p}.familiarity`, fam, "between 0 and 1", (fam as number) >= 0 && (fam as number) <= 1);
  if (o.repeatable !== undefined) c.type(`${p}.repeatable`, o.repeatable, "true or false", typeof o.repeatable === "boolean");
  if (o.word !== undefined && c.type(`${p}.word`, o.word, "an object { pos }", isObj(o.word))) {
    const pos = c.str(o.word as Obj, "pos", `${p}.word`);
    if (pos !== undefined) c.range(`${p}.word.pos`, pos, "a non-empty part of speech", pos.length > 0);
  }
}

function concept(c: Checker, o: Obj, p: string): void {
  const lvl = c.str(o, "level", p);
  if (lvl !== undefined) c.range(`${p}.level`, lvl, "super, basic or sub", LEVELS.includes(lvl));
  c.strArray(o, "parents", p);
  c.strArray(o, "disjoint", p, false);
}

function relation(c: Checker, o: Obj, p: string): void {
  c.str(o, "subject", p);
  c.str(o, "object", p);
  if (o.world !== undefined) c.range(`${p}.world`, o.world, "open or closed", o.world === "open" || o.world === "closed");
}

function policyCheck(c: Checker, p: Obj): void {
  const known = ["tiers", "thresholds", "families", "excluded_pairs", "banned_rules", "words"];
  for (const k of Object.keys(p)) c.range(`policy.${k}`, k, `one of ${known.join(", ")}`, known.includes(k));
  if (p.families !== undefined && c.type("policy.families", p.families, "an object", isObj(p.families))) {
    for (const k of Object.keys(p.families as Obj)) c.range(`policy.families.${k}`, k, `a rule family: ${FAMILY_IDS.join(", ")}`, (FAMILY_IDS as readonly string[]).includes(k));
  }
  if (p.excluded_pairs !== undefined) c.type("policy.excluded_pairs", p.excluded_pairs, "a list of id pairs", Array.isArray(p.excluded_pairs) && p.excluded_pairs.every((x) => Array.isArray(x) && x.length === 2 && x.every((y) => typeof y === "string")));
  if (p.banned_rules !== undefined) c.type("policy.banned_rules", p.banned_rules, "a list of objects", Array.isArray(p.banned_rules) && p.banned_rules.every(isObj));
  if (p.tiers !== undefined) c.type("policy.tiers", p.tiers, "an object", isObj(p.tiers));
  if (p.thresholds !== undefined) c.type("policy.thresholds", p.thresholds, "an object", isObj(p.thresholds));
  if (p.words !== undefined && c.type("policy.words", p.words, "true or an object { from_tier }", p.words === true || isObj(p.words)) && isObj(p.words)) c.str(p.words, "from_tier", "policy.words", false);
}
