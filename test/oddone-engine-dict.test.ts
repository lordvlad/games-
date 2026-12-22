import { expect, test } from "bun:test";
import type { Lang } from "../src/core/i18n";
import { dict, pictureRelations, picturesOf, POS, tagLabel } from "../src/dict";
import { colourPairOk, compile, describeOption, isEngineError, verify, type Mode } from "../src/oddone-engine";
import { measureSymmetry } from "../src/oddone-engine/outline";
import { buildEngineDictionary, contrastOnWhite, FAMILIARITY, FRAME_SHAPES, kindOf, WORD_MIN_CONTRAST, type DictKind } from "../src/games/oddone/engine-dict";
import { enginesFor, makePuzzle, readinessKey, type Engines } from "../src/games/oddone/engine";
import { LEVELS, levelFor, usedCombinations, type Slot } from "../src/games/oddone/levels";
import { COLOURS, SHAPES } from "../src/games/oddone/palette";
import { DICTIONARY_HASH, READINESS } from "../src/games/oddone/readiness";
import { BANDS } from "../src/core/types";

const LANGS: Lang[] = ["en", "de"];

/** Seeds per slot in the generation test: 25 keeps the default run short, `ODD_SEEDS=200` is the full pass (about two minutes). */
const SEEDS = Number(process.env.ODD_SEEDS ?? 25);

function counter(seed: number) {
  let s = seed;
  return () => (s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff);
}

// ---- the picture table and the relations -------------------------------------------------------------------------------------

test("pictures: one emoji and one English name per picture, every category is a tag of the tree, colours are palette ids, in both languages", () => {
  const palette = new Set(COLOURS.map(c => c.id));
  for (const lang of LANGS) {
    const d = dict(lang);
    const ps = picturesOf(d);
    expect(ps.length, lang).toBeGreaterThanOrEqual(190);
    expect(new Set(ps.map(p => p.emoji)).size).toBe(ps.length);
    expect(new Set(ps.map(p => p.id)).size).toBe(ps.length);
    expect(new Set(ps.map(p => p.label)).size, `${lang} labels`).toBe(ps.length);
    for (const p of ps) {
      expect(d.tags[p.category]?.name, p.id).toBeTruthy();
      for (const c of p.colours) expect(palette.has(c), `${p.id} ${c}`).toBe(true);
      expect(p.label, p.id).toMatch(/^[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß -]*$/);
      if (lang === "de") expect(p.label[0], p.id).toBe(p.label[0]!.toUpperCase());
      // a name that is a picture word of the dictionary carries the same emoji
      if (p.word >= 0 && d.pic.has(p.word)) expect(d.pic.get(p.word), `${lang} ${p.id}`).toBe(p.emoji);
      if (p.word >= 0) expect(POS[d.pos[p.word] as number]).toBe("n");
    }
    // most pictures are words of the dictionary (their tier gives the familiarity)
    expect(ps.filter(p => p.word >= 0).length / ps.length, lang).toBeGreaterThan(0.5);
  }
});

test("pictures: every tag a picture's word has in tags.ts nests with the picture's category (no picture is in two disjoint concepts)", () => {
  for (const lang of LANGS) {
    const { conflicts, dictionary } = buildEngineDictionary(lang, "pictures");
    expect(conflicts, lang).toEqual([]);
    expect(Object.keys(dictionary.pictograms ?? {}).length, lang).toBe(picturesOf(dict(lang)).length);
  }
});

test("tag labels exist for every tag and group the pictures use", () => {
  for (const lang of LANGS) {
    const d = dict(lang);
    const c = buildEngineDictionary(lang, "pictures").dictionary;
    const labels = c.labels[lang] as Record<string, string>;
    for (const id of Object.keys(c.concepts ?? {})) expect(labels[id], `${lang} ${id}`).toBeTruthy();
    for (const id of Object.keys(c.concepts ?? {})) if (id.startsWith("k.") && d.tagByName.has(id.slice(2))) expect(labels[id]).toBe(tagLabel(d, d.tagByName.get(id.slice(2)) as number));
  }
});

test("relations: every picture of a fact is in the picture table, every object has facts, the labels exist in both languages", () => {
  const ids = new Set(picturesOf(dict("en")).map(p => p.id));
  const rels = pictureRelations();
  expect(rels.length).toBeGreaterThan(0);
  for (const r of rels) {
    expect(r.label.en && r.label.de).toBeTruthy();
    expect(r.objects.length).toBeGreaterThanOrEqual(3);
    for (const o of r.objects) {
      expect(o.label.en && o.label.de).toBeTruthy();
      const trues = [...o.facts.values()].filter(v => v === true).length;
      expect(trues, `${r.id}.${o.id}`).toBeGreaterThanOrEqual(6);
      for (const id of o.facts.keys()) expect(ids.has(id), `${r.id}.${o.id}: ${id}`).toBe(true);
    }
  }
});

