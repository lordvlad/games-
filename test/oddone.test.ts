import { expect, test } from "bun:test";
import { EMOJI_CATS } from "../src/games/oddone/emoji";
import { buildRound, buildSet, kindSchedule, layoutGrid, LEVELS, MAX_LEVEL, parSeconds, QUESTIONS, roundScore, START_LEVELS, starsForRound, tilePos, type SetQuestion } from "../src/games/oddone/logic";
import {
  applyG, buildPattern, classes, figureDiff, fillsFor, hasMirrorSymmetry, inFill, inv, MIN_DIFF, outlineHas, PALETTE, pose, regions, SHAPES, SIZES, SLOT, stabilizer,
  type FillId, type G, type Group, type Pt, type ShapeId, type Tile, type Variant,
} from "../src/games/oddone/patterns";
import { AMBIGUOUS, WORD_CATS, wordCats } from "../src/games/oddone/wordlist";
import type { Lang } from "../src/core/i18n";

const LANGS: Lang[] = ["en", "de"];
const strip = (s: string) => s.replace(/\uFE0F/g, "");

/** Deterministic random numbers, so a failing case can be replayed. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ---- category tables --------------------------------------------------------------------------------------------------------

test("emoji: every emoji sits in exactly one category, categories are big enough and every group offers siblings or far partners", () => {
  const seen = new Map<string, string>();
  for (const c of EMOJI_CATS) {
    expect(c.items.length, c.id).toBeGreaterThanOrEqual(4);
    expect(new Set(c.items).size, c.id).toBe(c.items.length);
    for (const e of c.items) {
      expect(seen.get(strip(e)), `${e} in ${c.id} and ${seen.get(strip(e))}`).toBeUndefined();
      seen.set(strip(e), c.id);
    }
  }
  expect(new Set(EMOJI_CATS.map(c => c.id)).size).toBe(EMOJI_CATS.length);
  const groups = new Set(EMOJI_CATS.map(c => c.group));
  expect(groups.size).toBeGreaterThanOrEqual(6);
  const easy = EMOJI_CATS.filter(c => c.easy);
  expect(new Set(easy.map(c => c.group)).size).toBeGreaterThanOrEqual(5);
});

test("words: one category per word and language, none of the ambiguous ones, clean spelling, same categories in both languages", () => {
  for (const lang of LANGS) {
    const owner = new Map<string, string>();
    for (const c of WORD_CATS) {
      expect(c[lang].length, `${lang} ${c.id}`).toBeGreaterThanOrEqual(5);
      for (const word of c[lang]) {
        const key = word.toLowerCase();
        expect(word, `${lang} ${word}`).toMatch(/^[A-Za-zÄÖÜäöüß]{2,13}$/);
        expect(owner.get(key), `${lang} "${word}" in ${c.id} and ${owner.get(key)}`).toBeUndefined();
        owner.set(key, c.id);
        expect(AMBIGUOUS[lang], `${lang} ${word}`).not.toContain(key);
      }
    }
  }
  expect(WORD_CATS.filter(c => !c.abstract).length).toBeGreaterThanOrEqual(15);
  expect(WORD_CATS.filter(c => c.abstract).length).toBeGreaterThanOrEqual(12);
});

test("words: a German category is written in lower case exactly when it is flagged (adjectives, verbs), so capitals never give the odd one away", () => {
  for (const c of WORD_CATS)
    for (const word of c.de) expect(word[0] === word[0].toLowerCase(), `${c.id} ${word}`).toBe(!!c.lower);
  // there are far pairs among both kinds in German at every relation we use
  for (const lower of [true, false]) {
    const cats = wordCats("de").filter(c => c.abstract && c.lower === lower);
    expect(new Set(cats.map(c => c.group)).size, `lower=${lower}`).toBeGreaterThanOrEqual(3);
  }
});

// ---- set questions (emoji, words) -------------------------------------------------------------------------------------------

const idOf = (cats: { id: string; items: string[] }[]) => new Map(cats.flatMap(c => c.items.map(i => [strip(i).toLowerCase(), c.id] as const)));

function checkSet(q: SetQuestion, n: number, lang: Lang, rels: Set<string>) {
  const cats = q.kind === "emoji" ? EMOJI_CATS : wordCats(lang);
  const owner = idOf(cats);
  const byId = new Map(cats.map(c => [c.id, c]));
  expect(q.items.length).toBe(n);
  expect(new Set(q.items).size).toBe(n);
  // every item is in exactly the category claimed: the odd one in `minor`, all others in `major`
  q.items.forEach((item, i) => expect(owner.get(strip(item).toLowerCase()), item).toBe(i === q.odd ? q.minor : q.major));
  expect(q.major).not.toBe(q.minor);
  const rel = byId.get(q.major)!.group === byId.get(q.minor)!.group ? "close" : "far";
  expect(rels.has(`${q.kind}:${rel}`), `${q.kind} ${rel} at this level`).toBe(true);
  if (lang === "de" && q.kind === "word") {
    const first = q.items.map(x => x[0] === x[0].toLowerCase());
    expect(new Set(first).size, q.items.join()).toBe(1);
  }
}

test("every level: exactly one odd item, the odd one is in no majority category, the relation matches the level, positions are spread evenly", () => {
  for (const cfg of LEVELS)
    for (const lang of LANGS) {
      const rels = new Set(cfg.mix.flatMap(m => (m.kind === "pattern" ? [] : [`${m.kind}:${m.rel}`])));
      const rng = seeded(cfg.level * 7919 + (lang === "de" ? 1 : 0));
      const at = Array<number>(cfg.n).fill(0);
      let count = 0;
      for (let r = 0; r < 125; r++) {
        const round = buildRound(cfg, lang, rng);
        expect(round.length).toBe(QUESTIONS);
        for (const q of round) {
          expect(q.odd).toBeGreaterThanOrEqual(0);
          expect(q.odd).toBeLessThan(cfg.n);
          at[q.odd]++;
          count++;
          if (q.kind !== "pattern") checkSet(q, cfg.n, lang, rels);
          else expect(q.tiles.length).toBe(cfg.n);
        }
      }
      expect(count).toBe(1000);
      for (const c of at) {
        expect(c / (count / cfg.n), `L${cfg.level} ${lang} positions ${at}`).toBeGreaterThan(0.75);
        expect(c / (count / cfg.n), `L${cfg.level} ${lang} positions ${at}`).toBeLessThan(1.25);
      }
    }
});

test("easy level 1 uses only categories a small child knows, far apart", () => {
  const easy = new Set(EMOJI_CATS.filter(c => c.easy).map(c => c.id));
  const byId = new Map(EMOJI_CATS.map(c => [c.id, c]));
  for (let i = 0; i < 300; i++) {
    for (const q of buildRound(LEVELS[0], "en")) {
      if (q.kind === "pattern") expect(["color", "size"]).toContain(q.broke); // plain figures: the odd one is another colour or size
      else {
        expect(easy.has(q.major) && easy.has(q.minor)).toBe(true);
        expect(byId.get(q.major)!.group).not.toBe(byId.get(q.minor)!.group);
      }
    }
  }
});

test("a round does not repeat a category pair or a picture when the tables allow", () => {
  for (const lvl of [2, 4, 6, 9]) {
    const rng = seeded(lvl);
    for (let r = 0; r < 60; r++) {
      const round = buildRound(LEVELS[lvl - 1], "en", rng).filter((q): q is SetQuestion => q.kind !== "pattern");
      const items = round.flatMap(q => q.items);
      expect(new Set(items).size, `L${lvl}`).toBe(items.length);
    }
  }
});

test("buildSet fails loudly when a relation has no categories", () => {
  expect(() => buildSet("emoji", EMOJI_CATS.filter(c => c.group === "animals"), "far", 3)).toThrow();
});

test("the mix of a level fills the round exactly and follows the weights", () => {
  for (const cfg of LEVELS) {
    const sched = kindSchedule(cfg, seeded(cfg.level));
    expect(sched.length).toBe(QUESTIONS);
    const total = cfg.mix.reduce((s, m) => s + m.weight, 0);
    for (const m of cfg.mix) {
      const got = sched.filter(s => s === m).length;
      expect(Math.abs(got - (m.weight / total) * QUESTIONS)).toBeLessThan(1);
    }
  }
});

test("level table: ten levels, more items and more kinds as it rises, plain figures in levels 1-2, words from level 5", () => {
  expect(LEVELS.length).toBe(10);
  expect(MAX_LEVEL).toBe(10);
  LEVELS.forEach((l, i) => {
    expect(l.level).toBe(i + 1);
    if (i) expect(l.n).toBeGreaterThanOrEqual(LEVELS[i - 1].n);
    const kinds = new Set(l.mix.map(m => m.kind));
    if (l.level <= 2) expect(kinds).toEqual(new Set(["emoji", "pattern"]));
    else if (l.level < 5) expect(kinds).toEqual(new Set(["emoji"]));
    else expect(kinds.has("word") && kinds.has("pattern")).toBe(true);
    // plain flat figures (solid fill) only where little ones play
    for (const m of l.mix) if (m.kind === "pattern") expect(m.variants.some(v => v.fills.length === 1 && v.fills[0] === "solid")).toBe(l.level <= 2);
  });
  expect(LEVELS[0].n).toBe(3);
  expect(LEVELS[9].n).toBe(6);
  for (const v of Object.values(START_LEVELS)) {
    expect(v).toBeGreaterThanOrEqual(1);
    expect(v).toBeLessThanOrEqual(MAX_LEVEL);
  }
  expect(START_LEVELS.tiny).toBe(1);
});

// ---- stars ------------------------------------------------------------------------------------------------------------------

test("stars: first-try accuracy decides, pace only takes a third star from very slow rounds", () => {
  const par = 40;
  expect(starsForRound(8, 8, 30, par)).toBe(3);
  expect(starsForRound(8, 8, 80, par)).toBe(3);
  expect(starsForRound(8, 8, 400, par)).toBe(2);
  expect(starsForRound(7, 8, par, par)).toBe(3);
  expect(starsForRound(6, 8, par, par)).toBe(3);
  expect(starsForRound(4, 8, par, par)).toBe(2);
  expect(starsForRound(2, 8, par, par)).toBe(1);
  expect(starsForRound(0, 8, par, par)).toBe(1);
  expect(roundScore(8, 8, 1, par)).toBeCloseTo(1, 5);
});

test("par time grows with the kind of question and with younger age bands", () => {
  const cfg = LEVELS[6];
  const qs = buildRound(cfg, "en", seeded(5));
  expect(parSeconds(cfg, qs, "tiny")).toBeGreaterThan(parSeconds(cfg, qs, "kid"));
  expect(parSeconds(cfg, qs, "kid")).toBeGreaterThan(parSeconds(cfg, qs, "adult"));
  expect(parSeconds(LEVELS[9], buildRound(LEVELS[9], "en", seeded(5)), "adult")).toBeGreaterThan(parSeconds(LEVELS[0], buildRound(LEVELS[0], "en", seeded(5)), "adult"));
});

// ---- layout -----------------------------------------------------------------------------------------------------------------

test("layout: all tiles fit the box without overlapping, in portrait and landscape", () => {
  for (const [w, h] of [[360, 520], [390, 560], [820, 330], [900, 600], [300, 300], [1000, 250]])
    for (const n of [3, 4, 5, 6])
      for (const aspect of [1, 1.7]) {
        const l = layoutGrid(w, h, n, aspect);
        const rects = Array.from({ length: n }, (_, i) => ({ ...tilePos(l, i, n), w: l.cw, h: l.ch }));
        for (const [i, r] of rects.entries()) {
          expect(r.x, `${w}x${h} n${n}`).toBeGreaterThanOrEqual(-0.5);
          expect(r.y).toBeGreaterThanOrEqual(-0.5);
          expect(r.x + r.w).toBeLessThanOrEqual(w + 0.5);
          expect(r.y + r.h).toBeLessThanOrEqual(h + 0.5);
          for (const o of rects.slice(i + 1)) expect(r.x + r.w <= o.x + 0.5 || o.x + o.w <= r.x + 0.5 || r.y + r.h <= o.y + 0.5 || o.y + o.h <= r.y + 0.5).toBe(true);
        }
        expect(l.cw).toBeGreaterThan(60);
      }
});

// ---- patterns: geometry ----------------------------------------------------------------------------------------------------

const POLY_SHAPES: ShapeId[] = ["triangle", "square", "pentagon", "hexagon"];

/** Fixed pseudo-random sample points, independent of the grid the stabiliser uses. */
const PROBES: Pt[] = (() => {
  const r = seeded(99);
  return Array.from({ length: 1500 }, () => [(r() - 0.5) * 2.5, (r() - 0.5) * 2.5] as Pt);
})();

