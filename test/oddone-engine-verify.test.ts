import { expect, test } from "bun:test";
import { compile, verify, type Dictionary, type Scene } from "../src/oddone-engine";
import { decide } from "../src/oddone-engine/verify";
import { cutsFor, splitRegions, regionShapeName } from "../src/oddone-engine/outline";
import { compiled } from "./oddone-engine-helpers";
import { referenceDictionary } from "./fixtures/oddone-reference-dict";

const one = (glyph: string, colour?: string, extra: object = {}): Scene => ({ arrangement: "single", elements: [{ glyph, ...(colour ? { colour } : {}), ...extra }] });

const c = compiled({ tiers: ["T1", "T3", "T6", "T8"], options: [4, 5, 6], modes: ["P", "PC", "S", "CS", "PCS"], skipProbe: true });

test("worked example: red apple, strawberry, car and yellow lemon have two strong answers; a blue car leaves one", () => {
  const bad = [one("apple"), one("strawberry"), one("car", "red"), one("lemon")];
  const r = verify(c, bad, { tier: "T3", intended: 2 });
  expect(r.problems).toEqual([]);
  expect(r.decision.accepted).toBe(false);
  expect(r.decision.reason).toBe("strong_rival");
  const strong = r.singled.filter((s) => s.strength === "strong");
  // colour singles out the lemon at cost 1, the category (food) the car at cost 3
  expect(strong.find((s) => s.index === 3)?.facet).toBe("attr:colour");
  expect(strong.find((s) => s.index === 3)?.cost).toBe(1);
  // the cheapest strong argument for the car is the category (a car is not food), cost 3
  expect(Math.min(...strong.filter((s) => s.index === 2).map((s) => s.cost))).toBe(3);

  const fixed = [one("apple"), one("strawberry"), one("car", "blue"), one("lemon")];
  const ok = verify(c, fixed, { tier: "T3", intended: 2 });
  expect(ok.decision.accepted).toBe(true);
  expect(ok.decision.answer).toBe(2);
  expect(ok.decision.answerCost).toBe(3);
  expect(ok.rules_tested).toBeGreaterThan(100);
  // "intended" must match the option found
  expect(verify(c, fixed, { tier: "T3", intended: 1 }).decision.reason).toBe("wrong_answer");
});

test("the shaded triangles fixture is rejected: A is the only non-triangle, B the only one off the base, both strong", () => {
  const cuts = cutsFor("builtin:triangle");
  const pick = (name: string, touches: boolean) => {
    const out: { cut: string; shaded: number }[] = [];
    for (const cut of cuts) splitRegions("builtin:triangle", cut.id)!.forEach((r, shaded) => {
      if (regionShapeName(r.corners) === name && r.touchesBase === touches) out.push({ cut: cut.id, shaded });
    });
    return out;
  };
  const tri = pick("triangle", true);
  const quad = pick("quadrilateral", true);
  const off = pick("triangle", false);
  expect(tri.length).toBeGreaterThanOrEqual(3);
  const split = (t: { cut: string; shaded: number }): Scene => ({ arrangement: "split", elements: [{ glyph: "triangle" }], split: t });
  const scenes = [split(tri[0]!), split(tri[1]!), split(tri[2]!), split(quad[0]!), split(off[0]!)];
  const r = verify(c, scenes, { tier: "T6" });
  expect(r.problems).toEqual([]);
  const strong = r.singled.filter((s) => s.strength === "strong");
  expect(strong.find((s) => s.index === 3)?.facet).toBe("region:shape");
  expect(strong.find((s) => s.index === 4)?.facet).toBe("contact:edge");
  expect(r.decision.accepted).toBe(false);
  expect(r.decision.reason).toBe("strong_rival");
  // with only one of the two odd ones the same sheet is a fine puzzle
  const fine = verify(c, [split(tri[0]!), split(tri[1]!), split(tri[2]!), split(off[0]!), split(tri[3] ?? tri[0]!)], { tier: "T6" });
  expect(fine.singled.filter((s) => s.strength === "strong").map((s) => s.index)).toContain(3);
});

test("two options singled out by two rules each: the verifier lists every rule with its cost", () => {
  const scenes = [one("grapes", "red"), one("cherry", "red"), one("raspberry", "blue"), one("blueberry", "blue"), one("car", "green")];
  const r = verify(c, scenes, { tier: "T3" });
  const car = r.singled.filter((s) => s.index === 4);
  expect(car.some((s) => s.facet === "cat:food" && s.strength === "strong" && s.cost === 3)).toBe(true);
  expect(car.some((s) => s.facet === "attr:colour" && s.strength === "weak" && s.cost === 3)).toBe(true);
});