// ---- the engine dictionary ---------------------------------------------------------------------------------------------------

test("palette: at least ten colours in all three families, every pair far apart for normal and colour-blind vision; shapes measured, several without any symmetry", () => {
  expect(COLOURS.length).toBeGreaterThanOrEqual(10);
  expect(new Set(COLOURS.map(c => c.family))).toEqual(new Set(["warm", "cool", "neutral"]));
  for (const a of COLOURS) for (const b of COLOURS) if (a.id < b.id) expect(colourPairOk(a.hex, b.hex, 20, 10), `${a.id}/${b.id}`).toBe(true);
  expect(SHAPES.length).toBeGreaterThanOrEqual(20);
  const chiral = SHAPES.filter(s => {
    const m = measureSymmetry(s.outline.startsWith("poly:") ? s.outline : `builtin:${s.outline}`);
    return m !== null && m.rotation_order === 1 && m.mirror_axes === 0;
  });
  expect(chiral.length).toBeGreaterThanOrEqual(7);
  // the first game's set is all there
  for (const id of ["circle", "star", "triangle", "square", "pentagon", "hexagon"]) expect(SHAPES.some(s => s.id === id)).toBe(true);
});

test("the engine dictionary compiles in both languages and keeps the shape of the word dictionary: concepts are the tag tree, facts only name existing pictograms", () => {
  for (const lang of LANGS) {
    const { dictionary } = buildEngineDictionary(lang, "pictures");
    expect(dictionary.meta.locales).toEqual([lang]);
    // pictures are framed by compact shapes only; figures have every shape and no pictures
    expect(Object.keys(dictionary.shapes ?? {}).sort()).toEqual(FRAME_SHAPES.map(id => `s.${id}`).sort());
    const figures = buildEngineDictionary(lang, "figures").dictionary;
    expect(Object.keys(figures.shapes ?? {}).length).toBe(SHAPES.length);
    expect(figures.pictograms).toBeUndefined();
    const pics = dictionary.pictograms as NonNullable<typeof dictionary.pictograms>;
    const concepts = dictionary.concepts as NonNullable<typeof dictionary.concepts>;
    for (const p of Object.values(pics)) {
      expect(p.concepts.length).toBe(1);
      expect(concepts[p.concepts[0] as string], lang).toBeTruthy();
      expect(p.familiarity).toBeGreaterThan(0.5);
      expect(p.recolourable).toBe(true);
    }
    // the groups of the tag tree are the super concepts, the tags under them basic, the tags under tags sub
    for (const [id, c] of Object.entries(concepts)) {
      if (id === "k.thing" || id.startsWith("k.found_in")) continue;
      if (c.parents[0] === "k.thing") expect(c.level, id).toBe("super");
    }
    for (const f of dictionary.facts ?? []) expect(pics[f[0]], `${lang} ${f[0]}`).toBeTruthy();
    // familiarity follows the word's tier
    const word = Object.values(pics).filter(p => Object.values(FAMILIARITY).includes(p.familiarity));
    expect(word.length).toBeGreaterThan(100);
    expect(enginesFor(lang, [{ tier: "T3", n: 5, mode: "P", w: 1 }, { tier: "T3", n: 5, mode: "CS", w: 1 }]).of("P").ok).toBe(true);
  }
});

test("readiness table: made for exactly this dictionary content, every slot of every level is Ready with at least 95 % probe success and 90 % distinct puzzles", () => {
  for (const lang of LANGS) {
    for (const kind of ["pictures", "figures", "words"] as DictKind[]) {
      const c = compile(buildEngineDictionary(lang, kind).dictionary, { skipProbe: true, scope: { tiers: ["T3"], options: [5], modes: [kind === "pictures" ? "P" : kind === "words" ? "W" : "S"] } });
      expect(c.ok).toBe(true);
      expect(DICTIONARY_HASH[lang][kind], `${lang} ${kind}: data changed, run bun scripts/oddone-dict-report.ts --write`).toBe(c.ok ? c.hash : "");
    }
    for (const u of usedCombinations()) {
      const r = READINESS[lang][readinessKey(u.tier, u.n, u.mode)];
      const name = `${lang} ${u.tier} n=${u.n} ${u.mode}`;
      expect(r, name).toBeTruthy();
      if (!r) continue;
      expect(r.status, `${name} ${r.findings?.join(" ")}`).toBe("Ready");
      expect(r.trials).toBe(200);
      expect(r.success, name).toBeGreaterThanOrEqual(190);
      expect(r.distinct, name).toBeGreaterThanOrEqual(180);
      expect(r.families.length, name).toBeGreaterThan(0);
      // no pictogram, and no frame shape, is in more than half of the probe's puzzles (the colour/shape pools of S and CS are small by nature)
      if (u.mode === "P" || u.mode === "PC" || u.mode.includes("W")) expect(r.reuse, name).toBeLessThan(0.25);
      else if (u.mode.includes("P")) expect(r.reuse, name).toBeLessThan(0.6);
    }
  }
});