/** What a point of the plane is in a tile, ignoring size and colour: 0 nothing, 1 outline interior, 3 interior and fill. -1 near an edge. */
function code(t: Tile, p: Pt): number {
  const p0 = applyG({ a: 0, th: -t.alpha }, p);
  const o = outlineHas(t.shape, p0);
  const f = inFill(regions(t.shape, t.fill), applyG(inv({ a: t.m, th: t.k * SLOT(t.shape) }), p0));
  if (o === -1 || f === -1) return -1;
  return o + 2 * f;
}

/** Does moving figure b by some allowed movement of the plane give figure a? (brute force over every whole degree) */
function congruent(a: Tile, b: Tile, group: Group): boolean {
  const mirrors: (0 | 1)[] = group === "any" ? [0, 1] : [0];
  const turns = group === "none" ? [0] : Array.from({ length: 360 }, (_, i) => i);
  for (const m of mirrors)
    for (const th of turns) {
      const g = { a: m, th } as G;
      if (PROBES.every(p => { const x = code(a, p); const y = code(b, applyG(g, p)); return x === -1 || y === -1 || x === y; })) return true;
    }
  return false;
}

const tile = (shape: ShapeId, fill: FillId, over: Partial<Tile> = {}): Tile => ({ shape, fill, m: 0, alpha: 0, k: 0, color: 0, size: 0.72, line: 0, marks: 0, ...over });