test("weak rivals: accepted when remote enough, rejected by the margin and by weak_rivals forbid", () => {
  // the car is the answer by category (cost 3); the raspberry is the only green one (weak, cost 1 + 2 = 3)
  const scenes = [one("car", "red"), one("grapes", "red"), one("cherry", "blue"), one("blueberry", "blue"), one("raspberry", "green")];
  const loose = verify(c, scenes, { margin: 0, intended: 0 });
  expect(loose.decision.accepted).toBe(true);
  const margin = verify(c, scenes, { margin: 3, intended: 0 });
  expect(margin.decision.accepted).toBe(false);
  expect(margin.decision.reason).toBe("weak_rival");
  expect(margin.decision.rival?.index).toBe(4);
  const forbid = verify(c, scenes, { margin: 0, weak_rivals: "forbid", intended: 0 });
  expect(forbid.decision.accepted).toBe(false);
  expect(forbid.decision.reason).toBe("weak_rival");
});

test("a safe split names nobody: three red and one blue is a rule, two red two blue is not", () => {
  const strong = verify(c, [one("grapes", "red"), one("cherry", "red"), one("raspberry", "red"), one("blueberry", "blue")]);
  expect(strong.singled.some((s) => s.index === 3 && s.facet === "attr:colour" && s.strength === "strong")).toBe(true);
  const safe = verify(c, [one("grapes", "red"), one("cherry", "red"), one("raspberry", "blue"), one("blueberry", "blue")]);
  expect(safe.singled.some((s) => s.facet === "attr:colour")).toBe(false);
});

test("conditional rules: a rival that is a conditional argument costs at least the answer's cost plus the margin", () => {
  // red options 0-2 and blue options 3-5; "if red then small" singles out option 2, "if blue then large" singles out option 3
  const dictionary = referenceDictionary();
  // six recolourable symmetric pictograms of one kind (so that no concept argument interferes)
  const byConcept = new Map<string, string[]>();
  for (const [id, p] of Object.entries(dictionary.pictograms!)) if (p.recolourable && p.mirror_axes !== 0) byConcept.set(p.concepts[0]!, [...(byConcept.get(p.concepts[0]!) ?? []), id]);
  const pets = [...byConcept.values()].find((l) => l.length >= 6)!.slice(0, 6);
  expect(pets).toHaveLength(6);
  const attrs: [string, string][] = [["red", "small"], ["red", "small"], ["red", "large"], ["blue", "small"], ["blue", "large"], ["blue", "large"]];
  const scenes = pets.map((p, i) => one(p, attrs[i]![0], { size: attrs[i]![1] }));
  const r = verify(compiled({ tiers: ["T8"], options: [6], modes: ["PC"], skipProbe: true }), scenes, { tier: "T8" });
  expect(r.problems).toEqual([]);
  const cond = r.singled.filter((s) => s.strength === "conditional");
  expect(cond.some((s) => s.index === 2)).toBe(true);
  expect(cond.some((s) => s.index === 3)).toBe(true);
  expect(cond.every((s) => s.cost === 8)).toBe(true);
});