// ---- the words dictionary -------------------------------------------------------------------------------------------------------

test("words: every tagged word is a text glyph of its part of speech, tags are its concepts, no word is left out, colours stay readable, labels exist for every group and tag", () => {
  for (const lang of LANGS) {
    const d = dict(lang);
    const { dictionary, conflicts } = buildEngineDictionary(lang, "words");
    expect(conflicts, lang).toEqual([]);
    expect(dictionary.policy?.words).toBe(true);
    const pics = dictionary.pictograms as NonNullable<typeof dictionary.pictograms>;
    const concepts = dictionary.concepts as NonNullable<typeof dictionary.concepts>;
    const labels = dictionary.labels[lang] as Record<string, string>;
    const tagged = [...d.tagsOf.keys()].filter(id => POS[d.pos[id] as number] !== "o");
    expect(Object.keys(pics).length, lang).toBe(tagged.length);
    for (const [id, p] of Object.entries(pics)) {
      expect(p.word?.pos, id).toMatch(/^[nav]$/);
      expect(p.concepts.length).toBe(1);
      expect(concepts[p.concepts[0] as string], id).toBeTruthy();
      expect(Object.values(FAMILIARITY)).toContain(p.familiarity);
      if (lang === "de") expect(labels[id]?.[0] === labels[id]?.[0]?.toUpperCase(), id).toBe(p.word?.pos === "n");
      else expect(labels[id], id).toBe(labels[id]?.toLowerCase());
    }
    for (const id of Object.keys(concepts)) expect(labels[id], `${lang} ${id}`).toBeTruthy();
    // every tag and group with words has an explicit on-screen label of its own (the tag's name is no label)
    for (const id of Object.keys(concepts)) {
      const tag = d.tagByName.get(id.slice(2));
      if (tag !== undefined && d.tags[tag]?.abstract && id !== "k.weather") expect(labels[id], id).not.toBe(id.slice(2));
    }
    for (const c of Object.values(dictionary.colours ?? {})) expect(contrastOnWhite(c.hex)).toBeGreaterThanOrEqual(WORD_MIN_CONTRAST);
    expect(Object.keys(dictionary.colours ?? {}).length).toBeGreaterThanOrEqual(6);
    expect(dictionary.shapes).toBeUndefined();
  }
});

test("words: T1 and T2 never ask for words, the youngest band never meets them, every word slot of the ladder is a word mode from T3 on", () => {
  const slots = LEVELS.flatMap(l => l.slots).filter(s => s.mode.includes("W"));
  expect(slots.length).toBeGreaterThan(8);
  for (const s of slots) expect(Number(s.tier.slice(1))).toBeGreaterThanOrEqual(3);
  for (const l of LEVELS) for (const s of levelFor(l, "tiny").slots) expect(s.mode.includes("W")).toBe(false);
  expect(Math.min(...LEVELS.filter(l => l.slots.some(s => s.mode.includes("W"))).map(l => l.level))).toBe(4);
  expect(kindOf("W")).toBe("words");
  expect(kindOf("WC")).toBe("words");
});

test("words: puzzles of both languages carry the group names of the dictionary, one part of speech, and read as word puzzles", () => {
  for (const lang of LANGS) {
    const d = dict(lang);
    const sl: Slot = { tier: "T4", n: 6, mode: "W", w: 1 };
    const engines = enginesFor(lang, [sl]);
    const pos = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const p = makePuzzle(lang, engines, sl, counter(300 + i * 13), []);
      const labelOf = (g: string) => (engines.of("W").dict.labels[lang] as Record<string, string>)[g] as string;
      const words = p.options.flatMap(o => o.elements.map(e => e.glyph));
      expect(new Set(words.map(g => g.slice(g.lastIndexOf(".") + 1))).size).toBe(1);
      pos.add(words[0]!.slice(words[0]!.lastIndexOf(".") + 1));
      expect(p.explanation).toContain(labelOf(p.options[p.answer_index]!.elements[0]!.glyph));
      expect(p.explanation).toMatch(lang === "de" ? /Wörter/ : /words/);
    }
    expect(d.size).toBeGreaterThan(0);
    expect(pos.size, lang).toBeGreaterThan(1);
  }
});

// ---- puzzles -----------------------------------------------------------------------------------------------------------------