test("fills: no two fills of a shape are the same figure under any turn or mirror", () => {
  for (const shape of POLY_SHAPES) {
    const fills = fillsFor(shape);
    for (const [i, a] of fills.entries()) for (const b of fills.slice(i + 1)) expect(congruent(tile(shape, a), tile(shape, b), "any"), `${shape} ${a} vs ${b}`).toBe(false);
  }
});

test("stabilisers: corners, slices and bands are mirror symmetric, skewed corners, half wedges and diagonals are not, centred fills keep everything", () => {
  for (const shape of POLY_SHAPES) {
    for (const f of ["corner", "slice", "band"] as FillId[]) {
      const s = stabilizer(shape, f);
      expect(s.full).toBe(false);
      expect(s.elems.length, `${shape} ${f}`).toBe(2);
      expect(hasMirrorSymmetry(shape, f)).toBe(true);
    }
    for (const f of ["skewCorner", "halfWedge", "diag"] as FillId[]) {
      expect(stabilizer(shape, f).elems, `${shape} ${f}`).toEqual([{ a: 0, th: 0 }]);
      expect(hasMirrorSymmetry(shape, f)).toBe(false);
    }
    for (const f of ["inner", "innerTurn", "solid", "none"] as FillId[]) expect(stabilizer(shape, f).full).toBe(true);
  }
});