test("decision: conditional and weak rivals are weighed against the answer's cost plus the tier's margin", () => {
  const rule = { family: "category" as const, facet: "cat:thing", value: "food" };
  const cond = { family: "conditional" as const, facet: "cond", value: "1" };
  const base = { count: 5, hidden: [], gaps: [], rulesTested: 10, verifier: "1.0.0", problems: [] };
  const answer = { index: 0, rule, strength: "strong" as const, cost: 3, certain: true };
  const rival = (cost: number, strength: "weak" | "conditional") => ({ index: 1, rule: strength === "weak" ? rule : cond, strength, cost, certain: true });
  // conditional rival at 8: remote for margin 3 (8 >= 3 + 3) and for margin 5, near for margin 6
  expect(decide({ ...base, singled: [answer, rival(8, "conditional")] }, { margin: 5, weakRivals: "margin", intended: 0 }).accepted).toBe(true);
  const near = decide({ ...base, singled: [answer, rival(8, "conditional")] }, { margin: 6, weakRivals: "margin", intended: 0 });
  expect(near.accepted).toBe(false);
  expect(near.reason).toBe("conditional_rival");
  // weak rival at 5 vs margin 3: too near; forbid rejects every weak rival whatever its cost
  expect(decide({ ...base, singled: [answer, rival(5, "weak")] }, { margin: 3, weakRivals: "margin", intended: 0 }).reason).toBe("weak_rival");
  expect(decide({ ...base, singled: [answer, rival(50, "weak")] }, { margin: 3, weakRivals: "margin", intended: 0 }).accepted).toBe(true);
  expect(decide({ ...base, singled: [answer, rival(50, "weak")] }, { margin: 3, weakRivals: "forbid", intended: 0 }).reason).toBe("weak_rival");
  // without any strong rule nothing is accepted; two conditional answers of equal cost reject each other
  expect(decide({ ...base, singled: [rival(8, "weak")] }, { margin: 3, weakRivals: "margin" }).reason).toBe("no_answer");
  const twoCond = [{ ...rival(8, "conditional"), index: 0 }, rival(8, "conditional")];
  expect(decide({ ...base, singled: twoCond }, { margin: 1, weakRivals: "margin" }).reason).toBe("conditional_rival");
  // an answer that stands on a conditional rule is not made cheaper by weak arguments of its own: its cost is the conditional cost
  const weakAnswer = { index: 0, rule, strength: "weak" as const, cost: 6, certain: true };
  const condAnswer = { index: 0, rule: cond, strength: "conditional" as const, cost: 8, certain: true };
  const viaCond = decide({ ...base, singled: [weakAnswer, condAnswer, rival(8, "conditional")] }, { margin: 2, weakRivals: "margin", intended: 0 });
  expect(viaCond.answerCost).toBe(8);
  expect(viaCond.reason).toBe("conditional_rival");
  // unknown values: a strong rival that only a missing fact could create is rejected, a distant weak one is not
  const hiddenStrong = { index: 1, rule, strength: "strong" as const, cost: 4, certain: false };
  expect(decide({ ...base, singled: [answer], hidden: [hiddenStrong] }, { margin: 3, weakRivals: "margin", intended: 0 }).reason).toBe("unknown");
  expect(decide({ ...base, singled: [answer], hidden: [{ ...hiddenStrong, strength: "weak", cost: 9 }] }, { margin: 3, weakRivals: "margin", intended: 0 }).accepted).toBe(true);
});

test("unknown values count against the puzzle: a rival that missing facts could create is rejected as unknown", () => {
  const dict: Dictionary = referenceDictionary();
  dict.concepts!.hid_prop = { level: "basic", parents: [] };
  dict.concepts!.hid_on = { level: "sub", parents: ["hid_prop"] };
  dict.relations!.hid = { subject: "thing", object: "hid_prop", world: "open" };
  dict.labels.en!.hid_prop = "hidden property";
  dict.labels.en!.hid_on = "hidden on";
  dict.labels.de!.hid_prop = "verborgene Eigenschaft";
  dict.labels.de!.hid_on = "verborgen an";
  const scenes = [one("car", "red"), one("grapes", "blue"), one("cherry", "blue"), one("pineapple", "red")];
  const withFacts = (facts: [string, string, string, boolean][]): Dictionary => ({ ...dict, facts: [...dict.facts!, ...facts] });
  const build = (d: Dictionary) => {
    const x = compile(d, { scope: { tiers: ["T3"], options: [4], modes: ["P"] }, skipProbe: true });
    if (!x.ok) throw new Error(x.message);
    return x;
  };
  // without the facts the car is the one answer
  const base = verify(build(dict), scenes, { tier: "T3", intended: 0 });
  expect(base.decision.accepted).toBe(true);
  // fact says: all but the pineapple have it -> the pineapple is a second strong answer
  const full = verify(build(withFacts([["car", "hid", "hid_on", true], ["grapes", "hid", "hid_on", true], ["cherry", "hid", "hid_on", true], ["pineapple", "hid", "hid_on", false]])), scenes, { tier: "T3", intended: 0 });
  expect(full.decision.accepted).toBe(false);
  expect(full.decision.reason).toBe("strong_rival");
  expect(full.decision.rival?.index).toBe(3);
  // delete the fact that would reveal the rival: the pineapple's value is unknown -> rejected as unknown, never accepted
  const noFalse = verify(build(withFacts([["car", "hid", "hid_on", true], ["grapes", "hid", "hid_on", true], ["cherry", "hid", "hid_on", true]])), scenes, { tier: "T3", intended: 0 });
  expect(noFalse.decision.accepted).toBe(false);
  expect(noFalse.decision.reason).toBe("unknown");
  expect(noFalse.gaps.some((g) => g.facet === "rel:hid:hid_on" && g.options.includes(3))).toBe(true);
  // delete a fact of the majority instead
  const noTrue = verify(build(withFacts([["car", "hid", "hid_on", true], ["cherry", "hid", "hid_on", true], ["pineapple", "hid", "hid_on", false]])), scenes, { tier: "T3", intended: 0 });
  expect(noTrue.decision.accepted).toBe(false);
  expect(noTrue.decision.reason).toBe("unknown");
  // in a closed world the missing fact is simply false: the rival is known, not unknown
  const closed = { ...withFacts([["car", "hid", "hid_on", true], ["grapes", "hid", "hid_on", true], ["cherry", "hid", "hid_on", true]]) };
  closed.relations = { ...closed.relations!, hid: { subject: "thing", object: "hid_prop", world: "closed" } };
  const inClosed = verify(build(closed), scenes, { tier: "T3", intended: 0 });
  expect(inClosed.decision.reason).toBe("strong_rival");
  // contested facts are unknown too
  const contested = withFacts([["car", "hid", "hid_on", true], ["grapes", "hid", "hid_on", true], ["cherry", "hid", "hid_on", true]]);
  (contested.facts as unknown[]).push(["pineapple", "hid", "hid_on", "contested"]);
  const viaContested = verify(build(contested), scenes, { tier: "T3", intended: 0 });
  expect(viaContested.decision.reason).toBe("unknown");
});