function check(engines: Engines, lang: Lang, sl: Slot, i: number) {
  const p = makePuzzle(lang, engines, sl, counter(1000 * (i + 1) + sl.n), []);
  expect(p.tier).toBe(sl.tier);
  expect(p.mode).toBe(sl.mode);
  expect(p.option_count).toBe(sl.n);
  expect(p.options.length).toBe(sl.n);
  expect(p.answer_index).toBeGreaterThanOrEqual(0);
  expect(p.answer_index).toBeLessThan(sl.n);
  expect(p.explanation.length).toBeGreaterThan(10);
  expect(p.explanation).not.toMatch(/[{}]|undefined|NaN|\[object/);
  expect(p.provenance.dictionary).toBe(engines.of(sl.mode).id);
  return p;
}

test(`every slot a level uses makes puzzles in both languages (${SEEDS} seeds each): the right number of options, one answer, a clean explanation`, () => {
  const t0 = performance.now();
  const seen = new Set<string>();
  let made = 0;
  for (const lang of LANGS) {
    for (const band of BANDS) {
      for (const lvl of LEVELS) {
        const cfg = levelFor(lvl, band);
        const engines = enginesFor(lang, cfg.slots);
        for (const sl of cfg.slots) {
          // the same slot reached by another band is only run once
          const key = `${lang}|${sl.tier}|${sl.n}|${sl.mode}`;
          if (seen.has(key)) continue;
          seen.add(key);
          for (let i = 0; i < SEEDS; i++) {
            check(engines, lang, sl, i);
            made++;
          }
        }
      }
    }
  }
  expect(made).toBeGreaterThanOrEqual(usedCombinations().length * LANGS.length * SEEDS);
  console.log(`oddone: ${made} puzzles in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}, 600_000);

test("a puzzle is proved unique by the independent verifier, answers are spread over the positions, a round does not repeat a puzzle", () => {
  for (const lang of LANGS) {
    const sl: Slot = { tier: "T3", n: 5, mode: "PC", w: 1 };
    const engines = enginesFor(lang, [sl]);
    const c = engines.of(sl.mode);
    const at = Array<number>(sl.n).fill(0);
    const shown: string[] = [];
    for (let i = 0; i < 60; i++) {
      const p = makePuzzle(lang, engines, sl, counter(77 + i * 31), shown);
      expect(shown.includes(p.fingerprint)).toBe(false);
      shown.push(p.fingerprint);
      at[p.answer_index] = (at[p.answer_index] as number) + 1;
      const v = verify(c, p.options, { tier: p.tier, intended: p.answer_index });
      expect(v.decision.accepted, `${lang} ${p.id}`).toBe(true);
      expect(v.decision.answer).toBe(p.answer_index);
    }
    for (const n of at) expect(n).toBeGreaterThan(3);
  }
});

test("option descriptions are neutral and in the player's language: they name what is shown, never the rule", () => {
  for (const lang of LANGS) {
    const sl: Slot = { tier: "T4", n: 6, mode: "PCS", w: 1 };
    const engines = enginesFor(lang, [sl]);
    const c = engines.of(sl.mode);
    for (let i = 0; i < 20; i++) {
      const p = makePuzzle(lang, engines, sl, counter(5 + i), []);
      const d = p.options.map(o => describeOption(c, o, lang));
      for (const text of d) {
        expect(text.length).toBeGreaterThan(2);
        expect(text).not.toMatch(/odd|different|anders|ungerade Option|[{}]|undefined/i);
      }
      expect(new Set(d).size).toBeGreaterThan(1);
    }
  }
});

test("explanations: every language has its own words and no empty or untranslated template", () => {
  for (const lang of LANGS) {
    const seen = new Set<string>();
    for (const lvl of LEVELS) {
      const cfg = levelFor(lvl, "kid");
      const engines = enginesFor(lang, cfg.slots);
      for (const sl of cfg.slots) {
        for (let i = 0; i < 4; i++) {
          const p = makePuzzle(lang, engines, sl, counter(900 + i * 7), []);
          seen.add(p.explanation);
          if (lang === "de") expect(p.explanation, p.explanation).not.toMatch(/\bthe others\b|\bthis one\b/i);
          else expect(p.explanation, p.explanation).not.toMatch(/\b(die anderen|dieses|alle anderen)\b/i);
        }
      }
    }
    expect(seen.size, lang).toBeGreaterThan(15);
  }
}, 120_000);

test("generation errors are typed, never thrown: an unknown tier is refused by the engine", () => {
  const engines = enginesFor("en", [{ tier: "T2", n: 4, mode: "P", w: 1 }]);
  expect(isEngineError({ error: "REQUEST_INVALID", message: "x" })).toBe(true);
  expect(() => makePuzzle("en", engines, { tier: "T9", n: 4, mode: "P" as Mode, w: 1 }, counter(1), [])).toThrow(/no T9 puzzle/);
  expect(kindOf("S")).toBe("figures");
  expect(kindOf("PCS")).toBe("pictures");
});