test("stabilisers agree with brute force: the symmetries are exactly the turns and reflections that keep the picture", () => {
  for (const shape of POLY_SHAPES)
    for (const f of fillsFor(shape)) {
      const n = SHAPES[shape].n;
      const s = stabilizer(shape, f);
      for (const a of [0, 1] as const)
        for (let j = 0; j < n; j++) {
          const th = (360 * j) / n;
          const keeps = congruent(tile(shape, f, { m: a, k: j, alpha: 0 }), tile(shape, f), "none") ; // pose of the moved figure vs. the original, no extra movement
          const listed = s.full || s.elems.some(e => e.a === a && e.th === th);
          expect(listed, `${shape} ${f} a${a} th${th}`).toBe(keeps);
        }
    }
});

// ---- patterns: generator ----------------------------------------------------------------------------------------------------

const patternVariants = LEVELS.flatMap(l => l.mix.flatMap(m => (m.kind === "pattern" ? m.variants.map(v => ({ level: l.level, n: l.n, v })) : [])));

test("patterns: exactly one tile is odd under the rule, the odd one breaks the claimed attribute, majority tiles agree", () => {
  for (const { level, n, v } of patternVariants) {
    const rng = seeded(level * 31 + v.breaks.length);
    const at = Array<number>(n).fill(0);
    for (let i = 0; i < 1000; i++) {
      const q = buildPattern(v, n, rng);
      expect(q.tiles.length).toBe(n);
      expect(v.breaks).toContain(q.broke);
      at[q.odd]++;
      const cl = classes(q.tiles, q.rule);
      expect(cl.length, `L${level} ${q.broke}`).toBe(2);
      expect(cl.find(c => c.length === 1)![0]).toBe(q.odd);
      expect(cl.find(c => c.length === n - 1)!.length).toBe(n - 1);
      expect(q.rule.group).toBe(v.group);
      // noise attributes are not part of the rule and are never "all but one alike"
      for (const nz of v.noise) {
        expect(q.rule.keys).not.toContain(nz);
        const vals = q.tiles.map(t => t[nz]);
        const counts = [...new Set(vals)].map(x => vals.filter(y => y === x).length);
        expect(Math.max(...counts), `L${level} noise ${nz}`).toBeLessThan(n - 1);
        expect(counts.length).toBeGreaterThanOrEqual(2);
      }
    }
    for (const c of at) {
      expect(c / (1000 / n), `L${level} ${n} ${at}`).toBeGreaterThan(0.75);
      expect(c / (1000 / n), `L${level} ${n} ${at}`).toBeLessThan(1.25);
    }
  }
});