test("verify also checks hand-made puzzles: 4 to 8 options, known glyphs, legal elements", () => {
  expect(verify(c, [one("apple"), one("pear"), one("car")]).problems.length).toBeGreaterThan(0);
  expect(verify(c, Array.from({ length: 9 }, () => one("apple"))).problems.length).toBeGreaterThan(0);
  expect(verify(c, [one("nonsense"), one("pear"), one("car"), one("lemon")]).problems.join()).toContain("unknown glyph");
  expect(verify(c, [one("apple", "blue"), one("pear"), one("car"), one("lemon")]).problems.join()).toContain("cannot be recoloured");
  const tooMany: Scene = { arrangement: "row", elements: Array.from({ length: 10 }, () => ({ glyph: "circle" })) };
  expect(verify(c, [tooMany, one("circle"), one("circle"), one("circle")]).problems.join()).toContain("1-9 elements");
  expect(verify(c, [one("apple"), one("pear"), one("car"), one("lemon")]).problems).toEqual([]);
});

test("the verifier is a separate code path: it imports nothing from the generator", async () => {
  const text = await Bun.file(new URL("../src/oddone-engine/verify.ts", import.meta.url)).text();
  const imports = [...text.matchAll(/from "([^"]+)"/g)].map((m) => m[1]!);
  expect(imports.some((i) => i.includes("generate"))).toBe(false);
  const cond = await Bun.file(new URL("../src/oddone-engine/families/conditional.ts", import.meta.url)).text();
  expect([...cond.matchAll(/from "([^"]+)"/g)].some((m) => m[1]!.includes("generate"))).toBe(false);
});

test("an option with several pictures is also read as 'at least one of them belongs': all but one show a farm animal", () => {
  const row = (...glyphs: string[]): Scene => ({ arrangement: "row", elements: glyphs.map((glyph) => ({ glyph })) });
  // goat, pig, horse are farm animals; dandelion and mushroom are not (and neither is the fish)
  const scenes = [row("ant", "goat"), row("dandelion", "mushroom"), row("bench", "pig"), row("dog", "horse")];
  const r = verify(c, scenes, { tier: "T3" });
  expect(r.problems).toEqual([]);
  const rival = r.singled.find((s) => s.index === 1 && s.facet === "has:farm_animal");
  expect(rival?.strength).toBe("strong");
  expect(r.decision.accepted).toBe(false);
  // the other direction ("only one shows a farm animal") names nobody on its own
  const lone = [row("ant", "goat"), row("dandelion", "mushroom"), row("bench", "wardrobe"), row("dog", "cat")];
  expect(verify(c, lone, { tier: "T3" }).singled.some((s) => s.facet === "has:farm_animal")).toBe(false);
});

test("mixed options are one value of a leaf concept: three options that each mix birds and others, one with only birds", () => {
  const row = (...glyphs: string[]): Scene => ({ arrangement: "row", elements: glyphs.map((glyph) => ({ glyph })) });
  const scenes = [row("duck", "eagle"), row("bee", "flamingo"), row("chick", "elephant"), row("butterfly", "robin")];
  const r = verify(c, scenes, { tier: "T3" });
  expect(r.singled.find((s) => s.index === 0 && s.facet === "cat:bird")?.strength).toBe("strong");
  expect(r.decision.accepted).toBe(false);
});