test("patterns: judged by brute-force geometry, never a second odd one and the odd one is really different", () => {
  for (const { level, n, v } of patternVariants) {
    const rng = seeded(level * 101 + 3);
    for (let i = 0; i < 12; i++) {
      const q = buildPattern(v, n, rng);
      const odd = q.tiles[q.odd];
      const rest = q.tiles.filter((_, j) => j !== q.odd);
      const group = q.rule.group;
      // the n-1 agree with each other and with the odd one in every respect but the broken one
      for (const t of rest.slice(1)) {
        expect(congruent(rest[0], t, group), `L${level} ${q.broke} majority`).toBe(true);
        for (const attr of q.rule.keys) if (attr !== "shape" && attr !== "fill") expect(t[attr]).toBe(rest[0][attr]);
      }
      switch (q.broke) {
        case "fill": case "shape": case "pose": case "mirror":
          for (const t of rest) expect(congruent(t, odd, group), `L${level} ${q.broke} odd`).toBe(false);
          if (q.broke === "mirror") for (const t of rest) expect(congruent(t, odd, "any"), "a mirror image").toBe(true);
          if (q.broke !== "shape") for (const t of rest) expect(figureDiff(t, odd, group), `L${level} ${q.broke} ${odd.shape} ${odd.fill}`).toBeGreaterThanOrEqual(MIN_DIFF);
          break;
        case "color": for (const t of rest) expect(t.color).not.toBe(odd.color); break;
        case "line": for (const t of rest) expect(t.line).not.toBe(odd.line); break;
        case "marks": for (const t of rest) { expect(t.marks).not.toBe(odd.marks); expect(t.marks).toBeGreaterThan(0); } break;
        case "size": for (const t of rest) expect(Math.max(t.size, odd.size) / Math.min(t.size, odd.size)).toBeGreaterThanOrEqual(1.35); break;
      }
      if (q.broke !== "marks") for (const t of q.tiles) expect(t.marks).toBe(0);
    }
  }
}, 120_000);

test("figure difference: zero for the same figure, large for fills of different families, the thresholds leave every level some figures to use", () => {
  for (const shape of POLY_SHAPES) {
    for (const f of fillsFor(shape)) expect(figureDiff(tile(shape, f), tile(shape, f, { alpha: 90, k: 1 }), "rot")).toBe(0);
    expect(figureDiff(tile(shape, "skewCorner"), tile(shape, "skewCorner", { m: 1 }), "rot")).toBeGreaterThan(0.02);
    expect(figureDiff(tile(shape, "slice"), tile(shape, "band"), "any")).toBeGreaterThan(0.04);
    expect(figureDiff(tile(shape, "corner"), tile(shape, "solid"), "none")).toBeGreaterThan(0.5);
  }
  // the usable shapes of each mirror variant: at least two, so questions do not always look the same
  for (const { v } of patternVariants.filter(x => x.v.breaks.includes("mirror"))) {
    const usable = v.shapes.filter(sh => v.fills.some(f => figureDiff(tile(sh, f), tile(sh, f, { m: 1 }), "rot") >= MIN_DIFF));
    expect(usable.length).toBeGreaterThanOrEqual(2);
  }
});

test("patterns: tiles are rendered distinct, the odd one differs from every other tile", () => {
  for (const { level, n, v } of patternVariants) {
    const rng = seeded(level * 17 + 5);
    for (let i = 0; i < 200; i++) {
      const q = buildPattern(v, n, rng);
      const look = (t: Tile) => [t.shape, t.fill, t.m, t.alpha, t.k, t.color, t.size, t.line, t.marks].join("/");
      const odd = look(q.tiles[q.odd]);
      q.tiles.forEach((t, j) => { if (j !== q.odd) expect(look(t), `L${level} ${q.broke}`).not.toBe(odd); });
      // the colour is always one of the palette, sizes fit the tile
      for (const t of q.tiles) {
        expect(PALETTE[t.color]).toBeDefined();
        expect(t.size).toBeGreaterThanOrEqual(SIZES.small);
        expect(t.size).toBeLessThanOrEqual(SIZES.big);
      }
    }
  }
});

test("patterns: mirror questions only use figures that differ from their mirror image, and turns are really applied", () => {
  const v: Variant = { group: "rot", spin: true, rotStep: 30, shapes: POLY_SHAPES, fills: ["skewCorner", "halfWedge", "diag"], breaks: ["mirror"], noise: [] };
  const rng = seeded(4);
  let turned = 0;
  for (let i = 0; i < 300; i++) {
    const q = buildPattern(v, 6, rng);
    const t = q.tiles[q.odd];
    expect(hasMirrorSymmetry(t.shape, t.fill)).toBe(false);
    expect(q.tiles.filter(x => x.m === t.m).length).toBe(1);
    for (const x of q.tiles) if (pose(x).th !== pose(q.tiles[0]).th) turned++;
  }
  expect(turned).toBeGreaterThan(300);
});
